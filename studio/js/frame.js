// 시안 HTML에 앱 스타일(캡처 모드·실제 촬영 사진)을 끼워 넣는다.
// 시안은 AI가 만든 코드라서 앱과 다른 출처의 iframe에서만 띄운다:
//   미리보기 = sandbox="allow-scripts"(모션 확인용, 앱 저장소 접근 불가)
//   캡처     = sandbox="allow-same-origin"(스크립트 실행 불가)

const CAPTURE_STYLE = '<style>html.capture *,html.capture *::before,html.capture *::after{animation:none!important;transition:none!important}</style>';

/**
 * @param {string} html 시안 HTML
 * @param {{ shotCss?: string }} [options]
 * @returns {string} iframe srcdoc
 */
export function buildFrameDoc(html, { shotCss = '' } = {}) {
  const source = String(html ?? '');
  const safeCss = shotCss.replace(/<\//g, '<\\/');
  const headExtra = `${CAPTURE_STYLE}${safeCss ? `<style>${safeCss}</style>` : ''}`;
  return /<\/head>/i.test(source)
    ? source.replace(/<\/head>/i, `${headExtra}</head>`)
    : `${headExtra}${source}`;
}

const ACTIVE_TAGS = 'script, noscript, iframe, frame, object, embed, base, meta[http-equiv]';

/**
 * 캡처용 문서: 스크립트·이벤트 속성·외부 문서 삽입을 모두 지운 정적 HTML.
 * DOMParser는 스크립트를 실행하지 않으므로 안전하게 정리할 수 있다(브라우저 전용).
 * @param {string} html
 * @param {{ shotCss?: string }} [options]
 */
export function buildCaptureDoc(html, options = {}) {
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
  doc.querySelectorAll(ACTIVE_TAGS).forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'src' || name === 'xlink:href') && value.startsWith('javascript:'))) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return buildFrameDoc(`<!doctype html>\n${doc.documentElement.outerHTML}`, options);
}
