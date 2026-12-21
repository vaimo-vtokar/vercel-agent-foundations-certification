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

import {
  ApiRequestError,
  getCategories,
  getOrder,
  getProductById,
  getProductStock,
  getProducts,
} from "./api";
import { returnFlow } from "./workflows/return-flow";

/**
 * Shared result helpers
 */

type ToolFailure =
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

function toFailure(err: unknown, notFoundMessage: string): ToolFailure {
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
  description:
    "List the store's current product categories with their slugs and product counts. Use a slug from this list as the `category` filter in searchProducts.",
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
  description: `Get full details for one product: description, price, images, tags and live stock. Accepts a product id or slug, or the product's name. The result is shown to the shopper as a card with the full description.`,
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

const returnOrderInput = z.object({
  orderId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,40}$/, "Order ids contain only letters, digits, - and _.")
    .describe("The order id the customer gave, e.g. '22222'."),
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
      hook: { token: `return:${order.id}` },
    });
  } catch (err) {
    if (HookConflictError.is(err)) {
      return {
        status: "already_in_progress" as const,
        orderId,
        message: "A return for this order is already in progress.",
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
  description: `File a return for a whole order. Checks the order can be returned, then starts the return in the background (notify the customer, pre-authorize the refund, file the return). A result with status ok means the return is filed. Needs the order id and the customer's reason.`,
  inputSchema: returnOrderInput,
  execute: returnOrderStep,
});

export const shoppingTools = {
  searchProducts,
  getAllCategories,
  getProductDetails,
  returnOrder,
};
