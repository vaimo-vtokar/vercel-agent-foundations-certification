import type { CardActions } from "./product-actions";
import type { ShoppingToolPart } from "@/lib/shopping-agent/types";

import { Loader2 } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

import { ProductDetailCard } from "./product-detail-card";
import { ProductResults } from "./product-results";
import { ReturnResultCard } from "./return-result";

function isHiddenLookup(part: ShoppingToolPart) {
  return part.type === "tool-getAllCategories" && part.input?.show !== true;
}

const PENDING_LABELS: Record<ShoppingToolPart["type"], string> = {
  "tool-searchProducts": "Searching the catalog…",
  "tool-getAllCategories": "Loading categories…",
  "tool-getProductDetails": "Looking up the product…",
  "tool-returnOrder": "Processing your return…",
};

function ToolPending({ label, rows = 0 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        {label}
      </p>
      {Array.from({ length: rows }, (_, i) => {
        return <Skeleton key={i} className="h-14 w-full" />;
      })}
    </div>
  );
}

export function ShoppingToolPartView({
  part,
  actions,
}: {
  part: ShoppingToolPart;
  actions: CardActions;
}) {
  if (isHiddenLookup(part)) {
    return null;
  }

  if (part.state === "input-streaming" || part.state === "input-available") {
    const rows =
      part.type === "tool-searchProducts" ? 3 : part.type === "tool-getProductDetails" ? 1 : 0;

    return <ToolPending label={PENDING_LABELS[part.type]} rows={rows} />;
  }

  if (part.state !== "output-available" || part.output.status !== "ok") {
    return null;
  }

  switch (part.type) {
    case "tool-searchProducts":
      return <ProductResults output={part.output} actions={actions} />;

    case "tool-getProductDetails":
      return <ProductDetailCard product={part.output.product} actions={actions} />;

    case "tool-getAllCategories":
      return (
        <ul aria-label="Store categories" className="flex flex-wrap gap-1.5">
          {part.output.categories.map((c) => {
            return (
              <li key={c.slug}>
                <Badge asChild variant="outline" className="font-normal">
                  <Link href={`/search?category=${encodeURIComponent(c.slug)}`}>
                    {c.name}
                    <span className="text-muted-foreground tabular-nums">{c.productCount}</span>
                  </Link>
                </Badge>
              </li>
            );
          })}
        </ul>
      );

    case "tool-returnOrder":
      return <ReturnResultCard output={part.output} />;
  }
}

export function hasToolCard(part: ShoppingToolPart) {
  if (isHiddenLookup(part)) {
    return false;
  }

  if (part.state === "input-streaming" || part.state === "input-available") {
    return true;
  }

  return part.state === "output-available" && part.output.status === "ok";
}

export function isShoppingToolPart(part: { type: string }): part is ShoppingToolPart {
  return part.type in PENDING_LABELS;
}
