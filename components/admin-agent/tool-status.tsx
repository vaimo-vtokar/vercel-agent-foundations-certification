import type { AdminAgentUIMessage } from "@/lib/agent";

import { AlertCircle, Check, Loader2 } from "lucide-react";

import { formatRange } from "@/lib/date";

type Part = AdminAgentUIMessage["parts"][number];

type AdminToolName =
  | "getSupportTickets"
  | "getReturnsHistory"
  | "getInventoryStock"
  | "getSalesAnalytics"
  | "searchProducts"
  | "getAllCategories";

export type AdminToolPart = Extract<Part, { type: `tool-${AdminToolName}` }>;

type DonePart = Extract<AdminToolPart, { state: "output-available" }>;

const LABELS: Record<AdminToolPart["type"], { running: string; done: string }> = {
  "tool-getSupportTickets": { running: "Checking support tickets…", done: "Support tickets" },
  "tool-getReturnsHistory": { running: "Checking returns…", done: "Returns" },
  "tool-getInventoryStock": { running: "Checking inventory…", done: "Inventory" },
  "tool-getSalesAnalytics": { running: "Checking sales…", done: "Sales" },
  "tool-searchProducts": { running: "Searching the catalog…", done: "Catalog search" },
  "tool-getAllCategories": { running: "Loading categories…", done: "Categories" },
};

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

function summarizeResult(part: DonePart): string | null {
  switch (part.type) {
    case "tool-getSupportTickets":
    case "tool-getReturnsHistory": {
      const { output } = part;

      if (output.status !== "ok") {
        return null;
      }

      const noun = part.type === "tool-getSupportTickets" ? "ticket" : "return";

      return `${plural(output.count, noun)} · ${formatRange(output.range)}`;
    }

    case "tool-getInventoryStock": {
      const { output } = part;

      if (output.status !== "ok") {
        return null;
      }

      const { page, totalPages, total } = output.pagination;

      return totalPages > 1
        ? `${output.count} of ${plural(total, "product")} · page ${page}/${totalPages}`
        : plural(output.count, "product");
    }

    case "tool-getSalesAnalytics": {
      const { output } = part;

      if (output.status !== "ok") {
        return null;
      }

      return `${output.totals.revenue} · ${plural(output.totals.unitsSold, "unit")} · ${formatRange(output.range)}`;
    }

    case "tool-searchProducts": {
      const { output } = part;

      return output.status === "ok" ? plural(output.count, "product") : null;
    }

    case "tool-getAllCategories": {
      const { output } = part;

      return output.status === "ok"
        ? plural(output.categories.length, "category", "categories")
        : null;
    }
  }
}

export function AdminToolStatus({ part }: { part: AdminToolPart }) {
  const label = LABELS[part.type];

  if (part.state === "input-streaming" || part.state === "input-available") {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {label.running}
      </div>
    );
  }

  const failed =
    part.state === "output-error" ||
    (part.state === "output-available" && part.output.status !== "ok");

  if (failed) {
    return (
      <div className="flex items-center gap-2 text-sm text-destructive">
        <AlertCircle className="size-3.5" aria-hidden />
        {label.done}: not available
      </div>
    );
  }

  const summary = part.state === "output-available" ? summarizeResult(part) : null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Check className="size-3.5" aria-hidden />
      <span>
        {label.done}
        {summary && <span> · {summary}</span>}
      </span>
    </div>
  );
}

export function isAdminToolPart(part: { type: string }): part is AdminToolPart {
  return part.type in LABELS;
}
