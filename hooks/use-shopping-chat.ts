"use client";

import type { ShoppingAgentUIMessage } from "@/lib/agent";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const MESSAGES_KEY = "ship-it-shop:chat:messages";
const RUN_KEY = "ship-it-shop:chat:run-id";

function readSavedMessages(): ShoppingAgentUIMessage[] {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed) ? (parsed as ShoppingAgentUIMessage[]) : [];
  } catch {
    return [];
  }
}

function forgetActiveRun() {
  localStorage.removeItem(RUN_KEY);
}

export function useShoppingChat() {
  const transport = useMemo(() => {
    return new WorkflowChatTransport<ShoppingAgentUIMessage>({
      api: "/api/chat",
      onChatSendMessage: (response) => {
        const runId = response.headers.get("x-workflow-run-id");

        if (runId) {
          localStorage.setItem(RUN_KEY, runId);
        }
      },
      onChatEnd: forgetActiveRun,
      prepareReconnectToStreamRequest: ({ api: _api, ...rest }) => {
        const runId = localStorage.getItem(RUN_KEY);

        if (!runId) {
          throw new Error("No reply to reconnect to.");
        }

        return { ...rest, api: `/api/chat/${encodeURIComponent(runId)}/stream` };
      },
    });
  }, []);

  const chat = useChat<ShoppingAgentUIMessage>({
    id: "shopping-assistant",
    transport,
    onError: forgetActiveRun,
  });
  const { messages, status, setMessages, resumeStream, stop } = chat;
  const [isRestored, setIsRestored] = useState(false);

  const isBusyRef = useRef(false);

  isBusyRef.current = status === "submitted" || status === "streaming";

  useEffect(() => {
    const saved = readSavedMessages();

    if (saved.length > 0) {
      setMessages(saved);
    }

    if (localStorage.getItem(RUN_KEY)) {
      void resumeStream();
    }

    setIsRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (!isRestored) {
      return;
    }

    const lastRole = messages.at(-1)?.role;
    const isSettled = status === "ready" || status === "error";

    if (isSettled || lastRole === "user") {
      localStorage.setItem(MESSAGES_KEY, JSON.stringify(messages));
    }
  }, [messages, status, isRestored]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) {
        return;
      }

      if (event.key === MESSAGES_KEY && event.newValue === null) {
        void stop();
        setMessages([]);

        return;
      }

      if (isBusyRef.current) {
        return;
      }

      if (event.key === MESSAGES_KEY) {
        setMessages(readSavedMessages());
      }

      if (event.key === RUN_KEY && event.newValue) {
        setMessages(readSavedMessages());
        void resumeStream();
      }
    };

    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, [setMessages, resumeStream, stop]);

  const stopReply = useCallback(() => {
    forgetActiveRun();
    void stop();
  }, [stop]);

  const startNewChat = useCallback(() => {
    forgetActiveRun();
    localStorage.removeItem(MESSAGES_KEY);
    setMessages([]);
  }, [setMessages]);

  return { ...chat, isRestored, stop: stopReply, startNewChat };
}
