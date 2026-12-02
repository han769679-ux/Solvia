// 대화 기록 형식 변환. API 모드는 content 블록 배열, Claude 계정(sample) 모드는 글자만 쓴다.

/** content(문자열 또는 블록 배열)에서 글자만 뽑는다. 이미지·검색 결과·생각 블록은 버린다. */
export function contentToText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n')
    .trim();
}

/**
 * 저장된 대화를 sample 입력용 [{role, content: string}]로 바꾼다. 빈 턴은 뺀다.
 * @param {Array<{role: string, content: unknown}>} messages
 */
export function toTextTurns(messages) {
  return (messages ?? [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m) => ({ role: m.role, content: contentToText(m.content) }))
    .filter((m) => m.content.trim() !== '');
}

/** 이어쓰기 요청 문구 */
export const CONTINUE_PROMPT = '답이 길이 제한으로 끊겼어. 끊긴 바로 다음 글자부터 이어서 써. 앞 내용을 반복하지 말고, 설명도 붙이지 마.';

/** 끊긴 답과 이어 쓴 답을 붙인다. 이어 쓴 답이 코드 펜스로 다시 시작하면 그 펜스를 벗긴다. */
export function joinContinuation(previous, next) {
  const cleaned = String(next ?? '').replace(/^\s*```[a-z]*\s*\n/i, '');
  return `${previous}${cleaned}`;
}
