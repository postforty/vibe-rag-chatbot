"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export interface MarkdownContentProps {
  content: string;
}

/**
 * GFM 파서에서 닫는 `**` 앞이 구두점(`)`, `'`, `"`, `` ` ``)이고
 * 바로 뒤가 문자(한글 조사 등)일 때 굵게 처리가 깨지는 문제를 보정합니다.
 */
function normalizeMarkdownEmphasis(markdown: string): string {
  return markdown
    .replace(/\*\*([^*()\n]+)(\([^()\n]+\))\*\*(?=[가-힣A-Za-z0-9])/g, "**$1**$2")
    .replace(/\*\*'([^'\n]+)'\*\*/g, "'**$1**'")
    .replace(/\*\*"([^"\n]+)"\*\*/g, '"**$1**"')
    .replace(/\*\*`([^`\n]+)`\*\*/g, "`$1`");
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  const normalizedContent = normalizeMarkdownEmphasis(content);

  return (
    <div className="space-y-2.5 leading-relaxed break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="m-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 my-1.5 space-y-1">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 my-1.5 space-y-1">{children}</ol>
          ),
          li: ({ children }) => <li className="m-0">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-light-on-surface">
              {children}
            </strong>
          ),
          h1: ({ children }) => (
            <h1 className="text-lg font-semibold mt-3 mb-1">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold mt-3 mb-1">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold mt-2 mb-1">{children}</h3>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className?.includes("language-"));
            if (isBlock) {
              return (
                <code
                  className="block overflow-x-auto rounded bg-light-surface-container-low border border-light-outline-variant p-3 font-mono text-mono-sm"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded bg-light-surface-container-low px-1.5 py-0.5 font-mono text-mono-sm text-light-on-surface"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-2 overflow-x-auto">{children}</pre>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-light-outline-variant pl-3 text-light-on-surface-variant my-2">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-sm border border-light-outline-variant">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-left font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-light-outline-variant px-2.5 py-1.5">
              {children}
            </td>
          ),
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-light-primary underline hover:opacity-80"
            >
              {children}
            </a>
          ),
        }}
      >
        {normalizedContent}
      </ReactMarkdown>
    </div>
  );
}
