// 시안을 스마트스토어용 860px 폭 JPEG 조각으로 만든다.
// 캡처용 iframe은 sandbox="allow-same-origin"만 줘서 시안 안의 스크립트가 전혀 실행되지 않게 하고,
// 부모 페이지의 html2canvas(vendor/html2canvas.min.js)로 찍는다.

import { DETAIL_IMAGE_WIDTH, MAX_SLICE_HEIGHT, sliceHeights } from './parse.js';

const CAPTURE_FRAME_WIDTH = 430;
const SETTLE_MS = 300;
const JPEG_QUALITY = 0.92;

function waitForLoad(frame) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('시안을 불러오지 못했습니다.')), 30000);
    frame.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

/**
 * @param {string} srcdoc 캡처할 문서(buildFrameDoc 결과)
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<string[]>} 위에서 아래 순서의 JPEG data URL
 */
export async function captureDocument(srcdoc, onProgress) {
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
    await doc.fonts?.ready;
    await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

    const width = doc.documentElement.clientWidth;
    const height = doc.documentElement.scrollHeight;
    if (!width || !height) throw new Error('시안 크기를 잴 수 없습니다.');
    frame.style.height = `${height}px`;

    const scale = DETAIL_IMAGE_WIDTH / width;
    const slices = sliceHeights(height, Math.floor(MAX_SLICE_HEIGHT / scale));
    const images = [];
    for (const [index, slice] of slices.entries()) {
      const canvas = await html2canvas(doc.documentElement, {
        scale, x: 0, y: slice.y, width, height: slice.height,
        windowWidth: width, windowHeight: height, scrollX: 0, scrollY: 0,
        backgroundColor: '#ffffff', useCORS: true, logging: false,
      });
      images.push(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
      onProgress?.(index + 1, slices.length);
    }
    return images;
  } finally {
    frame.remove();
  }
}
