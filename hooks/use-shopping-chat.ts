"use client";

import type { ShoppingAgentUIMessage } from "@/lib/agent";

import { useWorkflowChat } from "./use-workflow-chat";

export function useShoppingChat() {
  return useWorkflowChat<ShoppingAgentUIMessage>({
    id: "shopping-assistant",
    api: "/api/chat",
    storageKey: "ship-it-shop:chat",
  });
}
