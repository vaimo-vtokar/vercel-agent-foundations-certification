/**
 * Shared input checks for the chat routes (shopping and admin).
 */

import type { UIMessage } from "ai";

import { safeValidateUIMessages } from "ai";

// Chat abuse guards.
const MAX_MESSAGES = 50;
const MAX_TEXT_LENGTH = 2_000;
const MAX_CHAT_CHARS = 1_000_000;

const ALLOWED_PARTS = new Set(["text", "reasoning", "step-start"]);

function isChatMessage({ role, parts }: UIMessage): boolean {
  return (
    (role === "user" || role === "assistant") &&
    parts.every(({ type }) => {
      return ALLOWED_PARTS.has(type) || type.startsWith("tool-");
    })
  );
}

function dropUnknownTools<M extends UIMessage>(messages: M[]): M[] {
  return messages
    .map((message) => {
      return {
        ...message,
        parts: message.parts.filter(({ type }) => {
          return type !== "dynamic-tool";
        }),
      };
    })
    .filter(({ parts }) => {
      return parts.length > 0;
    });
}

type ChatTools<M extends UIMessage> = Parameters<typeof safeValidateUIMessages<M>>[0]["tools"];

type ChatRequest<M extends UIMessage> =
  | { ok: true; messages: M[] }
  | { ok: false; response: Response };

function reject(error: string): { ok: false; response: Response } {
  return { ok: false, response: Response.json({ error }, { status: 400 }) };
}

export async function readChatMessages<M extends UIMessage>(
  req: Request,
  tools: ChatTools<M>,
): Promise<ChatRequest<M>> {
  const body: unknown = await req.json().catch(() => {
    return null;
  });
  const rawMessages = (body as { messages?: unknown } | null)?.messages;

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return reject("Expected a non-empty `messages` array.");
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return reject("This conversation is too long. Please start a new chat.");
  }

  if (JSON.stringify(rawMessages).length > MAX_CHAT_CHARS) {
    return reject("This conversation is too long. Please start a new chat.");
  }

  const validation = await safeValidateUIMessages<M>({ messages: rawMessages, tools });

  if (!validation.success) {
    return reject("Invalid chat messages.");
  }

  const messages = dropUnknownTools(validation.data);

  if (messages.at(-1)?.role !== "user" || !messages.every(isChatMessage)) {
    return reject("Invalid chat messages.");
  }

  const messageTooLong = messages.at(-1)?.parts.some((part) => {
    return part.type === "text" && part.text.length > MAX_TEXT_LENGTH;
  });

  if (messageTooLong) {
    return reject(`Please keep messages under ${MAX_TEXT_LENGTH} characters.`);
  }

  return { ok: true, messages };
}
