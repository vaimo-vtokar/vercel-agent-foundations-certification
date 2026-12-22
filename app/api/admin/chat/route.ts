/**
 * Admin chat: starts one workflow run per employee message and streams the
 * reply. Signed-in employees only.
 */

import type { AdminAgentUIMessage } from "@/lib/agent";

import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { start } from "workflow/api";

import { getAdminUserId, notSignedIn } from "@/lib/admin-auth";
import { adminChatErrorMessage } from "@/lib/chat-errors";
import { readChatMessages } from "@/lib/chat-request";
import { adminTools } from "@/lib/tools";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";

export const POST = async (req: Request) => {
  const userId = await getAdminUserId();

  if (!userId) {
    return notSignedIn();
  }

  const request = await readChatMessages<AdminAgentUIMessage>(req, adminTools(userId));

  if (!request.ok) {
    return request.response;
  }

  const today = new Date().toISOString().slice(0, 10);
  const run = await start(adminChatFlow, [request.messages, today, userId]);

  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(
      createModelCallToUIChunkTransform({ onError: adminChatErrorMessage }),
    ),
    headers: { "x-workflow-run-id": run.runId },
  });
};
