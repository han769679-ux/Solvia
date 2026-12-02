// Claude API 호출. 공식 TypeScript SDK를 브라우저용으로 번들한 vendor/anthropic-sdk.js를 쓴다.
// API 키는 이 브라우저(localStorage)에만 있고, Anthropic API로만 전송된다.

import Anthropic from '../vendor/anthropic-sdk.js';
import { SYSTEM_PROMPT } from './prompts.js';

export const DEFAULT_MODEL = 'claude-opus-5-5';
export const MODELS = Object.freeze([
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (기본, 품질 우선)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (절반 가격)' },
]);

const MAX_TOKENS = 64000;
const MAX_CONTINUATIONS = 5;
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const WEB_SEARCH_TOOL = Object.freeze({ type: 'web_search_20260209', name: 'web_search', max_uses: 10 });

/** 사용자에게 보여 줄 한국어 오류 메시지 */
export function describeError(error) {
  if (error instanceof Anthropic.AuthenticationError) return 'API 키가 올바르지 않습니다. 설정에서 키를 다시 확인해 주세요.';
  if (error instanceof Anthropic.PermissionDeniedError) return '이 API 키로는 선택한 모델을 쓸 수 없습니다.';
  if (error instanceof Anthropic.RateLimitError) return '요청이 많아 잠시 막혔습니다. 1~2분 뒤 다시 시도해 주세요.';
  if (error instanceof Anthropic.APIUserAbortError) return '중지했습니다.';
  if (error instanceof Anthropic.APIConnectionError) return '인터넷 연결을 확인해 주세요.';
  if (error instanceof Anthropic.APIError) return `Claude API 오류(${error.status ?? '알 수 없음'}): ${error.message}`;
  if (error instanceof Error) return error.message;
  return '알 수 없는 오류가 발생했습니다.';
}

/**
 * 대화에 user 메시지를 붙이고 Claude의 답을 스트리밍으로 받는다.
 * 대화 기록은 덧붙이기만 한다(이전 메시지를 고치지 않음).
 * @param {object} args
 * @param {string} args.apiKey
 * @param {string} args.model
 * @param {Array} args.messages 지금까지의 대화
 * @param {Array} args.userContent 이번 user 메시지의 content 블록
 * @param {boolean} [args.webSearch] 웹 검색 도구 사용 여부(1단계)
 * @param {(text: string) => void} [args.onText] 누적 텍스트 콜백
 * @param {(status: string) => void} [args.onStatus]
 * @param {AbortSignal} [args.signal]
 * @returns {Promise<{ messages: Array, text: string, usage: object, truncated: boolean }>}
 */
export async function runTurn({ apiKey, model, messages, userContent, webSearch = false, onText, onStatus, signal }) {
  if (!apiKey) throw new Error('설정에서 Claude API 키를 먼저 넣어 주세요.');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  let history = [...messages, { role: 'user', content: userContent }];
  let text = '';
  let usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };

  for (let round = 0; round <= MAX_CONTINUATIONS; round += 1) {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'high' },
        cache_control: { type: 'ephemeral' },
        betas: [FALLBACK_BETA],
        fallbacks: 'default',
        tools: webSearch ? [WEB_SEARCH_TOOL] : [],
        messages: history,
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type === 'content_block_start') {
        const kind = event.content_block.type;
        if (kind === 'thinking') onStatus?.('생각하는 중…');
        else if (kind === 'server_tool_use') onStatus?.('자료를 검색하는 중…');
        else if (kind === 'text') onStatus?.('작성하는 중…');
      } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        text += event.delta.text;
        onText?.(text);
      }
    }

    const message = await stream.finalMessage();
    usage = addUsage(usage, message.usage);
    history = [...history, { role: 'assistant', content: message.content }];

    if (message.stop_reason === 'refusal') {
      throw new Error('Claude가 이 요청을 거절했습니다. 표현을 바꿔 다시 시도해 주세요.');
    }
    if (message.stop_reason !== 'pause_turn') {
      return { messages: history, text, usage, truncated: message.stop_reason === 'max_tokens' };
    }
    onStatus?.('검색을 이어서 하는 중…');
  }
  return { messages: history, text, usage, truncated: true };
}

function addUsage(total, next) {
  return {
    input_tokens: total.input_tokens + (next?.input_tokens ?? 0),
    output_tokens: total.output_tokens + (next?.output_tokens ?? 0),
    cache_read_input_tokens: total.cache_read_input_tokens + (next?.cache_read_input_tokens ?? 0),
    cache_creation_input_tokens: total.cache_creation_input_tokens + (next?.cache_creation_input_tokens ?? 0),
  };
}

/** 텍스트 + 이미지(data URL) 목록을 user content 블록으로 만든다. 이미지를 텍스트 앞에 둔다. */
export function toUserContent(text, imageDataUrls = []) {
  const images = imageDataUrls
    .map((url) => url.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/))
    .filter(Boolean)
    .map(([, mediaType, data]) => ({ type: 'image', source: { type: 'base64', media_type: mediaType, data } }));
  return [...images, { type: 'text', text }];
}
