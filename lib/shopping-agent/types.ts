import type { ShoppingAgentUIMessage } from "@/lib/agent";

type Part = ShoppingAgentUIMessage["parts"][number];

export type ShoppingToolName =
  | "searchProducts"
  | "getAllCategories"
  | "getProductDetails"
  | "returnOrder";

export type ShoppingToolPart = Extract<Part, { type: `tool-${ShoppingToolName}` }>;

export type ToolOutput<N extends ShoppingToolName> = NonNullable<
  Extract<Part, { type: `tool-${N}`; state: "output-available" }>["output"]
>;

export type OkOutput<N extends ShoppingToolName> = Extract<ToolOutput<N>, { status: "ok" }>;
