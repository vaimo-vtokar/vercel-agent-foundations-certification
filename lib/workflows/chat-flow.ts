/**
 * Chat workflow.
 */

import type { ModelCallStreamPart } from "@ai-sdk/workflow";
import type { UIMessage } from "ai";

import { convertToModelMessages } from "ai";
import { getWritable } from "workflow";

import { createShoppingAgent } from "@/lib/agent";

export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  const agent = createShoppingAgent();

  await agent.stream({
    messages: await convertToModelMessages(messages),
    writable: getWritable<ModelCallStreamPart>(),
  });
}
