"use client";

import type { AdminAgentUIMessage } from "@/lib/agent";

import { ADMIN_CHAT_STORAGE_KEY } from "@/components/admin-agent/constants";

import { useWorkflowChat } from "./use-workflow-chat";

export function useAdminChat() {
  return useWorkflowChat<AdminAgentUIMessage>({
    id: "admin-assistant",
    api: "/api/admin/chat",
    storageKey: ADMIN_CHAT_STORAGE_KEY,
  });
}
