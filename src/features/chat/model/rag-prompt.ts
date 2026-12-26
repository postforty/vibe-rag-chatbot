import type { SourceCitation } from '@/entities/chat';

export interface RetrievedChunk {
  id: string;
  documentId: string;
  title: string;
  content: string;
  section: string | null;
  page: number | null;
  similarity: number;
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type QueryIntent = 'rag' | 'general';

export const NO_CONTEXT_ANSWER =
  '등록된 사내 문서에서 관련 근거를 찾지 못했습니다. 질문을 더 구체적으로 입력하거나 담당 부서에 문의해 주세요.';

const MAX_HISTORY_MESSAGES = 10;

export function normalizeConversationHistory(raw: unknown): ConversationMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter((item): item is { role: unknown; content: unknown } => {
      return typeof item === 'object' && item !== null;
    })
    .map((item) => {
      const role =
        item.role === 'user' || item.role === 'assistant' ? item.role : null;
      const content = typeof item.content === 'string' ? item.content.trim() : '';
      return role && content ? { role, content } : null;
    })
    .filter((item): item is ConversationMessage => item !== null)
    .slice(-MAX_HISTORY_MESSAGES);
}

function formatHistory(history: ConversationMessage[]): string {
  if (history.length === 0) {
    return '';
  }

  return history
    .map((msg) => `${msg.role === 'user' ? '사용자' : '어시스턴트'}: ${msg.content}`)
    .join('\n');
}

export function buildQueryClassificationPrompt(
  question: string,
  history: ConversationMessage[] = [],
): string {
  const historyText = formatHistory(history);

  return [
    '당신은 사용자의 질문 의도를 분류하는 분류기입니다.',
    '다음 질문을 아래 두 가지 중 하나로만 분류하여 정확히 한 단어(RAG 또는 GENERAL)로 출력하세요.',
    '- RAG: 사내 규정, 복지, 경조사, 자격증 지원, 휴가/연차, 경비 정산, 보안 지침, 업무 매뉴얼, 프로젝트 문서 등 회사 내부 문서 검색이 필요한 질문 (이전 사내 문서 대화의 후속 질문 포함)',
    '- GENERAL: 인사, 잡담, 일반 상식, 개념 설명, 번역, 요약, 글쓰기, 코딩 도움 등 사내 문서가 필요 없는 일반 질문',
    ...(historyText ? ['', '[이전 대화]', historyText] : []),
    '',
    `[현재 질문]\n${question}`,
    '',
    '분류 결과:',
  ].join('\n');
}

export function parseQueryIntent(raw: string): QueryIntent {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'GENERAL' || normalized.startsWith('GENERAL')) {
    return 'general';
  }
  return 'rag';
}

export function extractPageNumber(
  content: string,
  fallbackPage: number | null,
): number | null {
  if (fallbackPage !== null) {
    return fallbackPage;
  }
  const match = content.match(/--\s*(\d+)\s*of\s*\d+\s*--/i);
  if (match && match[1]) {
    const parsed = Number.parseInt(match[1], 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function toSourceCitations(chunks: RetrievedChunk[]): SourceCitation[] {
  const seen = new Set<string>();
  const citations: SourceCitation[] = [];

  for (const chunk of chunks) {
    if (seen.has(chunk.documentId)) {
      continue;
    }
    seen.add(chunk.documentId);
    const page = extractPageNumber(chunk.content, chunk.page);
    citations.push({
      documentId: chunk.documentId,
      title: chunk.title,
      section: chunk.section,
      page,
      snippet: chunk.content.slice(0, 180),
    });
  }

  return citations;
}

const MARKDOWN_EMPHASIS_RULE =
  '마크다운 작성 시 강조 기호(**) 안에는 괄호(), 따옴표(\', "), 백틱(`)을 넣지 마세요. (예: **도쿄**(東京)입니다., \'**결제**\'로)';

export function buildRagPrompt(
  question: string,
  chunks: RetrievedChunk[],
  history: ConversationMessage[] = [],
): string {
  const context = chunks
    .map(
      (chunk, idx) =>
        `[문서 ${idx + 1}] ${chunk.title}\n${chunk.content}`,
    )
    .join('\n\n');
  const historyText = formatHistory(history);

  return [
    '당신은 사내 규정과 업무 매뉴얼을 기반으로 답변하는 AI 어시스턴트입니다.',
    '이전 대화 맥락이 있다면 자연스럽게 이어서 이해하고("이것", "그것" 등의 지시어 해석 포함), 사내 규정과 수치에 관한 내용은 반드시 아래 [참고 문서]에 명시된 내용만 근거로 답변하세요.',
    '근거가 없으면 추측하지 말고 관련 문서를 찾지 못했다고 답하세요.',
    MARKDOWN_EMPHASIS_RULE,
    ...(historyText ? ['', '[이전 대화]', historyText] : []),
    '',
    '[참고 문서]',
    context,
    '',
    `[질문]\n${question}`,
  ].join('\n');
}

export function buildGeneralPrompt(
  question: string,
  history: ConversationMessage[] = [],
): string {
  const historyText = formatHistory(history);

  return [
    '당신은 친절하고 유능한 AI 어시스턴트입니다.',
    '이 질문은 사내 문서 검색이 필요 없는 일반 질문입니다. 이전 대화 맥락이 있다면 자연스럽게 참고하여 정확하고 간결하게 답변하세요.',
    MARKDOWN_EMPHASIS_RULE,
    ...(historyText ? ['', '[이전 대화]', historyText] : []),
    '',
    `[질문]\n${question}`,
  ].join('\n');
}
