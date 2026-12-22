/**
 * Admin Agent Chat Workflow.
 */

import type { UIMessage } from "ai";

import { convertToModelMessages } from "ai";

import { readMemory } from "@/lib/admin-memory";
import { createAdminAgent } from "@/lib/agent";

import { withReplyStream } from "./reply";

async function loadMemoryStep(userId: string) {
  "use step";

  try {
    return await readMemory(userId);
  } catch (err) {
    console.error("[memory] could not load", err);

    return null;
  }
}

export async function adminChatFlow(messages: UIMessage[], today: string, userId: string) {
  "use workflow";

  await withReplyStream(async (writable) => {
    const memory = await loadMemoryStep(userId);
    const agent = createAdminAgent({ today, userId, memory });

    await agent.stream({
      messages: await convertToModelMessages(messages),
      writable,
      preventClose: true,
    });
  });
}
