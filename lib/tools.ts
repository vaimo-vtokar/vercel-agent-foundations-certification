/**
 * Shopping agent tools.
 *
 * During the workshop you'll define tools in this file that your agents
 * will choose to run depending on the question or request that is made
 * to them.
 *
 * Workshop docs: https://ship-sf-agent-foundations-docs.vercel.app/docs/tools
 */

import type { Order, Product } from "./types";

import { tool } from "ai";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { z } from "zod";

import { clearMemory, MAX_FACT_CHARS, saveFact } from "./admin-memory";
import {
  ApiRequestError,
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
  getCategories,
  getOrder,
  getProductById,
  getProductStock,
  getProducts,
} from "./api";
import { formatPrice } from "./format";
import { returnToken } from "./return-token";
import { runCommand, saveToSandbox } from "./sandbox";
import { returnFlow } from "./workflows/return-flow";

/**
 * Shared result helpers
 */

const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const dateInput = (what: string) => {
  return z
    .string()
    .regex(DATE, "Use YYYY-MM-DD or an ISO 8601 date-time.")
    .optional()
    .describe(what);
};

const dateRange = {
  from: dateInput(
    `Start of the range. ISO 8601 datetime or YYYY-MM-DD. Defaults to 30 days before "to". If the user gives a vague window ("this month", "recently"), pick a sensible range, state it explicitly in your reply, and proceed.`,
  ),
  to: dateInput(`End of the range. ISO 8601 datetime or YYYY-MM-DD. Defaults to now.`),
};

const listLimit = z
  .number()
  .int()
  .min(1)
  .max(500)
  .optional()
  .describe("Rows to show you, 1–500. Default 25. dataFile always holds all matching rows.");

function toRange(meta: { from: string; to: string }) {
  return { from: meta.from, to: meta.to };
}

export type ToolFailure =
  | { status: "not_found"; message: string }
  | { status: "invalid"; message: string }
  | { status: "unavailable"; message: string };

const UNAVAILABLE: ToolFailure = {
  status: "unavailable",
  message: "The store service is not available right now. Please try again in a moment.",
};

function shouldRetry(err: unknown): boolean {
  if (err instanceof ApiRequestError) {
    return err.status >= 500 || err.status === 429 || err.status === 408;
  }

  return err instanceof TypeError || (err instanceof Error && err.name === "TimeoutError");
}

export function toFailure(err: unknown, notFoundMessage: string): ToolFailure {
  if (err instanceof ApiRequestError) {
    if (err.status === 404) {
      return { status: "not_found", message: notFoundMessage };
    }

    if (err.status === 400 || err.status === 422) {
      return { status: "invalid", message: err.message };
    }
  }

  console.error("[tools]", err);

  if (shouldRetry(err)) {
    throw new Error(UNAVAILABLE.message);
  }

  return UNAVAILABLE;
}

function toProductSummary(p: Product) {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    currency: p.currency,
    category: p.category,
    image: p.images[0] ?? null,
    url: `/products/${p.slug}`,
  };
}

export type ProductSummary = ReturnType<typeof toProductSummary>;

// ---------------------------------------------------------------------------
// Storefront Agent Tools
// ---------------------------------------------------------------------------

/**
 * getAllCategories
 */

const getAllCategoriesInput = z.object({
  show: z
    .boolean()
    .default(false)
    .describe(
      "true only when the customer asked to see the categories (e.g. 'what do you sell?'): they are then shown as tags. false when you only need slugs for a search.",
    ),
});

async function getAllCategoriesStep({ show }: z.infer<typeof getAllCategoriesInput>) {
  "use step";

  try {
    const categories = await getCategories();

    return {
      status: "ok" as const,
      show,
      categories: categories.map((c) => {
        return { slug: c.slug, name: c.name, productCount: c.productCount };
      }),
    };
  } catch (err) {
    return toFailure(err, "No categories were found.");
  }
}

export const getAllCategories = tool({
  description: `List every product category available in the store, along with the number of products in each. Use this when the user asks what categories exist, what kinds of products are sold, or wants to browse the store at a high level.`,
  inputSchema: getAllCategoriesInput,
  execute: getAllCategoriesStep,
});

/**
 * searchProducts
 */

const MAX_RESULTS = 24;

