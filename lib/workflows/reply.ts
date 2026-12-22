/**
 * Shared end reply of a chat.
 */

import type { ModelCallStreamPart } from "@ai-sdk/workflow";

import type { ReplyFailure } from "@/lib/chat-errors";

import { getWritable } from "workflow";

type ReplyStream = WritableStream<ModelCallStreamPart>;

async function endReplyStep(failure: ReplyFailure | null) {
  "use step";

  const writable: ReplyStream = getWritable<ModelCallStreamPart>();

  if (failure) {
    const writer = writable.getWriter();

    await writer.write({ type: "error", error: failure, writeId: "reply-failure" });

    writer.releaseLock();
  }

  await writable.close();
}

const BUSY = /RateLimitError|rate limit|too many requests|overloaded/i;

function toReplyFailure(err: unknown): ReplyFailure {
  if (typeof err !== "object" || err === null) {
    return "unavailable";
  }

  const { name, message } = err as { name?: unknown; message?: unknown };

  return BUSY.test(`${String(name)}: ${String(message)}`) ? "busy" : "unavailable";
}

export async function withReplyStream(reply: (writable: ReplyStream) => Promise<unknown>) {
  try {
    await reply(getWritable<ModelCallStreamPart>());
  } catch (err) {
    await endReplyStep(toReplyFailure(err));

    throw err;
  }

  await endReplyStep(null);
}
