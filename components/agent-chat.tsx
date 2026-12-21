"use client";

import type { PromptInputMessage } from "@/components/ai-elements/prompt-input";
import type { ShoppingAgentUIMessage } from "@/lib/agent";

/**
 * Welcome! This is the chat panel you will edit for the workshop!
 *
 * During the workshop you'll connect it to a real agent: swap the
 * local `useState` for `useChat` from the AI SDK, point the form
 * at `sendMessage`, and render each message's `parts` inside
 * `<ConversationContent>`.
 *
 * Workshop docs: https://ship-sf-agent-foundations-docs.vercel.app/docs/chat-agent
 */
import { AlertCircle, Loader2, RotateCcw, SquarePen } from "lucide-react";
import { useState } from "react";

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
import {
  hasToolCard,
  isShoppingToolPart,
  ShoppingToolPartView,
} from "@/components/shopping-agent/tool-part";
import { Button } from "@/components/ui/button";
import { useShoppingChat } from "@/hooks/use-shopping-chat";

const STARTER_PROMPTS = [
  "Find a gift under $30",
  "Show me hats and hoodies",
  "I want to return an order",
];

const GREETING =
  "Hi! I'm the Ship It Shop assistant. I can find products, compare options or start a return.";

const DISCLAIMER = "Shopping Assistant can make mistakes.";

function hasVisibleContent(message: ShoppingAgentUIMessage | undefined) {
  return (
    message?.parts.some((p) => {
      return (p.type === "text" && p.text.length > 0) || (isShoppingToolPart(p) && hasToolCard(p));
    }) ?? false
  );
}

function Disclaimer() {
  return <p className="text-xs text-muted-foreground">{DISCLAIMER}</p>;
}

export function AgentChat() {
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
  } = useShoppingChat();

  const isBusy = status === "submitted" || status === "streaming";
  const lastMessage = messages.at(-1);
  const isWaiting =
    status === "submitted" || (status === "streaming" && !hasVisibleContent(lastMessage));

  const handleSubmit = (message: PromptInputMessage) => {
    const text = message.text.trim();

    if (!text || isBusy) {
      return;
    }

    if (error) {
      clearError();
    }

    sendMessage({ text });
    setInput("");
  };

  const handleStarterSubmit = (text: string) => {
    if (isBusy) {
      return;
    }

    sendMessage({ text });
  };

  const cardActions = { onSend: handleStarterSubmit, disabled: isBusy };

  const handleStop = () => {
    stop();
  };

  const handleRegenerate = () => {
    clearError();
    regenerate();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1" aria-label="Shopping assistant conversation">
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
                        onClick={handleStarterSubmit}
                        variant="secondary"
                        size="default"
                        className="h-auto py-2 text-left whitespace-normal"
                      />
                    </li>
                  );
                })}
              </ul>
              <Disclaimer />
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
                        switch (p.type) {
                          case "text":
                            return <MessageResponse key={i}>{p.text}</MessageResponse>;
                          default:
                            return isShoppingToolPart(p) ? (
                              <ShoppingToolPartView
                                key={p.toolCallId}
                                part={p}
                                actions={cardActions}
                              />
                            ) : null;
                        }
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

          {error && !isBusy && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
            >
              <div className="flex items-center gap-2 text-destructive">
                <AlertCircle className="size-4 shrink-0" aria-hidden />
                <span>Sorry, the assistant could not answer right now. Please try again.</span>
              </div>
              <Button size="sm" variant="outline" className="self-start" onClick={handleRegenerate}>
                <RotateCcw className="size-3.5" aria-hidden />
                Retry
              </Button>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t p-3">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              aria-label="Message the shopping assistant"
              value={input}
              onChange={(e) => {
                return setInput(e.currentTarget.value);
              }}
              placeholder="Ask a Ship It Shop Agent…"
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
            <PromptInputSubmit
              status={status}
              onStop={handleStop}
              disabled={!isBusy && !input.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
