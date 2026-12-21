/**
 * Reconnects the shopping chat to a running (or finished) reply.
 */

import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { WorkflowRunNotFoundError } from "workflow/errors";

import { chatErrorMessage } from "@/lib/chat-errors";

const RUN_ID = /^[A-Za-z0-9_-]{1,100}$/;

export const GET = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;

  if (!RUN_ID.test(id)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const startIndex = Number.parseInt(searchParams.get("startIndex") ?? "0", 10);

  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json({ error: "startIndex must be a non-negative integer." }, { status: 400 });
  }

  const uiStartIndex = Number.isSafeInteger(startIndex) && startIndex > 0 ? startIndex : 0;

  try {
    const run = getRun(id);
    const stream = run
      .getReadable({ startIndex: 0 })
      .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex, onError: chatErrorMessage }));

    return createUIMessageStreamResponse({
      stream,
      headers: { "x-workflow-run-id": id },
    });
  } catch (err) {
    if (WorkflowRunNotFoundError.is(err)) {
      return Response.json({ error: "This reply is no longer available." }, { status: 404 });
    }

    throw err;
  }
};
