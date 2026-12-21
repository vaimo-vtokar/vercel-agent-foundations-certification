"use client";

import type { LucideIcon } from "lucide-react";

import { FileText, ScanSearch } from "lucide-react";

import { Button } from "@/components/ui/button";

export interface CardActions {
  onSend: (text: string) => void;
  disabled: boolean;
}

type ActionId = "similar" | "description";

const ACTIONS: Record<
  ActionId,
  { label: string; icon: LucideIcon; prompt: (name: string) => string }
> = {
  similar: {
    label: "Find similar",
    icon: ScanSearch,
    prompt: (name) => {
      return `Find products similar to "${name}"`;
    },
  },
  description: {
    label: "Product description",
    icon: FileText,
    prompt: (name) => {
      return `Show the product description of "${name}"`;
    },
  },
};

interface ProductActionsProps extends CardActions {
  productName: string;
  show?: ActionId[];
  compact?: boolean;
}

export function ProductActions({
  productName,
  onSend,
  disabled,
  show = ["similar", "description"],
  compact = false,
}: ProductActionsProps) {
  return show.map((id) => {
    const { label, icon: Icon, prompt } = ACTIONS[id];
    const send = () => {
      onSend(prompt(productName));
    };

    return compact ? (
      <Button
        key={id}
        type="button"
        size="icon-sm"
        variant="ghost"
        onClick={send}
        disabled={disabled}
        aria-label={`${label}: ${productName}`}
        title={label}
        className="shrink-0 text-muted-foreground hover:text-foreground"
      >
        <Icon className="size-4" aria-hidden />
      </Button>
    ) : (
      <Button key={id} type="button" size="sm" variant="outline" onClick={send} disabled={disabled}>
        <Icon className="size-3.5" aria-hidden />
        {label}
      </Button>
    );
  });
}
