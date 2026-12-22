import type { AdminAgentUIMessage } from "@/lib/agent";

import { AlertCircle, Check, Loader2 } from "lucide-react";

type MemoryPart = Extract<
  AdminAgentUIMessage["parts"][number],
  { type: "tool-saveMemory" | "tool-flushMemory" }
>;

const LABELS = {
  "tool-saveMemory": { running: "Saving to memory…", done: "Saved to memory", failed: "Not saved" },
  "tool-flushMemory": {
    running: "Clearing memory…",
    done: "Memory cleared",
    failed: "Memory not cleared",
  },
};

export function isMemoryPart(part: { type: string }): part is MemoryPart {
  return part.type in LABELS;
}

export function MemoryStatus({ part }: { part: MemoryPart }) {
  const label = LABELS[part.type];

  if (part.state === "input-streaming" || part.state === "input-available") {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {label.running}
      </div>
    );
  }

  const output = part.state === "output-available" ? part.output : null;

  if (output?.status !== "ok" && output?.status !== "duplicate") {
    return (
      <div className="flex items-center gap-2 text-sm text-destructive">
        <AlertCircle className="size-3.5" aria-hidden />
        {label.failed}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Check className="size-3.5 shrink-0" aria-hidden />
      <span>
        {label.done}
        {"fact" in output && ` · ${output.fact}`}
      </span>
    </div>
  );
}
