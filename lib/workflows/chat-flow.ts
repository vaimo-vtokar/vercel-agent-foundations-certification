/**
 * Storefront Agent Chat Workflow.
 */

import type { UIMessage } from "ai";

import { convertToModelMessages } from "ai";

import { createShoppingAgent } from "@/lib/agent";

import { withReplyStream } from "./reply";

export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  await withReplyStream(async (writable) => {
    const agent = createShoppingAgent();

    await agent.stream({
      messages: await convertToModelMessages(messages),
      writable,
      preventClose: true,
    });
  });
}
