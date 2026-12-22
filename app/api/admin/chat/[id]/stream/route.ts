/**
 * Reconnects the admin chat to a running (or finished) reply.
 */

import { isAdminRequest, notSignedIn } from "@/lib/admin-auth";
import { adminChatErrorMessage } from "@/lib/chat-errors";
import { resumeChatStream } from "@/lib/chat-stream";

export const GET = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!(await isAdminRequest())) {
    return notSignedIn();
  }

  const { id } = await params;

  return resumeChatStream(request, id, {
    workflow: "adminChatFlow",
    onError: adminChatErrorMessage,
  });
};