const searchProductsInput = z.object({
  query: z
    .string()
    .trim()
    .max(200)
    .optional()
    .describe(
      "Words to match in product names, descriptions and tags, e.g. 'hoodie', 'cup' or 'desk'.",
    ),
  category: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("A category slug from getAllCategories. Never invent one."),
  maxPrice: z
    .number()
    .positive()
    .optional()
    .describe("Highest price in whole currency units, e.g. 30 for $30."),
  limit: z.number().int().min(1).max(MAX_RESULTS).default(3).describe("How many products to show."),
  exclude: z
    .array(z.string().trim().min(1).max(120))
    .max(10)
    .optional()
    .describe(
      "Products to leave out of the results, by id, slug or exact name. For 'similar to X', pass X here.",
    ),
});

function isExcluded(p: Product, exclude: string[] | undefined) {
  return (
    exclude?.some((e) => {
      const key = e.toLowerCase();

      return (
        key === p.id.toLowerCase() || key === p.slug.toLowerCase() || key === p.name.toLowerCase()
      );
    }) ?? false
  );
}

async function searchProductsStep({
  query,
  category,
  maxPrice,
  limit,
  exclude,
}: z.infer<typeof searchProductsInput>) {
  "use step";

  try {
    const products = await getProducts({
      search: query || undefined,
      category: category || undefined,
      limit: maxPrice || exclude?.length ? 100 : limit,
    });
    const maxCents = maxPrice ? Math.round(maxPrice * 100) : undefined;
    const matches = products
      .filter((p) => {
        return (maxCents === undefined || p.price <= maxCents) && !isExcluded(p, exclude);
      })
      .slice(0, limit);

    return {
      status: "ok" as const,
      filters: { query: query ?? null, category: category ?? null, maxPrice: maxPrice ?? null },
      count: matches.length,
      products: matches.map(toProductSummary),
    };
  } catch (err) {
    const failure = toFailure(err, "No products were found.");

    if (failure.status === "invalid" && category) {
      return {
        status: "invalid" as const,
        message: `"${category}" is not a store category. Call getAllCategories and use one of its slugs.`,
      };
    }

    return failure;
  }
}

export const searchProducts = tool({
  description: `Search the store product catalog. Use this whenever the user asks about products, what the store sells, or wants recommendations. Filter by free text, by category slug, or both. Call with no filters to browse the whole catalog. Results are shown to the shopper as product cards.`,
  inputSchema: searchProductsInput,
  execute: searchProductsStep,
});

/**
 * getProductDetails
 */

const getProductDetailsInput = z.object({
  product: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("Product id (e.g. 'hoodie_00001'), slug, or name."),
});

async function getProductDetailsStep({ product }: z.infer<typeof getProductDetailsInput>) {
  "use step";

  try {
    const found = await resolveProduct(product);

    if (!found) {
      return {
        status: "not_found" as const,
        message: `No product matches "${product}".`,
      };
    }

    const stock = await getProductStock(found.id).catch(() => {
      return null;
    });

    return {
      status: "ok" as const,
      product: {
        ...toProductSummary(found),
        description: found.description,
        images: found.images,
        tags: found.tags,
        stock: stock
          ? { available: stock.stock, inStock: stock.inStock, lowStock: stock.lowStock }
          : null,
      },
    };
  } catch (err) {
    return toFailure(err, `No product matches "${product}".`);
  }
}

export const getProductDetails = tool({
  description: `Fetch the full details for a single product by its ID or slug, including every image, the full description, price, tags, and live stock levels. Use this when the user asks about a specific item (e.g. "tell me more about the black hoodie") — prefer it over searchProducts once you know which product they mean, since searchProducts only returns a summary.`,
  inputSchema: getProductDetailsInput,
  execute: getProductDetailsStep,
});

async function resolveProduct(idSlugOrName: string): Promise<Product | null> {
  try {
    return await getProductById(idSlugOrName);
  } catch (err) {
    if (!(err instanceof ApiRequestError) || err.status !== 404) {
      throw err;
    }
  }

  const matches = await getProducts({ search: idSlugOrName, limit: 5 });
  const exact = matches.find((p) => {
    return p.name.toLowerCase() === idSlugOrName.toLowerCase();
  });

  return exact ?? (matches.length === 1 ? matches[0] : null);
}

/**
 * returnOrder
 */

function getReturnBlocker(order: Order): string | null {
  const blockers: Partial<Record<Order["status"], string>> = {
    pending: "This order hasn't been paid yet, so there is nothing to return.",
    paid: "This order hasn't shipped yet, so it can't be returned. Please contact support if you'd like to change it.",
    shipped: "This order is still on its way. You can request a return once it has been delivered.",
    cancelled: "This order was cancelled, so there is nothing to return.",
  };

  if (order.items.length === 0) {
    return "This order has no items to return.";
  }

  if (RETURNABLE_STATUSES.has(order.status)) {
    return null;
  }

  return (
    blockers[order.status] ??
    "This order can't be returned online right now. Please contact support."
  );
}

