import type { CardActions } from "./product-actions";
import type { OkOutput } from "@/lib/shopping-agent/types";

import { ImageOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { formatPrice } from "@/lib/format";

import { ProductActions } from "./product-actions";

type ProductSummary = OkOutput<"searchProducts">["products"][number];

export function ProductThumb({
  src,
  alt,
  size = 56,
}: {
  src: string | null;
  alt: string;
  size?: number;
}) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-md bg-secondary"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt={alt} fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <ImageOff className="absolute inset-0 m-auto size-4 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}

function ProductRow({ product, actions }: { product: ProductSummary; actions: CardActions }) {
  return (
    <li className="flex items-center gap-0.5 pr-2">
      <Link
        href={product.url}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ProductThumb src={product.image} alt="" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-medium text-foreground group-hover:underline">
            {product.name}
          </p>
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
            <span className="text-sm font-medium text-foreground tabular-nums">
              {formatPrice(product.price, product.currency)}
            </span>
            <span className="capitalize">{product.category}</span>
          </p>
        </div>
      </Link>
      <ProductActions productName={product.name} compact {...actions} />
    </li>
  );
}

export function ProductResults({
  output,
  actions,
}: {
  output: OkOutput<"searchProducts">;
  actions: CardActions;
}) {
  if (output.count === 0) {
    return null;
  }

  return (
    <section aria-label={`${output.count} matching products`} className="rounded-lg border bg-card">
      <ul className="divide-y">
        {output.products.map((p) => {
          return <ProductRow key={p.id} product={p} actions={actions} />;
        })}
      </ul>
    </section>
  );
}
