"use client";

import { Button } from "@/components/ui/button";
import { clearSavedChat } from "@/hooks/use-workflow-chat";
import { logoutAction } from "@/lib/admin-actions";

import { ADMIN_CHAT_STORAGE_KEY } from "./constants";

export function SignOutButton() {
  return (
    <form
      action={logoutAction}
      onSubmit={() => {
        clearSavedChat(ADMIN_CHAT_STORAGE_KEY);
      }}
    >
      <Button type="submit" variant="ghost" size="sm">
        Sign out
      </Button>
    </form>
  );
}