const RETURNABLE_STATUSES = new Set<Order["status"]>(["fulfilled", "delivered"]);

// The longest retention that Workflow accepts by default.
const REPEAT_RETURN_BLOCK = "30 days";

const returnOrderInput = z.object({
  orderId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,40}$/, "Order ids contain only letters, digits, - and _.")
    .describe("The order ID the user wants to return."),
  reason: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .describe("Why the customer is returning the order, in their words."),
});

async function returnOrderStep({ orderId, reason }: z.infer<typeof returnOrderInput>) {
  "use step";

  let order: Order;

  try {
    order = await getOrder(orderId);
  } catch (err) {
    return toFailure(err, `No order with id ${orderId} was found.`);
  }

  const blocker = getReturnBlocker(order);

  if (blocker) {
    return { status: "not_returnable" as const, orderId, message: blocker };
  }

  const items = order.items.map((i) => {
    return { productId: i.productId, quantity: i.quantity };
  });

  try {
    await start(returnFlow, [{ orderId: order.id, items, reason }], {
      hook: { token: returnToken(order.id), minRetention: REPEAT_RETURN_BLOCK },
    });
  } catch (err) {
    if (HookConflictError.is(err)) {
      return {
        status: "already_requested" as const,
        orderId,
        message: "A return for this order was already requested. It is in progress or filed.",
      };
    }

    throw err;
  }

  return {
    status: "ok" as const,
    orderId: order.id,
    itemCount: items.reduce((n, i) => {
      return n + i.quantity;
    }, 0),
  };
}

export const returnOrder = tool({
  description: `File a return for one of the user's past orders. The user must provide an order ID and a reason. Example order IDs: 11111, 22222, 33333.`,
  inputSchema: returnOrderInput,
  execute: returnOrderStep,
});

export const shoppingTools = {
  searchProducts,
  getAllCategories,
  getProductDetails,
  returnOrder,
};

// ---------------------------------------------------------------------------
// Admin Agent Tools
// ---------------------------------------------------------------------------

/**
 * getSupportTickets
 */

const getSupportTicketsInput = z.object({
  ...dateRange,
  status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  category: z
    .enum([
      "shipping",
      "returns",
      "product_quality",
      "sizing",
      "billing",
      "payment",
      "account",
      "other",
    ])
    .optional(),
  assignee: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe("Staff username, e.g. 'Max'. Unassigned tickets are left out when set."),
  limit: listLimit,
});

async function getSupportTicketsStep(input: z.infer<typeof getSupportTicketsInput>) {
  "use step";

  try {
    const { data, meta } = await getBackOfficeSupportTickets({ ...input, limit: MAX_ROWS });

    const rows = data.map((t) => {
      return {
        id: t.id,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        category: t.category,
        assignee: t.assignee,
        relatedOrderId: t.relatedOrderId,
        relatedReturnId: t.relatedReturnId,
        preview: t.messagePreview,
        createdAt: t.createdAt,
        lastMessageAt: t.lastMessageAt,
      };
    });
    const { shown, ...share } = await shareRows("tickets", rows, input.limit);

    return {
      status: "ok" as const,
      range: toRange(meta),
      count: rows.length,
      ...share,
      tickets: shown,
    };
  } catch (err) {
    return toFailure(err, "No support tickets were found.");
  }
}

export const getSupportTickets = tool({
  description: `List support tickets from the back office within a date range. Each ticket includes status, priority, category, assignee (staff username or null when unassigned), the related customer/order, and timestamps. Use this for triaging the support queue, spotting spikes in a category, checking workload by assignee, or auditing unresolved urgent tickets. History covers ~last 180 days. Summarize the rows in your reply rather than dumping them. All matching rows are saved to dataFile: compute over them with bash.`,
  inputSchema: getSupportTicketsInput,
  execute: getSupportTicketsStep,
});

/**
 * getReturnsHistory
 */

const getReturnsHistoryInput = z.object({
  ...dateRange,
  status: z.enum(["pending", "processing", "completed"]).optional(),
  decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
  limit: listLimit,
});

