"use client";

import type { PromptInputMessage } from "@/components/ai-elements/prompt-input";
import type { AdminAgentUIMessage } from "@/lib/agent";

import { Loader2, SquarePen } from "lucide-react";
import { useState } from "react";

import { CommandStatus } from "@/components/admin-agent/command-status";
import { isMemoryPart, MemoryStatus } from "@/components/admin-agent/memory-status";
import { AdminToolStatus, isAdminToolPart } from "@/components/admin-agent/tool-status";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion } from "@/components/ai-elements/suggestion";
import { ChatError } from "@/components/chat-error";
import { Button } from "@/components/ui/button";
import { useAdminChat } from "@/hooks/use-admin-chat";

const STARTER_PROMPTS = [
  "Show me low-stock items",
  "What were yesterday's top sellers?",
  "Summarize this week's revenue",
  "Which urgent support tickets are still open?",
  "Which products have the highest return rate?",
  "Which top sellers are low on stock?",
];

const GREETING = `Hi! I can look into support tickets, returns, inventory and sales. I have read-only access to store data. Tell me your preferences and I will remember them.`;

const DISCLAIMER = "Store Admin Agent can make mistakes. Check information.";

function hasVisibleContent(message: AdminAgentUIMessage | undefined) {
  return (
    message?.parts.some((p) => {
      return (
        (p.type === "text" && p.text.length > 0) ||
        p.type === "tool-bash" ||
        isMemoryPart(p) ||
        isAdminToolPart(p)
      );
    }) ?? false
  );
}

function Disclaimer() {
  return <p className="text-xs text-muted-foreground">{DISCLAIMER}</p>;
}

export function AdminAgentChat() {
  const [input, setInput] = useState("");
  const {
    messages,
    status,
    error,
    sendMessage,
    regenerate,
    stop,
    clearError,
    isRestored,
    startNewChat,
  } = useAdminChat();

  const isBusy = status === "submitted" || status === "streaming";
  const lastMessage = messages.at(-1);
  const isWaiting =
    status === "submitted" || (status === "streaming" && !hasVisibleContent(lastMessage));

  const send = (text: string) => {
    if (!text || isBusy) {
      return;
    }

    if (error) {
      clearError();
    }

    sendMessage({ text });
  };

  const handleSubmit = (message: PromptInputMessage) => {
    send(message.text.trim());
    setInput("");
  };

  const handleRegenerate = () => {
    clearError();
    regenerate();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1" aria-label="Store admin agent conversation">
        <ConversationContent>
          {!isRestored ? null : messages.length === 0 ? (
            <Message from="assistant">
              <MessageContent>
                <p>{GREETING}</p>
              </MessageContent>
              <ul aria-label="Suggested questions" className="flex flex-col items-start gap-2">
                {STARTER_PROMPTS.map((s) => {
                  return (
                    <li key={s}>
                      <Suggestion
                        suggestion={s}
                        onClick={send}
                        variant="secondary"
                        size="default"
                        className="h-auto py-2 text-left whitespace-normal"
                      />
                    </li>
                  );
                })}
              </ul>
            </Message>
          ) : (
            messages
              .filter((message) => {
                return message.role === "user" || hasVisibleContent(message);
              })
              .map((message) => {
                const isStreamingReply = isBusy && message.id === lastMessage?.id;

                return (
                  <Message key={message.id} from={message.role}>
                    <MessageContent>
                      {message.parts.map((p, i) => {
                        if (p.type === "text") {
                          return <MessageResponse key={i}>{p.text}</MessageResponse>;
                        }

                        if (p.type === "tool-bash") {
                          return <CommandStatus key={p.toolCallId} part={p} />;
                        }

                        if (isMemoryPart(p)) {
                          return <MemoryStatus key={p.toolCallId} part={p} />;
                        }

                        return isAdminToolPart(p) ? (
                          <AdminToolStatus key={p.toolCallId} part={p} />
                        ) : null;
                      })}
                    </MessageContent>
                    {message.role === "assistant" && !isStreamingReply && <Disclaimer />}
                  </Message>
                );
              })
          )}

          {isWaiting && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Thinking…
            </div>
          )}

          {error && !isBusy && <ChatError error={error} onRetry={handleRegenerate} />}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t p-3">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              aria-label="Message the store admin agent"
              value={input}
              onChange={(e) => {
                return setInput(e.currentTarget.value);
              }}
              placeholder="Ask admin agent…"
              maxLength={2000}
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={startNewChat}
                  disabled={isBusy}
                  className="text-muted-foreground"
                >
                  <SquarePen className="size-3.5" aria-hidden />
                  New chat
                </Button>
              )}
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={stop} disabled={!isBusy && !input.trim()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
