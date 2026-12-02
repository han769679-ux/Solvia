// 아티팩트(claude.ai) 안에서 돌 때: API 키 없이 보는 사람의 Claude 계정으로 요청한다(sample 기능).
// sample은 기억이 없어서 매번 규칙 + 지금까지의 대화를 글자로 다시 보낸다. 웹 검색은 할 수 없다.

import { SYSTEM_PROMPT } from './prompts.js';
import { toTextTurns, joinContinuation, CONTINUE_PROMPT } from './turns.js';
import { OPUS } from './models.js';

const MAX_CONTINUATIONS = 3;

const ERROR_COPY = Object.freeze({
  not_granted: 'Claude 사용을 허용하지 않아 실행할 수 없습니다. 아티팩트의 권한 메뉴에서 허용한 뒤 새로고침해 주세요.',
  sampling_disabled: '이 계정에서는 아티팩트가 Claude를 쓸 수 없습니다.',
  rate_limited: 'Claude 사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.',
  session_expired: 'Claude 로그인이 만료되었습니다. 다시 로그인한 뒤 시도해 주세요.',
  prompt_too_large: '보낼 내용이 너무 깁니다. 첨부 자료나 확정 근거를 줄여 주세요.',
  refused: 'Claude가 이 요청을 거절했습니다. 표현을 바꿔 다시 시도해 주세요.',
  empty_completion: 'Claude가 빈 답을 냈습니다. 다시 시도해 주세요.',
  image_rejected: '사진을 보낼 수 없습니다. 다른 사진(JPG·PNG)으로 바꿔 주세요.',
  cancelled: '중지했습니다.',
});

/** sample 오류를 화면에 보여 줄 Error로 바꾼다. */
export function sampleError(error) {
  const code = error?.code;
  const message = ERROR_COPY[code] ?? '연결이 잠시 끊겼습니다. 다시 시도해 주세요.';
  const wrapped = new Error(message);
  wrapped.code = code;
  wrapped.partial = error?.text ?? '';
  return wrapped;
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: match[1] });
}

/**
 * @param {Function} sample claude.use('sample') 결과
 */
export function createSampleBackend(sample) {
  let imageLimits = null;
  const limitsReady = sample.limits?.().then((l) => { imageLimits = l?.images ?? null; }).catch(() => {});

  async function run({ model, messages, userText, images = [], onText, onStatus, signal }) {
    await limitsReady;
    const history = toTextTurns(messages);
    const options = {
      model,
      modelTier: model === OPUS ? 'complex' : 'default',
      effort: 'high',
      cache: false,
      signal,
    };
    const blobs = imageLimits ? images.map(dataUrlToBlob).filter(Boolean).slice(0, imageLimits.maxCount) : [];
    if (images.length && !imageLimits) onStatus?.('이 화면에서는 사진을 보낼 수 없어 글자만 보냅니다…');

    let turns = [{ role: 'user', content: SYSTEM_PROMPT }, ...history, { role: 'user', content: userText }];
    let text = '';
    let truncated = false;
    onStatus?.('생각하는 중…');

    for (let round = 0; round <= MAX_CONTINUATIONS; round += 1) {
      const before = text;
      let result;
      try {
        result = await sample(turns, {
          ...options,
          ...(round === 0 && blobs.length ? { images: blobs } : {}),
          onText: ({ text: partial }) => {
            onStatus?.('작성하는 중…');
            onText?.(joinContinuation(before, partial));
          },
        });
      } catch (error) {
        throw sampleError(error);
      }
      text = joinContinuation(before, result.text);
      truncated = result.truncated;
      if (!truncated) break;
      onStatus?.('답이 길어 이어서 받는 중…');
      turns = [...turns, { role: 'assistant', content: result.text }, { role: 'user', content: CONTINUE_PROMPT }];
    }

    return {
      messages: [...history, { role: 'user', content: userText }, { role: 'assistant', content: text }],
      text,
      usage: null,
      truncated,
    };
  }

  return { mode: 'claude', run };
}
