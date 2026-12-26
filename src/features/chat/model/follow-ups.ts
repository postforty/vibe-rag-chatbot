export function parseFollowUpSuggestions(
  rawText: string,
  maxCount = 3,
): string[] {
  const trimmed = rawText.trim();
  if (!trimmed || maxCount <= 0) {
    return [];
  }

  // 마크다운 코드 펜스(```json ... ```) 제거
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let candidates: string[] = [];

  // 1) JSON 배열 파싱 시도 (본문 내 첫 [...] 블록 추출 포함)
  const jsonTargets = [unfenced];
  const arrayMatch = unfenced.match(/\[[\s\S]*\]/);
  if (arrayMatch && arrayMatch[0] !== unfenced) {
    jsonTargets.push(arrayMatch[0]);
  }

  let parsedFromJson = false;
  for (const target of jsonTargets) {
    try {
      const parsed = JSON.parse(target);
      if (Array.isArray(parsed)) {
        candidates = parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim());
        parsedFromJson = true;
        break;
      }
    } catch {
      // 다음 후보 또는 줄 단위 폴백으로 이동
    }
  }

  // 2) JSON 파싱 실패 시 줄 단위 폴백 (코드 펜스·괄호 줄 제외)
  if (!parsedFromJson) {
    candidates = unfenced
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) return false;
        if (/^```/.test(line)) return false;
        if (/^[\[\]{}]+[,]?$/.test(line)) return false;
        return true;
      })
      .map((line) =>
        line
          .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
          .replace(/,\s*$/, '')
          .trim(),
      );
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of candidates) {
    const cleaned = item.replace(/^["']|["']$/g, '').trim();
    if (!cleaned || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= maxCount) {
      break;
    }
  }

  return result;
}
