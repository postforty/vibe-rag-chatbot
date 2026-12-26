"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { MaterialIcon } from "@/shared/ui";
import { AppSidebar } from "@/widgets/app-shell";
import type { SourceCitation } from "@/entities/chat";
import { MarkdownContent } from "./markdown-content";
import { SourceDetailModal } from "./source-detail-modal";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
  followUps?: string[];
  isError?: boolean;
}

export interface ChatWorkspaceProps {
  userSlot?: React.ReactNode;
}

export function ChatWorkspace({ userSlot }: ChatWorkspaceProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedSource, setSelectedSource] = useState<SourceCitation | null>(
    null,
  );

  const handleNewChat = () => {
    setMessages([]);
    setInput("");
    setSidebarOpen(false);
  };

  const submitQuestion = async (overrideQuestion?: string) => {
    const question = (overrideQuestion ?? input).trim();
    if (!question || isLoading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: question,
    };
    const assistantId = `assistant-${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      sources: [],
    };

    const history = messages
      .filter((msg) => !msg.isError && msg.content.trim().length > 0)
      .slice(-10)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history }),
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error || "채팅 요청에 실패했습니다.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulatedAnswer = "";
      let accumulatedSources: SourceCitation[] = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          const event = JSON.parse(line) as {
            type?: string;
            content?: string;
            sources?: SourceCitation[];
            message?: string;
          };

          if (event.type === "sources" && Array.isArray(event.sources)) {
            accumulatedSources = event.sources;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId ? { ...msg, sources: event.sources } : msg,
              ),
            );
          } else if (event.type === "token" && typeof event.content === "string") {
            accumulatedAnswer += event.content;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, content: msg.content + event.content }
                  : msg,
              ),
            );
          } else if (event.type === "error") {
            throw new Error(event.message || "답변 생성 중 오류가 발생했습니다.");
          }
        }
      }

      if (accumulatedAnswer && accumulatedSources.length > 0) {
        void fetch("/api/chat/follow-ups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            answer: accumulatedAnswer,
            snippets: accumulatedSources.map((s) => s.snippet),
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { suggestions?: string[] } | null) => {
            if (data?.suggestions && data.suggestions.length > 0) {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, followUps: data.suggestions }
                    : msg,
                ),
              );
            }
          })
          .catch(() => {
            // 추천 질문 생성 실패는 주요 답변 흐름을 방해하지 않습니다.
          });
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "답변 생성 중 오류가 발생했습니다.";
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantId
            ? { ...msg, content: message, isError: true }
            : msg,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitQuestion();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submitQuestion();
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface">
      <AppSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        userSlot={userSlot}
        topAction={
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg border border-light-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change"
          >
            <MaterialIcon name="add_comment" className="text-[18px]" />
            <span>새 대화 시작</span>
          </button>
        }
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-light-surface">
        {/* Mobile Top Header (< lg) */}
        <header className="sticky top-0 z-30 lg:hidden bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-sm flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="메뉴 열기"
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change"
          >
            <MaterialIcon name="menu" className="text-[20px]" />
          </button>

          <span className="font-title text-title-md text-light-on-surface truncate">
            사내 지식 AI
          </span>

          <button
            type="button"
            onClick={handleNewChat}
            aria-label="새 대화 시작"
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change"
          >
            <MaterialIcon name="edit_square" className="text-[20px]" />
          </button>
        </header>

        {/* Desktop Subtle Context Bar */}
        <div className="hidden lg:flex items-center justify-between px-gutter-xl py-gutter-md bg-light-surface-container-lowest border-b border-light-outline-variant">
          <div className="flex items-center gap-gutter-md">
            <span className="font-title text-title-md text-light-on-surface">
              새 대화
            </span>
            <span className="inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-low text-light-on-surface-variant font-mono text-mono-sm border border-light-outline-variant">
              <span
                className="w-1.5 h-1.5 rounded-full bg-light-outline"
                aria-hidden="true"
              />
              <span>사내 문서 연동 대기</span>
            </span>
          </div>
        </div>

        {/* Main Scrollable Chat Container */}
        <main className="flex-1 w-full max-w-4xl mx-auto px-gutter-lg lg:px-gutter-xl py-gutter-xl pb-40 flex flex-col gap-gutter-xl">
          {messages.length === 0 ? (
            <section
              aria-label="초기 안내 화면"
              className="flex-1 flex flex-col justify-center items-start gap-gutter-xl py-section"
            >
              <div className="flex flex-col gap-gutter-md max-w-prose">
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm bg-light-primary-tint text-light-on-primary-tint font-mono text-mono-md border border-light-primary/20 w-fit">
                  <MaterialIcon name="verified_user" className="text-[16px]" />
                  근거 기반 사내 지식 AI
                </span>
                <h1 className="font-headline text-display-md-mobile lg:text-display-md text-light-on-surface text-balance">
                  사내 규정과 업무 매뉴얼을 바로 찾아드립니다
                </h1>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                  인사·복지 규정, 보안 지침, 경비 정산 매뉴얼, 프로젝트 기술 문서
                  등 승인된 사내 문서를 바탕으로 출처와 함께 정확한 답변을
                  제공합니다. 문서에 근거가 없는 내용은 추측하지 않고 담당 부서를
                  안내합니다.
                </p>
              </div>
            </section>
          ) : (
            <section
              aria-label="대화 내역"
              className="flex flex-col gap-gutter-lg"
            >
              {messages.map((msg) => (
                <article
                  key={msg.id}
                  className={
                    msg.role === "user"
                      ? "self-end max-w-[85%] rounded-md bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md font-body text-body-md whitespace-pre-wrap"
                      : `self-start w-full max-w-prose rounded-md px-gutter-lg py-gutter-md font-body text-body-md border ${
                          msg.isError
                            ? "bg-light-surface-container-low border-red-300 text-red-700 whitespace-pre-wrap"
                            : "bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface"
                        }`
                  }
                >
                  <div>
                    {msg.role === "assistant" && !msg.isError ? (
                      msg.content ? (
                        <MarkdownContent content={msg.content} />
                      ) : isLoading ? (
                        "답변 생성 중..."
                      ) : (
                        ""
                      )
                    ) : (
                      msg.content
                    )}
                  </div>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-gutter-md pt-gutter-sm border-t border-light-outline-variant flex flex-wrap gap-gutter-xs">
                      {msg.sources.map((src, idx) => (
                        <button
                          key={`${msg.id}-src-${idx}`}
                          type="button"
                          onClick={() => setSelectedSource(src)}
                          className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-low text-light-on-surface-variant font-mono text-mono-sm border border-light-outline-variant hover:border-light-primary hover:text-light-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary transition-colors duration-state-change cursor-pointer"
                        >
                          <MaterialIcon name="description" className="text-[14px]" />
                          <span>{src.title}</span>
                          {src.page !== null && (
                            <span className="text-light-outline">· p.{src.page}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="mt-gutter-md pt-gutter-sm border-t border-light-outline-variant space-y-gutter-xs">
                      <p className="font-label text-label-sm text-light-on-surface-variant flex items-center gap-1">
                        <MaterialIcon name="lightbulb" className="text-[14px]" />
                        <span>이어서 질문해 보세요</span>
                      </p>
                      <div className="flex flex-wrap gap-gutter-xs">
                        {msg.followUps.map((suggestion, idx) => (
                          <button
                            key={`${msg.id}-fu-${idx}`}
                            type="button"
                            disabled={isLoading}
                            onClick={() => void submitQuestion(suggestion)}
                            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded bg-light-primary-tint/40 text-light-on-primary-tint font-body text-body-sm border border-light-primary/20 hover:bg-light-primary-tint hover:border-light-primary/40 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-state-change cursor-pointer text-left"
                          >
                            <MaterialIcon name="arrow_forward" className="text-[14px] shrink-0" />
                            <span>{suggestion}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
        </main>

        {/* Fixed Bottom Natural Language Input Bar */}
        <div className="sticky bottom-0 z-20 bg-light-surface/95 border-t border-light-outline-variant px-gutter-lg lg:px-gutter-xl py-gutter-md">
          <form
            onSubmit={handleSubmit}
            className="max-w-4xl mx-auto flex flex-col gap-gutter-xs"
          >
            <div className="flex items-end gap-gutter-sm p-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant focus-within:border-light-primary focus-within:ring-1 focus-within:ring-light-primary transition-colors duration-state-change">
              <label htmlFor="chat-query-input" className="sr-only">
                사내 문서 관련 질문 입력
              </label>
              <textarea
                id="chat-query-input"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                placeholder="사내 규정, 매뉴얼, 프로젝트 문서에 대해 질문하세요..."
                className="flex-1 resize-none border-0 bg-transparent px-gutter-sm py-gutter-sm text-body-md font-body text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:ring-0 focus:outline-none min-h-[44px]"
              />
              <button
                type="submit"
                aria-label="질문 전송"
                disabled={isLoading || !input.trim()}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] min-w-[44px] px-gutter-md lg:px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg border border-light-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-state-change shrink-0"
              >
                <span className="hidden sm:inline">
                  {isLoading ? "전송 중" : "전송"}
                </span>
                <MaterialIcon name="send" className="text-[18px]" />
              </button>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant text-center">
              답변은 등록된 사내 승인 문서를 기반으로 생성되며, 중요한 의사결정
              전 원본 출처를 확인해 주세요.
            </p>
          </form>
        </div>
      </div>

      <SourceDetailModal
        source={selectedSource}
        onClose={() => setSelectedSource(null)}
      />
    </div>
  );
}
