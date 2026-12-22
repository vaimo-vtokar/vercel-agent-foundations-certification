import type { AdminAgentUIMessage } from "@/lib/agent";

import { AlertCircle, Check, ChevronRight, Loader2 } from "lucide-react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type BashPart = Extract<AdminAgentUIMessage["parts"][number], { type: "tool-bash" }>;

function Output({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted-foreground">{label}</p>
      <pre className="max-h-60 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  );
}

export function CommandStatus({ part }: { part: BashPart }) {
  const isRunning = part.state === "input-streaming" || part.state === "input-available";
  const output = part.state === "output-available" ? part.output : null;
  const failed = !isRunning && output?.status !== "ok";
  const purpose = part.input?.purpose ?? "Computation";
  const command = part.input?.command;

  return (
    <Collapsible className="text-sm">
      <CollapsibleTrigger className="group flex items-center gap-2 rounded-sm text-left text-muted-foreground hover:text-foreground">
        {isRunning && <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />}
        {failed && <AlertCircle className="size-3.5 shrink-0 text-destructive" aria-hidden />}
        {!isRunning && !failed && <Check className="size-3.5 shrink-0" aria-hidden />}
        <span role="status" className={failed ? "text-destructive" : undefined}>
          {isRunning && "Computing: "}
          {purpose}
          {failed && " · failed"}
        </span>
        <ChevronRight
          className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 flex flex-col gap-2">
        {command && <Output label="Command" text={command} />}
        {output?.stdout && <Output label="Output" text={output.stdout} />}
        {output?.stderr && <Output label="Errors" text={output.stderr} />}
        {part.state === "output-error" && (
          <Output label="Errors" text="The sandbox is not available right now." />
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
