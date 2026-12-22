"use client";

import { Bot } from "lucide-react";
import { useEffect, useRef } from "react";

import { useSidebar } from "@/components/ui/sidebar";

export function AgentButton() {
  const { open, openMobile, isMobile, toggleSidebar } = useSidebar();
  const isOpen = isMobile ? openMobile : open;

  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpenMobile = useRef(false);

  useEffect(() => {
    if (wasOpenMobile.current && !openMobile) {
      buttonRef.current?.focus();
    }

    wasOpenMobile.current = openMobile;
  }, [openMobile]);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggleSidebar}
      aria-label="Toggle agent panel"
      aria-expanded={isOpen}
      className="text-muted-foreground transition-colors hover:text-foreground"
    >
      <Bot className="h-5 w-5" aria-hidden />
    </button>
  );
}
