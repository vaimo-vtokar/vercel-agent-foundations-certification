"use client";

import type { UIMessage } from "ai";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface WorkflowChatOptions {
  id: string;
  api: string;
  storageKey: string;
}

function storageKeys(storageKey: string) {
  return { messagesKey: `${storageKey}:messages`, runKey: `${storageKey}:run-id` };
}

export function clearSavedChat(storageKey: string) {
  const { messagesKey, runKey } = storageKeys(storageKey);

  localStorage.removeItem(messagesKey);
  localStorage.removeItem(runKey);
}

export function useWorkflowChat<M extends UIMessage>({ id, api, storageKey }: WorkflowChatOptions) {
  const { messagesKey: MESSAGES_KEY, runKey: RUN_KEY } = storageKeys(storageKey);

  const readSavedMessages = useCallback((): M[] => {
    try {
      const raw = localStorage.getItem(MESSAGES_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];

      return Array.isArray(parsed) ? (parsed as M[]) : [];
    } catch {
      return [];
    }
  }, [MESSAGES_KEY]);

  const forgetActiveRun = useCallback(() => {
    localStorage.removeItem(RUN_KEY);
  }, [RUN_KEY]);

  const transport = useMemo(() => {
    return new WorkflowChatTransport<M>({
      api,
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

        return { ...rest, api: `${api}/${encodeURIComponent(runId)}/stream` };
      },
    });
  }, [api, RUN_KEY, forgetActiveRun]);

  const chat = useChat<M>({
    id,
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
  }, [messages, status, isRestored, MESSAGES_KEY]);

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
  }, [setMessages, resumeStream, stop, readSavedMessages, MESSAGES_KEY, RUN_KEY]);

  const stopReply = useCallback(() => {
    forgetActiveRun();
    void stop();
  }, [stop, forgetActiveRun]);

  const startNewChat = useCallback(() => {
    forgetActiveRun();
    localStorage.removeItem(MESSAGES_KEY);
    setMessages([]);
  }, [setMessages, forgetActiveRun, MESSAGES_KEY]);

  return { ...chat, isRestored, stop: stopReply, startNewChat };
}