async function getReturnsHistoryStep(input: z.infer<typeof getReturnsHistoryInput>) {
  "use step";

  try {
    const { data, meta } = await getBackOfficeReturns({ ...input, limit: MAX_ROWS });

    const rows = data.map((r) => {
      return {
        id: r.id,
        orderId: r.orderId,
        status: r.status,
        decision: r.decision,
        reason: r.reason,
        items: r.items,
        refundCents: r.refundAmount,
        refund: r.refundAmount === null ? null : formatPrice(r.refundAmount),
        orderTotal: r.order ? formatPrice(r.order.total) : null,
        orderStatus: r.order?.status ?? null,
        notes: r.notes,
        createdAt: r.createdAt,
        processedAt: r.processedAt,
      };
    });
    const { shown, ...share } = await shareRows("returns", rows, input.limit);

    return {
      status: "ok" as const,
      range: toRange(meta),
      count: rows.length,
      ...share,
      returns: shown,
    };
  } catch (err) {
    return toFailure(err, "No returns were found.");
  }
}

export const getReturnsHistory = tool({
  description: `List historical returns from the back office within a date range. Each entry includes the items returned, the decision (approved/rejected/needs_info), refund amount in cents, and a summary of the related order. Use this for return triage, refund auditing, or identifying products with high return volumes. History covers ~last 180 days. Summarize the rows in your reply rather than dumping them. All matching rows are saved to dataFile: compute over them with bash.`,
  inputSchema: getReturnsHistoryInput,
  execute: getReturnsHistoryStep,
});

/**
 * getInventoryStock
 */

