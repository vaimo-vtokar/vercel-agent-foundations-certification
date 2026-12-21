import type { CardActions } from "./product-actions";
import type { OkOutput } from "@/lib/shopping-agent/types";

import Image from "next/image";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

import { ProductActions } from "./product-actions";

type ProductDetailCard = OkOutput<"getProductDetails">["product"];
type Stock = ProductDetailCard["stock"];

export interface StockLabel {
  text: string;
  tone: "ok" | "warn" | "out" | "unknown";
}

export function getStockLabel(stock: Stock): StockLabel {
  if (!stock) {
    return { text: "Availability shown on the product page", tone: "unknown" };
  }

  if (!stock.inStock || stock.available <= 0) {
    return { text: "Out of stock", tone: "out" };
  }

  if (stock.lowStock) {
    return {
      text: stock.available <= 5 ? `Only ${stock.available} left` : "Low stock",
      tone: "warn",
    };
  }

  return { text: "In stock", tone: "ok" };
}

const TONE_CLASSES: Record<StockLabel["tone"], string> = {
  ok: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400",
  warn: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  out: "border-destructive/30 bg-destructive/10 text-destructive",
  unknown: "text-muted-foreground",
};

export function StockBadge({ stock }: { stock: Stock }) {
  const label = getStockLabel(stock);

  return (
    <Badge variant="outline" className={cn("self-start", TONE_CLASSES[label.tone])}>
      {label.text}
    </Badge>
  );
}

export function ProductDetailCard({
  product,
  actions,
}: {
  product: ProductDetailCard;
  actions: CardActions;
}) {
  const [cover, ...gallery] = product.images;

  return (
    <article aria-label={product.name} className="overflow-hidden rounded-lg border bg-card">
      {cover && (
        <div className="relative aspect-[4/3] bg-secondary">
          <Image src={cover} alt={product.name} fill sizes="400px" className="object-cover" />
        </div>
      )}
      {gallery.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-3 pt-3">
          {gallery.slice(0, 4).map((src) => {
            return (
              <div
                key={src}
                className="relative size-12 shrink-0 overflow-hidden rounded bg-secondary"
              >
                <Image src={src} alt="" fill sizes="48px" className="object-cover" />
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold">{product.name}</h3>
          <p className="shrink-0 text-sm font-semibold tabular-nums">
            {formatPrice(product.price, product.currency)}
          </p>
        </div>
        <StockBadge stock={product.stock} />
        {product.description && (
          <p className="text-sm whitespace-pre-line text-muted-foreground">{product.description}</p>
        )}
        {product.tags.length > 0 && (
          <ul aria-label="Tags" className="flex flex-wrap gap-1">
            {product.tags.map((t) => {
              return (
                <li key={t}>
                  <Badge variant="secondary" className="font-normal">
                    {t}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href={product.url}>View product</Link>
          </Button>
          <ProductActions productName={product.name} show={["similar"]} {...actions} />
        </div>
      </div>
    </article>
  );
}
