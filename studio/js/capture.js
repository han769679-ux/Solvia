// 시안을 스마트스토어용 860px 폭 JPEG 조각으로 만든다.
// 캡처용 iframe은 sandbox="allow-same-origin"만 줘서 시안 안의 스크립트가 전혀 실행되지 않게 하고,
// 부모 페이지의 html2canvas(vendor/html2canvas.min.js)로 찍는다.

import { DETAIL_IMAGE_WIDTH, MAX_SLICE_HEIGHT, planSegments } from './parse.js';

const CAPTURE_FRAME_WIDTH = 430;
const SETTLE_MS = 300;
const JPEG_QUALITY = 0.92;

/** 웹 글꼴은 글자가 쓰일 때 조각별로 늦게 받아 fonts.ready가 먼저 끝난다. 쓰는 글꼴·글자를 직접 받아 둔다. */
async function loadUsedFonts(doc) {
  if (!doc.fonts) return;
  const needs = new Map();
  doc.body?.querySelectorAll('*').forEach((el) => {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!text) return;
    const st = doc.defaultView.getComputedStyle(el);
    const font = `${st.fontStyle} ${st.fontWeight} 16px ${st.fontFamily}`;
    needs.set(font, (needs.get(font) ?? '') + text);
  });
  await Promise.all([...needs].map(([font, text]) => doc.fonts.load(font, text).catch(() => null)));
  await doc.fonts.ready;
  // html2canvas는 앱 화면 쪽 캔버스에 글자를 그리므로, 시안 안에서 받은 글꼴을 앱 쪽에도 알려 줘야 한다
  [...doc.fonts].filter((face) => face.status === 'loaded').forEach((face) => {
    try { document.fonts.add(face); } catch { /* 옮길 수 없는 글꼴은 대체 글꼴로 찍힌다 */ }
  });
}

function waitForLoad(frame) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('시안을 불러오지 못했습니다.')), 30000);
    frame.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

/**
 * @param {string} srcdoc 캡처할 문서(buildCaptureDoc 결과)
 * @param {{ gifShots?: Record<string, string>, onProgress?: (done: number, total: number) => void }} [options]
 *   gifShots: GIF 컷 번호 → 원본 GIF data URL. 그 자리는 캡처하지 않고 원본 GIF를 그대로 끼운다.
 * @returns {Promise<{ kind: 'jpg' | 'gif', dataUrl: string }[]>} 위에서 아래 순서
 */
export async function captureDocument(srcdoc, { gifShots = {}, onProgress } = {}) {
  const html2canvas = globalThis.html2canvas;
  if (typeof html2canvas !== 'function') throw new Error('이미지 도구를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');

  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, {
    position: 'fixed', left: '-10000px', top: '0', width: `${CAPTURE_FRAME_WIDTH}px`, height: '900px', border: '0',
  });
  const loaded = waitForLoad(frame);
  frame.srcdoc = srcdoc;
  document.body.append(frame);

  try {
    await loaded;
    const doc = frame.contentDocument;
    if (!doc) throw new Error('시안 문서에 접근할 수 없습니다.');
    doc.documentElement.classList.add('capture');
    await loadUsedFonts(doc);
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

    const width = doc.documentElement.clientWidth;
    const height = doc.documentElement.scrollHeight;
    if (!width || !height) throw new Error('시안 크기를 잴 수 없습니다.');
    frame.style.height = `${height}px`;

    const scale = DETAIL_IMAGE_WIDTH / width;
    const gifRects = Object.keys(gifShots).flatMap((id) => {
      const el = doc.querySelector(`[data-shot="${id}"]`);
      if (!el) return [];
      const rect = el.getBoundingClientRect();
      return [{ id, top: rect.top, bottom: rect.bottom }];
    });
    const segments = planSegments(height, gifRects, Math.floor(MAX_SLICE_HEIGHT / scale));
    const images = [];
    for (const [index, segment] of segments.entries()) {
      if (segment.type === 'gif') {
        images.push({ kind: 'gif', dataUrl: gifShots[segment.id] });
      } else {
        const canvas = await html2canvas(doc.documentElement, {
          scale, x: 0, y: segment.y, width, height: segment.height,
          windowWidth: width, windowHeight: height, scrollX: 0, scrollY: 0,
          backgroundColor: '#ffffff', useCORS: true, logging: false,
        });
        images.push({ kind: 'jpg', dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY) });
      }
      onProgress?.(index + 1, segments.length);
    }
    return images;
  } finally {
    frame.remove();
  }
}
