"use client";

import { X } from "lucide-react";

import { AgentChat } from "@/components/agent-chat";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarHeader, useSidebar } from "@/components/ui/sidebar";

export function AgentSidebar() {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Sidebar side="right" collapsible="offcanvas">
      <SidebarHeader>
        <div className="flex min-h-8 items-center justify-between px-2">
          <div className="text-sm font-semibold">Ship It Shop Agent</div>
          {isMobile && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Close chat"
              onClick={() => {
                setOpenMobile(false);
              }}
            >
              <X className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent className="overflow-hidden p-0">
        <AgentChat />
      </SidebarContent>
    </Sidebar>
  );
}
