"use client";

import { useEffect, useRef, useState } from "react";
import { MaterialIcon } from "@/shared/ui";
import type { SourceCitation } from "@/entities/chat";

interface DocumentChunkItem {
  id: string;
  chunkIndex: number;
  content: string;
}

export interface SourceDetailModalProps {
  source: SourceCitation | null;
  onClose: () => void;
}

function parsePageFromContent(content: string): number | null {
  const match = content.match(/--\s*(\d+)\s*of\s*\d+\s*--/i);
  if (match && match[1]) {
    const parsed = Number.parseInt(match[1], 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function SourceDetailModal({ source, onClose }: SourceDetailModalProps) {
  const [chunks, setChunks] = useState<DocumentChunkItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const highlightedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!source) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [source, onClose]);

  useEffect(() => {
    if (!source) {
      setChunks([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    fetch(`/api/chat/documents/${encodeURIComponent(source.documentId)}/chunks`)
      .then(async (res) => {
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(payload?.error || "문서 청크를 불러오지 못했습니다.");
        }
        return (await res.json()) as { chunks: DocumentChunkItem[] };
      })
      .then((data) => {
        if (!cancelled) {
          setChunks(data.chunks ?? []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "문서 청크를 불러오지 못했습니다.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [source]);

  const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();
  const snippetKey = source?.snippet ? normalizeText(source.snippet).slice(0, 60) : "";

  const highlightedIndex = (() => {
    if (chunks.length === 0) return -1;

    if (snippetKey.length > 0) {
      const bySnippet = chunks.findIndex((chunk) =>
        normalizeText(chunk.content).includes(snippetKey),
      );
      if (bySnippet >= 0) return bySnippet;
    }

    if (source?.page !== null && source?.page !== undefined) {
      const byPage = chunks.findIndex(
        (chunk) => parsePageFromContent(chunk.content) === source.page,
      );
      if (byPage >= 0) return byPage;
    }

    return -1;
  })();

  useEffect(() => {
    if (highlightedIndex < 0) return;

    const frame = window.requestAnimationFrame(() => {
      highlightedRef.current?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [highlightedIndex, chunks]);

  if (!source) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-gutter-lg"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-light-outline-variant shrink-0">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <MaterialIcon
              name="description"
              className="text-[20px] text-light-primary shrink-0"
            />
            <h2
              id="source-modal-title"
              className="font-title text-title-md text-light-on-surface truncate"
            >
              {source.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="출처 상세 닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary shrink-0"
          >
            <MaterialIcon name="close" className="text-[18px]" />
          </button>
        </div>

        <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant flex flex-wrap items-center gap-gutter-xs shrink-0 bg-light-surface">
          <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-low text-light-on-surface-variant font-mono text-mono-sm border border-light-outline-variant">
            <MaterialIcon name="menu_book" className="text-[14px]" />
            {source.page !== null ? `${source.page}페이지` : "페이지 정보 없음"}
          </span>
          {source.section && (
            <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-sm bg-light-surface-container-low text-light-on-surface-variant font-mono text-mono-sm border border-light-outline-variant">
              <MaterialIcon name="bookmark" className="text-[14px]" />
              {source.section}
            </span>
          )}
          {chunks.length > 0 && (
            <span className="ml-auto font-mono text-mono-sm text-light-on-surface-variant">
              전체 {chunks.length}개 청크 · 위아래로 스크롤해 앞뒤 내용 확인
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-gutter-lg py-gutter-md space-y-gutter-md">
          {isLoading ? (
            <p className="font-body text-body-md text-light-on-surface-variant text-center py-8">
              문서 내용을 불러오는 중입니다...
            </p>
          ) : error ? (
            <div className="space-y-gutter-xs">
              <p className="font-body text-body-sm text-red-700">{error}</p>
              <blockquote className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md font-body text-body-md text-light-on-surface whitespace-pre-wrap leading-relaxed">
                {source.snippet || "발췌 내용이 없습니다."}
              </blockquote>
            </div>
          ) : chunks.length > 0 ? (
            chunks.map((chunk, idx) => {
              const isHighlighted = idx === highlightedIndex;
              const chunkPage = parsePageFromContent(chunk.content);

              return (
                <div
                  key={chunk.id}
                  ref={isHighlighted ? highlightedRef : null}
                  className={`rounded border p-gutter-md space-y-gutter-xs transition-colors ${
                    isHighlighted
                      ? "bg-light-primary-tint/50 border-light-primary ring-1 ring-light-primary/30"
                      : "bg-light-surface-container-low border-light-outline-variant"
                  }`}
                >
                  <div className="flex items-center gap-gutter-xs font-mono text-mono-sm text-light-on-surface-variant">
                    <span>청크 #{chunk.chunkIndex + 1}</span>
                    {chunkPage !== null && <span>· {chunkPage}페이지</span>}
                    {isHighlighted && (
                      <span className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-light-primary text-light-on-primary text-[11px]">
                        참고 청크
                      </span>
                    )}
                  </div>
                  <p className="font-body text-body-md text-light-on-surface whitespace-pre-wrap leading-relaxed">
                    {chunk.content}
                  </p>
                </div>
              );
            })
          ) : (
            <blockquote className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md font-body text-body-md text-light-on-surface whitespace-pre-wrap leading-relaxed">
              {source.snippet || "발췌 내용이 없습니다."}
            </blockquote>
          )}
        </div>

        <div className="flex justify-end px-gutter-lg py-gutter-sm border-t border-light-outline-variant bg-light-surface shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[36px] px-gutter-md rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
