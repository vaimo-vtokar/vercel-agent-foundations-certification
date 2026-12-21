import type { OkOutput } from "@/lib/shopping-agent/types";

import { CircleCheck } from "lucide-react";

export function ReturnResultCard({ output }: { output: OkOutput<"returnOrder"> }) {
  const items = output.itemCount === 1 ? "1 item" : `${output.itemCount} items`;

  return (
    <div
      role="status"
      className="flex gap-3 rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm"
    >
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
      <div className="flex flex-col gap-1">
        <p className="font-medium">Return filed for order {output.orderId}</p>
        <p className="text-muted-foreground">{`${items}. We'll email you the next steps.`}</p>
      </div>
    </div>
  );
}
