/**
 * Shared reconnect handler for the chat stream routes (shopping and admin).
 */

import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { WorkflowRunNotFoundError } from "workflow/errors";

const RUN_ID = /^[A-Za-z0-9_-]{1,100}$/;

interface ResumeOptions {
  workflow: string;
  onError: (error: unknown) => string;
}

function notFound() {
  return Response.json({ error: "This reply is no longer available." }, { status: 404 });
}

export async function resumeChatStream(
  request: Request,
  runId: string,
  { workflow, onError }: ResumeOptions,
) {
  if (!RUN_ID.test(runId)) {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }

  const startIndex = Number.parseInt(
    new URL(request.url).searchParams.get("startIndex") ?? "0",
    10,
  );

  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json({ error: "startIndex must be a non-negative integer." }, { status: 400 });
  }

  try {
    const run = getRun(runId);

    if (!(await run.workflowName).endsWith(`//${workflow}`)) {
      return notFound();
    }

    const stream = run
      .getReadable({ startIndex: 0 })
      .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: startIndex, onError }));

    return createUIMessageStreamResponse({ stream, headers: { "x-workflow-run-id": runId } });
  } catch (err) {
    if (WorkflowRunNotFoundError.is(err)) {
      return notFound();
    }

    throw err;
  }
}
