import { describe, expect, it } from 'vitest';

import {
  buildGeneralPrompt,
  buildRagPrompt,
  normalizeConversationHistory,
  parseQueryIntent,
  toSourceCitations,
  type RetrievedChunk,
} from './rag-prompt';

const sampleChunks: RetrievedChunk[] = [
  {
    id: 'c1',
    documentId: 'd1',
    title: '연차 규정',
    content: '연차는 입사일 기준으로 부여됩니다.',
    section: '제3조',
    page: 2,
    similarity: 0.89,
  },
  {
    id: 'c2',
    documentId: 'd1',
    title: '연차 규정',
    content: '중복 섹션 청크입니다.',
    section: '제3조',
    page: 2,
    similarity: 0.84,
  },
];

describe('rag-prompt helpers', () => {
  it('deduplicates source citations by document, section, and page', () => {
    const citations = toSourceCitations(sampleChunks);
    expect(citations).toHaveLength(1);
    expect(citations[0]?.title).toBe('연차 규정');
    expect(citations[0]?.section).toBe('제3조');
  });

  it('builds a grounded prompt containing context documents and question', () => {
    const prompt = buildRagPrompt('연차는 어떻게 부여되나요?', sampleChunks);
    expect(prompt).toContain('[참고 문서]');
    expect(prompt).toContain('연차 규정');
    expect(prompt).toContain('연차는 어떻게 부여되나요?');
  });

  it('includes conversation history in rag prompt when provided', () => {
    const prompt = buildRagPrompt('이것도 해당돼?', sampleChunks, [
      { role: 'user', content: '정보처리기사 자격증을 취득했어.' },
      { role: 'assistant', content: '기사 등급은 축하금 50만 원입니다.' },
    ]);
    expect(prompt).toContain('[이전 대화]');
    expect(prompt).toContain('정보처리기사 자격증을 취득했어.');
    expect(prompt).toContain('기사 등급은 축하금 50만 원입니다.');
  });

  it('builds a general prompt with conversation history', () => {
    const prompt = buildGeneralPrompt('그럼 공부 팁 알려줘', [
      { role: 'user', content: '정보처리기사 준비 중이야' },
    ]);
    expect(prompt).toContain('일반 질문');
    expect(prompt).toContain('[이전 대화]');
    expect(prompt).toContain('정보처리기사 준비 중이야');
    expect(prompt).toContain('그럼 공부 팁 알려줘');
  });

  it('normalizes conversation history safely', () => {
    const normalized = normalizeConversationHistory([
      { role: 'user', content: ' 안녕하세요 ' },
      { role: 'system', content: '무시됨' },
      { role: 'assistant', content: '' },
      null,
      { role: 'assistant', content: '반갑습니다!' },
    ]);
    expect(normalized).toEqual([
      { role: 'user', content: '안녕하세요' },
      { role: 'assistant', content: '반갑습니다!' },
    ]);
  });

  it('parses query intent and defaults ambiguous output to rag', () => {
    expect(parseQueryIntent('GENERAL')).toBe('general');
    expect(parseQueryIntent(' general\n')).toBe('general');
    expect(parseQueryIntent('RAG')).toBe('rag');
    expect(parseQueryIntent('모르겠음')).toBe('rag');
  });
});
