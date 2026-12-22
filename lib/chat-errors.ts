/**
 * What people see when a reply fails. The real error stays in the server log.
 */

/** Why a reply failed. Workflows write only this code into the chat stream. */
export type ReplyFailure = "busy" | "unavailable";

const GENERIC_ERROR = "Sorry, something went wrong on our side. Please try again.";
const BUSY_ERROR = "Sorry, there are too many requests right now. Please try again in a minute.";
const SIGNED_OUT_ERROR = "You are signed out. Reload the page to sign in again.";

export function chatErrorMessage(error: unknown) {
  console.error("[shopping-agent]", error);

  return error === "busy" ? BUSY_ERROR : GENERIC_ERROR;
}

export function adminChatErrorMessage(error: unknown) {
  console.error("[admin-agent]", error);

  return error === "busy" ? BUSY_ERROR : GENERIC_ERROR;
}

function readApiError(body: string): string | null {
  try {
    const { error } = JSON.parse(body) as { error?: unknown };

    return typeof error === "string" ? error : null;
  } catch {
    return null;
  }
}

/**
 * Turns a `useChat` error into text for the chat. Only messages written in this
 * app are shown; anything else, such as a network error, becomes a general one.
 */
export function toDisplayError(error: Error): string {
  if (error.message === BUSY_ERROR) {
    return BUSY_ERROR;
  }

  // The transport reports a refused request as "Failed to fetch chat: 400 {json}".
  const refused = /^Failed to fetch chat: (4\d\d) ([\s\S]*)$/.exec(error.message);

  if (refused?.[1] === "401") {
    return SIGNED_OUT_ERROR;
  }

  return (refused && readApiError(refused[2])) ?? GENERIC_ERROR;
}