const getInventoryStockInput = z.object({
  productIds: z
    .array(z.string().trim().min(1).max(100))
    .max(100)
    .optional()
    .describe(`Restrict the query to specific product ids.`),
  lowStock: z
    .boolean()
    .optional()
    .describe(`true = only items with 1–5 units in stock; false = exclude low-stock items.`),
  inStock: z
    .boolean()
    .optional()
    .describe(`true = only items with at least one unit; false = only zero.`),
  page: z.number().int().min(1).optional().describe("1-based page. Default 1."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe("Rows per page, 1–200. Default 50. Use 200 when you will compute with bash."),
});

async function getInventoryStockStep(input: z.infer<typeof getInventoryStockInput>) {
  "use step";

  try {
    const { data, meta } = await getBackOfficeStock(input);

    const rows = data.map((s) => {
      return {
        productId: s.productId,
        name: s.product.name,
        category: s.product.category,
        stock: s.stock,
        inStock: s.inStock,
        lowStock: s.lowStock,
        updatedAt: s.updatedAt,
      };
    });

    return {
      status: "ok" as const,
      pagination: meta.pagination,
      count: rows.length,
      ...(await shareFile("inventory", rows)),
      items: rows,
    };
  } catch (err) {
    return toFailure(err, "No stock records were found.");
  }
}

export const getInventoryStock = tool({
  description: `Current stock levels for all products (or a subset). Results are sorted by stock ascending, so out-of-stock and low-stock items appear first. Use this to answer questions about availability, restocking priorities, or which items are about to run out. Summarize the rows in your reply rather than dumping them.`,
  inputSchema: getInventoryStockInput,
  execute: getInventoryStockStep,
});

/**
 * getSalesAnalytics
 */

const getSalesAnalyticsInput = z.object({
  ...dateRange,
  productId: z
    .string()
    .trim()
    .optional()
    .describe(`Restrict to a single product. 404s if it doesn't exist.`),
});

async function getSalesAnalyticsStep(input: z.infer<typeof getSalesAnalyticsInput>) {
  "use step";

  try {
    const { data, meta } = await getBackOfficeSales(input);
    const { currency } = meta;

    const rows = data.map((row) => {
      return {
        productId: row.productId,
        name: row.product.name,
        category: row.product.category,
        unitsSold: row.unitsSold,
        ordersCount: row.ordersCount,
        revenueCents: row.revenue,
        revenue: formatPrice(row.revenue, row.currency),
      };
    });

    return {
      status: "ok" as const,
      range: { ...toRange(meta), days: meta.days },
      currency,
      totals: {
        unitsSold: meta.totals.unitsSold,
        ordersCount: meta.totals.ordersCount,
        revenueCents: meta.totals.revenue,
        revenue: formatPrice(meta.totals.revenue, currency),
      },
      count: rows.length,
      ...(await shareFile("sales", rows)),
      products: rows,
    };
  } catch (err) {
    return toFailure(err, "The analytics could not be retrieved.");
  }
}

export const getSalesAnalytics = tool({
  description: `Sales totals by product within a date range. Each row reports unitsSold, ordersCount, and revenue in cents. Results are sorted by unitsSold descending. Pair with getReturnsHistory to compute per-product return rates. Sales data covers ~last 180 days. Summarize the rows in your reply rather than dumping them. All matching rows are saved to dataFile: compute over them with bash.`,
  inputSchema: getSalesAnalyticsInput,
  execute: getSalesAnalyticsStep,
});

/**
 * Admin Agent Tools
 */

const MAX_ROWS = 500;
const DEFAULT_SHOWN_ROWS = 25;

async function shareFile(kind: string, rows: unknown[]) {
  const dataFile = await saveToSandbox(kind, JSON.stringify(rows));

  return { dataFile, loadRows: dataFile && `import json; rows = json.load(open("${dataFile}"))` };
}

async function shareRows<T>(kind: string, rows: T[], shownRows = DEFAULT_SHOWN_ROWS) {
  return {
    ...(await shareFile(kind, rows)),
    complete: rows.length < MAX_ROWS,
    shown: rows.slice(0, shownRows),
  };
}

/**
 * Bash Command Tool.
 */

const bashInput = z.object({
  purpose: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe(
      'What this computes, in a few words for the employee. Example: "Return sales analytics per product".',
    ),
  command: z.string().trim().min(1).max(8_000).describe("The bash command to run."),
});

const OUTPUT_START_CHARS = 2_000;
const OUTPUT_END_CHARS = 1_000;

function clipOutput(text: string): string {
  const cut = text.length - OUTPUT_START_CHARS - OUTPUT_END_CHARS;

  if (cut <= 0) {
    return text;
  }

  return `${text.slice(0, OUTPUT_START_CHARS)}
[... ${cut} characters cut. This output is incomplete: print only the final result. ...]
${text.slice(-OUTPUT_END_CHARS)}`;
}

async function bashStep({ command }: z.infer<typeof bashInput>) {
  "use step";

  const { exitCode, stdout, stderr } = await runCommand(command);

  return {
    status: exitCode === 0 ? ("ok" as const) : ("failed" as const),
    exitCode,
    stdout: clipOutput(stdout),
    stderr: clipOutput(stderr),
  };
}

export const bash = tool({
  description: `Run a bash command in an isolated sandbox environment to compute over fetched store data: sums, averages, rates, rankings and joins. Python 3 (standard library only) and Node.js are installed. There is no internet access and no store API: fetch and read the data with provided tools. Print only the final result, not raw data. If the status is "failed", read stderr, fix the command and run it again.`,
  inputSchema: bashInput,
  execute: bashStep,
});

/**
 * Memory Tools.
 */

const MEMORY_UNAVAILABLE = {
  status: "unavailable" as const,
  message: "Memory is not available right now. Nothing was changed.",
};

const saveMemoryInput = z.object({
  fact: z
    .string()
    .trim()
    .min(1)
    .max(MAX_FACT_CHARS)
    .describe(
      'One short sentence that makes sense on its own. Example: "Low stock means fewer than 10 units."',
    ),
});

async function saveMemoryStep(userId: string, { fact }: z.infer<typeof saveMemoryInput>) {
  "use step";

  try {
    return await saveFact(userId, fact);
  } catch (err) {
    console.error("[memory] could not save", err);

    return MEMORY_UNAVAILABLE;
  }
}

async function flushMemoryStep(userId: string) {
  "use step";

  try {
    await clearMemory(userId);

    return { status: "ok" as const };
  } catch (err) {
    console.error("[memory] could not flush", err);

    return MEMORY_UNAVAILABLE;
  }
}

function createMemoryTools(userId: string) {
  return {
    saveMemory: tool({
      description: `Remember one lasting fact for later conversations with this employee: a preference, a correction of one of your answers, or business context. Never save one-off questions, store data (numbers, stock, orders, tickets), personal data or secrets.`,
      inputSchema: saveMemoryInput,
      execute: (input) => {
        return saveMemoryStep(userId, input);
      },
    }),
    flushMemory: tool({
      description: `Permanently delete everything remembered for this employee. Call it only after the employee asked for it and confirmed.`,
      inputSchema: z.object({}),
      execute: () => {
        return flushMemoryStep(userId);
      },
    }),
  };
}

const backOfficeTools = {
  getSupportTickets,
  getReturnsHistory,
  getInventoryStock,
  getSalesAnalytics,
  searchProducts,
  getAllCategories,
  bash,
};

export function adminTools(userId: string) {
  return { ...backOfficeTools, ...createMemoryTools(userId) };
}
