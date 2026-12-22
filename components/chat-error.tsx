import { AlertCircle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toDisplayError } from "@/lib/chat-errors";

interface ChatErrorProps {
  error: Error;
  onRetry: () => void;
}

/**
 * A failed reply with a retry button
 */
export function ChatError({ error, onRetry }: ChatErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
    >
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="size-4 shrink-0" aria-hidden />
        <span>{toDisplayError(error)}</span>
      </div>
      <Button size="sm" variant="outline" className="self-start" onClick={onRetry}>
        <RotateCcw className="size-3.5" aria-hidden />
        Retry
      </Button>
    </div>
  );
}
