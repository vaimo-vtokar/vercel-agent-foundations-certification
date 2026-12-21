/**
 * This is where the chat API route will live.
 *
 * During the workshop you'll wire this up to the agent in `lib/agent.ts`
 * using `createAgentUIStreamResponse` from the AI SDK. The chat panel in
 * `components/agent-chat.tsx` posts here once you swap its placeholder
 * `useState` for `useChat`.
 *
 * Workshop docs: https://ship-sf-agent-foundations-docs.vercel.app/docs/chat-agent
 */

import type { ShoppingAgentUIMessage } from "@/lib/agent";

import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse, safeValidateUIMessages } from "ai";
import { start } from "workflow/api";

import { chatErrorMessage } from "@/lib/chat-errors";
import { shoppingTools } from "@/lib/tools";
import { chatFlow } from "@/lib/workflows/chat-flow";

// Chat abuse guards.
const MAX_MESSAGES = 50;
const MAX_TEXT_LENGTH = 2_000;

export const POST = async (req: Request) => {
  const body: unknown = await req.json().catch(() => {
    return null;
  });

  const rawMessages = (body as { messages?: unknown } | null)?.messages;

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return Response.json({ error: "Expected a non-empty `messages` array." }, { status: 400 });
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return Response.json(
      { error: "This conversation is too long. Please start a new chat." },
      { status: 400 },
    );
  }

  const validation = await safeValidateUIMessages<ShoppingAgentUIMessage>({
    messages: rawMessages,
    tools: shoppingTools,
  });

  if (!validation.success) {
    return Response.json({ error: "Invalid chat messages." }, { status: 400 });
  }

  const messages = validation.data;
  const lastMessage = messages.at(-1);
  const messageTooLong = lastMessage?.parts.some((part) => {
    return part.type === "text" && part.text.length > MAX_TEXT_LENGTH;
  });

  if (messageTooLong) {
    return Response.json(
      { error: `Please keep messages under ${MAX_TEXT_LENGTH} characters.` },
      { status: 400 },
    );
  }

  const run = await start(chatFlow, [messages]);

  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(
      createModelCallToUIChunkTransform({ onError: chatErrorMessage }),
    ),
    headers: { "x-workflow-run-id": run.runId },
  });
};
