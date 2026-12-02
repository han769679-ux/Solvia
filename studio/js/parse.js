// 3단계 응답 파싱, 촬영 컷 목록 추출, 스마트스토어용 이미지 분할 계산. 모두 순수 함수.

/** 스마트스토어 상세 이미지 권장 가로폭(px) */
export const DETAIL_IMAGE_WIDTH = 860;
/** 한 장당 최대 세로 길이(px). 너무 긴 이미지는 앱에서 흐리게 줄어들어 나눠 올린다. */
export const MAX_SLICE_HEIGHT = 2000;

const SECTION_HEADINGS = Object.freeze({ copy: '## 카피 원문', cuts: '## 컷리스트' });

/**
 * 3단계 응답에서 HTML·카피 원문·컷리스트를 분리한다.
 * @param {string} text
 * @returns {{ html: string, copy: string, cuts: string }}
 */
export function parseMockupResponse(text) {
  const source = String(text ?? '');
  const fence = source.match(/```html\s*\n([\s\S]*?)\n```/i);
  const html = fence ? fence[1].trim() : extractBareHtml(source);
  return {
    html,
    copy: sectionAfter(source, SECTION_HEADINGS.copy, SECTION_HEADINGS.cuts),
    cuts: sectionAfter(source, SECTION_HEADINGS.cuts, null),
  };
}

function extractBareHtml(source) {
  const start = source.search(/<!doctype html|<html[\s>]/i);
  if (start === -1) return '';
  const end = source.toLowerCase().lastIndexOf('</html>');
  return end === -1 ? '' : source.slice(start, end + '</html>'.length).trim();
}

function sectionAfter(source, heading, nextHeading) {
  const start = source.indexOf(heading);
  if (start === -1) return '';
  const bodyStart = start + heading.length;
  const end = nextHeading ? source.indexOf(nextHeading, bodyStart) : -1;
  return source.slice(bodyStart, end === -1 ? undefined : end).trim();
}

/**
 * 시안 HTML에 들어 있는 촬영 컷 번호(P01, G01…)를 등장 순서대로 중복 없이 돌려준다.
 * @param {string} html
 * @returns {{ id: string, kind: 'photo' | 'gif', label: string }[]}
 */
export function listShots(html) {
  const found = new Map();
  const pattern = /<([a-z0-9]+)[^>]*\bdata-shot=["']([PG]\d{2,3})["'][^>]*>([\s\S]*?)<\/\1>/gi;
  for (const match of String(html ?? '').matchAll(pattern)) {
    const id = match[2].toUpperCase();
    if (found.has(id)) continue;
    const label = match[3].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    found.set(id, { id, kind: id.startsWith('G') ? 'gif' : 'photo', label });
  }
  return [...found.values()];
}

/**
 * 실제 사진이 정해진 컷을 덮어쓰는 CSS. 컷 번호는 형식을 다시 검사해 CSS 주입을 막는다.
 * @param {Record<string, string>} photos 컷 번호 → data:image/... URL
 */
export function buildShotCss(photos) {
  return Object.entries(photos ?? {})
    .filter(([id, url]) => /^[PG]\d{2,3}$/.test(id) && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url))
    .map(([id, url]) => `[data-shot="${id}"]{background:url("${url}") center/cover no-repeat!important;color:transparent!important;font-size:0!important}`)
    .join('\n');
}

/**
 * 캡처한 전체 높이를 스마트스토어용 조각 높이 목록으로 나눈다.
 * @param {number} totalHeight 캡처 이미지 전체 높이(px)
 * @param {number} [maxHeight]
 * @returns {{ y: number, height: number }[]}
 */
export function sliceHeights(totalHeight, maxHeight = MAX_SLICE_HEIGHT) {
  const total = Math.floor(Number(totalHeight));
  const max = Math.floor(Number(maxHeight));
  if (!Number.isFinite(total) || total <= 0) return [];
  if (!Number.isFinite(max) || max <= 0) throw new Error('조각 높이는 1 이상이어야 합니다.');
  const slices = [];
  for (let y = 0; y < total; y += max) {
    slices.push({ y, height: Math.min(max, total - y) });
  }
  return slices;
}

/** 모델별 100만 토큰당 가격(USD). 화면에 대략적인 비용을 보여 주는 용도. */
export const MODEL_PRICES = Object.freeze({
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
});

/**
 * @param {string} model
 * @param {{ input_tokens?: number, output_tokens?: number, cache_read_input_tokens?: number, cache_creation_input_tokens?: number }} usage
 * @returns {number} USD
 */
export function estimateCost(model, usage) {
  const price = MODEL_PRICES[model];
  if (!price || !usage) return 0;
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25;
  const cached = usage.cache_read_input_tokens ?? 0;
  const output = usage.output_tokens ?? 0;
  return (input * price.input + cached * price.cacheRead + output * price.output) / 1_000_000;
}

/**
 * 캡처할 문서를 위에서부터 "이미지 조각"과 "GIF 원본" 순서로 나눈다.
 * GIF 자리는 캡처하지 않고 원본 GIF를 그대로 끼워 넣기 위해 비워 둔다.
 * @param {number} totalHeight 문서 전체 높이(CSS px)
 * @param {{ id: string, top: number, bottom: number }[]} gifRects GIF 컷 위치(CSS px)
 * @param {number} maxSliceHeight 이미지 조각 최대 높이(CSS px)
 * @returns {({ type: 'image', y: number, height: number } | { type: 'gif', id: string })[]}
 */
export function planSegments(totalHeight, gifRects = [], maxSliceHeight = MAX_SLICE_HEIGHT) {
  const total = Math.floor(Number(totalHeight));
  if (!Number.isFinite(total) || total <= 0) return [];
  const gifs = gifRects
    .map((r) => ({ id: r.id, top: Math.max(0, Math.floor(r.top)), bottom: Math.min(total, Math.ceil(r.bottom)) }))
    .filter((r) => r.bottom > r.top)
    .sort((a, b) => a.top - b.top);

  const segments = [];
  let cursor = 0;
  const pushImages = (from, to) => {
    sliceHeights(to - from, maxSliceHeight).forEach(({ y, height }) => {
      segments.push({ type: 'image', y: from + y, height });
    });
  };
  for (const gif of gifs) {
    if (gif.top < cursor) continue; // 겹치는 GIF는 앞의 것만 쓴다
    pushImages(cursor, gif.top);
    segments.push({ type: 'gif', id: gif.id });
    cursor = gif.bottom;
  }
  pushImages(cursor, total);
  return segments;
}
