import { describe, expect, it } from 'vitest';

import { parseFollowUpSuggestions } from './follow-ups';

describe('parseFollowUpSuggestions', () => {
  it('parses a JSON array and caps results at maxCount', () => {
    const raw = JSON.stringify([
      '연차 이월 기준은 무엇인가요?',
      '반차 신청 절차가 어떻게 되나요?',
      '병가 제출 서류는 무엇인가요?',
      '추가 질문 4번',
    ]);

    expect(parseFollowUpSuggestions(raw, 3)).toEqual([
      '연차 이월 기준은 무엇인가요?',
      '반차 신청 절차가 어떻게 되나요?',
      '병가 제출 서류는 무엇인가요?',
    ]);
  });

  it('parses numbered/bulleted lines and deduplicates entries', () => {
    const raw = [
      '1. 법인카드 정산 기한은 언제인가요?',
      '- 영수증 분실 시 처리 방법은 무엇인가요?',
      '2. 법인카드 정산 기한은 언제인가요?',
    ].join('\n');

    expect(parseFollowUpSuggestions(raw)).toEqual([
      '법인카드 정산 기한은 언제인가요?',
      '영수증 분실 시 처리 방법은 무엇인가요?',
    ]);
  });

  it('returns an empty array for blank input', () => {
    expect(parseFollowUpSuggestions('   ')).toEqual([]);
  });

  it('parses a JSON array wrapped in markdown code fences', () => {
    const raw = [
      '```json',
      '[',
      '  "다양성 및 포용성 지원(DEIB)과 관련된 복지 제도는 어떤 것이 있나요?",',
      '  "비혼 선언 지원 기준은 무엇인가요?"',
      ']',
      '```',
    ].join('\n');

    expect(parseFollowUpSuggestions(raw, 3)).toEqual([
      '다양성 및 포용성 지원(DEIB)과 관련된 복지 제도는 어떤 것이 있나요?',
      '비혼 선언 지원 기준은 무엇인가요?',
    ]);
  });
});
