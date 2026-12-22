/**
 * Shopping Chat: starts one workflow run per customer message and streams
 * the reply. The run id goes back in a header so the client can reconnect.
 */

import type { ShoppingAgentUIMessage } from "@/lib/agent";

import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { start } from "workflow/api";

import { chatErrorMessage } from "@/lib/chat-errors";
import { readChatMessages } from "@/lib/chat-request";
import { shoppingTools } from "@/lib/tools";
import { chatFlow } from "@/lib/workflows/chat-flow";

export const POST = async (req: Request) => {
  const request = await readChatMessages<ShoppingAgentUIMessage>(req, shoppingTools);

  if (!request.ok) {
    return request.response;
  }

  const run = await start(chatFlow, [request.messages]);

  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(
      createModelCallToUIChunkTransform({ onError: chatErrorMessage }),
    ),
    headers: { "x-workflow-run-id": run.runId },
  });
};
