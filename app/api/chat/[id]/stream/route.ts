/**
 * Reconnects the shopping chat to a running (or finished) reply.
 */

import { chatErrorMessage } from "@/lib/chat-errors";
import { resumeChatStream } from "@/lib/chat-stream";

export const GET = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  return resumeChatStream(request, id, { workflow: "chatFlow", onError: chatErrorMessage });
};
