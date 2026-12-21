export function chatErrorMessage(error: unknown) {
  console.error("[shopping-agent]", error);

  return "Sorry, something went wrong on our side. Please try again.";
}
