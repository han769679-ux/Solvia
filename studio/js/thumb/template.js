// 상세페이지 템플릿(순수 함수): 입력값 → 상세페이지 HTML(폭 430px, 캡처하면 860px 이미지).
// 대표님이 넣은 글자는 모두 이스케이프하고, 사진은 이 기기에서 만든 data:image URL만 받는다.

import { findRiskyPhrases, findBlanks } from '../compliance.js';

export const BASE_COLORS = Object.freeze(['#e2b33b', '#e07b2e', '#c8453a', '#3f7a4a', '#5b3f8c', '#3a6fbf', '#7a5232', '#222222']);
export const TEMPLATES = Object.freeze([
  { id: 'band', label: '컬러 띠' },
  { id: 'frame', label: '액자 사진' },
  { id: 'title', label: '큰 제목' },
]);
export const POINTS = Object.freeze(['산지직송', '가정용 실속', 'GAP 인증', '선물용']);
export const POINT_NEEDS = Object.freeze({
  산지직송: '농가에서 바로 보내는 상품일 때만',
  'GAP 인증': '농가의 GAP 인증서를 받아 두었을 때만',
});
export const DRONE_POINTS = Object.freeze(['정품', '당일출고', 'A/S 지원', 'KC 인증']);
export const DRONE_POINT_NEEDS = Object.freeze({
  정품: '공급처에서 정품 확인을 받았을 때만',
  당일출고: '공급처가 그날 보내 주는 시간 안에 주문했을 때만',
  'A/S 지원': '공급처와 A/S 방법을 정해 두었을 때만',
  'KC 인증': '아래 KC 인증번호 칸을 채웠을 때만',
});
/** 상품 종류별 강조 포인트와 근거 안내 */
export const pointsFor = (line) => (line === 'drone' ? DRONE_POINTS : POINTS);
export const needsFor = (line) => (line === 'drone' ? DRONE_POINT_NEEDS : POINT_NEEDS);
export const MAX_PHOTOS = 9;
export const MAX_SPECS = 20;

/**
 * 사양 붙여넣기 → [['주파수','5.8GHz'], ...]. 엑셀·웹 표 복사(탭), "|" 표, "항목: 값", "항목 = 값",
 * 두 칸 이상 띄운 줄을 모두 받는다. 글머리표(-, •, 1.)와 표 머리줄·구분줄은 뺀다. 나눌 곳이 없는 줄은 값만 있는 줄.
 */
export function parseSpecs(text) {
  return String(text ?? '').split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:[-•·*▶■□○●]+|\d+[.)])\s*/, '').replace(/^\||\|$/g, '').trim())
    .filter((line) => line && !/^[\s|:-]+$/.test(line))
    .map((line) => {
      const cells = /[\t|]/.test(line) ? line.split(/\s*[\t|]+\s*/).filter(Boolean) : null;
      if (cells) return cells.length > 1 ? [cells[0], cells.slice(1).join(' / ')] : ['', cells[0] ?? ''];
      const m = line.match(/^([^:：=]+?)\s*[:：=]\s*(.+)$/) ?? line.match(/^(\S.*?)\s{2,}(.+)$/);
      return m ? [m[1].trim(), m[2].trim()] : ['', line];
    })
    .filter(([k, v], i) => !(i === 0 && /^(항목|구분|사양|spec)/i.test(k) && /^(내용|값|사양|상세|value)/i.test(v)))
    .slice(0, MAX_SPECS);
}
export const MAX_NOTICE = 50;
export const MAX_CUSTOM_POINTS = 2;
export const MAX_POINT_LENGTH = 6;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const isPhoto = (url) => /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(String(url ?? ''));
/** 바탕색 위에 올릴 글자색(밝은 바탕은 검정, 어두운 바탕은 흰색) */
const textOn = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1f1f1f' : '#fff';
};
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c ?? '')) ? c : BASE_COLORS[1]);

/** 쉼표로 나눈 옵션: "3kg, 5kg,,10과" → ['3kg','5kg','10과'] */
export function parseOptions(text) {
  return String(text ?? '').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
}

/** 넣은 글자 중 위험 표현 목록 */
export function templateWarnings(input) {
  const text = [input.name, input.origin, input.notice, input.kc, input.specs, ...(input.customPoints ?? [])].join(' ');
  return findRiskyPhrases(text);
}

/** 올리기 전에 채울 빈칸: 글자 속 자리표시와 읽지 못한 사진 자리(막지는 않고 알려만 준다) */
export function templateBlanks(input) {
  const text = [input.name, input.origin, input.notice, input.kc, input.specs, input.cs, input.returnTo, input.asInfo, ...(input.customPoints ?? [])].join(' ');
  const blanks = findBlanks(text).map((b) => `"${b}" 자리가 남아 있습니다. 실제 내용으로 바꿔 주세요.`);
  const badPhotos = (input.photos ?? []).filter((p) => !isPhoto(p)).length;
  return badPhotos ? [...blanks, `사진 ${badPhotos}장은 읽을 수 없어 빠집니다. 다시 넣어 주세요.`] : blanks;
}

/** 만들기 전에 꼭 고칠 것: 오류 문구 목록 */
export function templateErrors(input) {
  const errors = [];
  if (!String(input.name ?? '').trim()) errors.push('상품명을 넣어 주세요.');
  const photos = (input.photos ?? []).filter(isPhoto);
  if (!photos.length) errors.push('사진을 1장 이상 넣어 주세요.');
  if (input.line === 'drone' && (input.points ?? []).includes('KC 인증') && !String(input.kc ?? '').trim()) {
    errors.push('"KC 인증"을 넣으려면 KC 인증번호를 적어 주세요.');
  }
  if ((input.photos ?? []).length > MAX_PHOTOS) errors.push(`사진은 ${MAX_PHOTOS}장까지입니다.`);
  if (String(input.notice ?? '').length > MAX_NOTICE) errors.push(`안내 메시지는 ${MAX_NOTICE}자까지입니다.`);
  (input.customPoints ?? []).forEach((p) => {
    if (String(p).length > MAX_POINT_LENGTH) errors.push(`강조 포인트 "${p}"는 ${MAX_POINT_LENGTH}자까지입니다.`);
  });
  return errors;
}

function styles(color, template) {
  const band = template === 'band';
  const frame = template === 'frame';
  const big = template === 'title';
  return `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:430px;background:#fff;color:#1f1f1f;font-family:Pretendard,'Noto Sans KR','Apple SD Gothic Neo',sans-serif;word-break:keep-all;line-height:1.6}
.c{color:${color}}
.head{padding:${big ? '56px 24px 32px' : '40px 24px 28px'};text-align:center;${band ? `background:${color};color:#fff` : ''}}
.origin{font-size:15px;font-weight:700;letter-spacing:.08em;${band ? 'color:#fff;opacity:.9' : `color:${color}`}}
h1{font-size:${big ? 41 : 30}px;line-height:1.25;font-weight:900;margin-top:8px}
.points{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:18px}
.points span{font-size:14px;font-weight:700;padding:6px 14px;border-radius:999px;${band ? `background:#fff;color:${color}` : `background:${color};color:#fff`}}
.event{margin:20px 24px 0;padding:16px;border:2px dashed ${color};border-radius:12px;text-align:center;font-size:15px}
.event strong{display:block;font-size:18px;color:${color}}
.photos{padding:${frame ? '24px' : '0'};${frame ? `background:${color}1f` : ''}}
.photos img{display:block;width:100%;${frame ? 'border:8px solid #fff;border-radius:4px;box-shadow:0 6px 18px rgba(0,0,0,.18);margin-bottom:20px' : 'margin-bottom:4px'}}
.sec{padding:36px 24px 8px}
.sec:nth-of-type(even){background:#f5f5f5;padding-bottom:24px}
.sec.acc{background:${color};color:${textOn(color)};padding-bottom:36px}
.sec.acc h2{background:none;color:inherit;padding:0}
.sec.acc .opts li{background:#fff;color:#1f1f1f;border-color:#fff}
.sec h2{font-size:${big ? 26 : 21}px;font-weight:900;text-align:center;margin-bottom:16px;${band ? `background:${color};color:#fff;padding:10px;border-radius:6px` : `color:${color}`}}
.opts{list-style:none;display:grid;gap:8px}
.opts li{border:1px solid #ddd;border-radius:10px;padding:12px 16px;font-size:17px;font-weight:700;text-align:center}
.notice{margin:24px;padding:16px;background:#f6f3ec;border-left:5px solid ${color};font-size:16px;font-weight:600}
.notice.acc{margin:0;padding:32px 24px;background:${color};color:${textOn(color)};border-left:0;text-align:center}
.info{font-size:14px;color:#444}
.info p{margin-bottom:8px}
.specs{width:100%;border-collapse:collapse;font-size:15px}
.specs th,.specs td{border:1px solid #ddd;padding:10px 12px;text-align:left;vertical-align:top}
.specs th{width:36%;background:#f6f6f6;font-weight:700}
`;
}

/** 대표님이 적은 반품·A/S 조건(빈 칸은 빼고) */
function returnLines(input) {
  return [['반품 보내실 곳', input.returnTo], ['반품 배송비', input.returnFee], ['A/S', input.asInfo], ['문의', input.cs]]
    .filter(([, v]) => String(v ?? '').trim())
    .map(([k, v]) => `<p>${k}: ${esc(v)}</p>`).join('\n  ');
}

function fruitInfo(input, direct) {
  return `<section class="sec"><h2>배송 안내</h2><div class="info">
  ${input.origin ? `<p>산지: ${esc(input.origin)}</p>` : ''}
  <p>${direct ? '산지(농가)에서 바로 포장해 보내 드립니다.' : '주문 확인 후 포장해 보내 드립니다.'} 산지 사정과 날씨에 따라 발송이 하루이틀 늦어질 수 있습니다.</p>
</div></section>
<section class="sec"><h2>교환·반품 안내</h2><div class="info">
  <p>신선식품 특성상 단순 변심에 의한 교환·반품은 어렵습니다.</p>
  <p>받으신 상품이 파손·부패되었다면 받은 날 사진과 함께 연락 주세요. 확인 후 교환 또는 환불해 드립니다.</p>
  ${returnLines(input)}
</div></section>`;
}

function droneInfo(input) {
  const specs = parseSpecs(input.specs);
  return `${specs.length ? `<section class="sec"><h2>제품 사양</h2><table class="specs">${specs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table></section>` : ''}
<section class="sec"><h2>제품 정보</h2><div class="info">
  ${input.origin ? `<p>브랜드·제조사: ${esc(input.origin)}</p>` : ''}
  ${input.kc ? `<p>KC 인증번호: ${esc(input.kc)}</p>` : ''}
  <p>사용 전 제품에 함께 든 설명서를 꼭 읽어 주세요.</p>
</div></section>
<section class="sec"><h2>배송 안내</h2><div class="info">
  <p>주문 확인 후 공급처에서 바로 보내 드립니다. 재고 사정에 따라 발송이 늦어지면 미리 연락드립니다.</p>
</div></section>
<section class="sec"><h2>교환·반품 안내</h2><div class="info">
  <p>받으신 날부터 7일 안에 교환·반품을 신청할 수 있습니다. 사용했거나 고객 부주의로 망가져 다시 팔 수 없게 된 제품은 어렵습니다.</p>
  <p>불량·파손은 받은 날 사진과 함께 연락 주세요. 확인 후 교환 또는 환불해 드립니다.</p>
  ${returnLines(input)}
</div></section>`;
}

/**
 * @param {{ name: string, origin?: string, options?: string, photos: string[], color?: string, template?: string,
 *   points?: string[], customPoints?: string[], reviewEvent?: boolean, notice?: string, cs?: string,
 *   line?: 'fruit' | 'drone', kc?: string }} input
 * @returns {string} 완성 HTML 문서
 */
export function buildDetailHtml(input) {
  const color = safeColor(input.color);
  const template = TEMPLATES.some((t) => t.id === input.template) ? input.template : 'band';
  const photos = (input.photos ?? []).filter(isPhoto).slice(0, MAX_PHOTOS);
  const [main, ...rest] = photos;
  const points = [...(input.points ?? []), ...(input.customPoints ?? []).map((p) => String(p).trim()).filter(Boolean)];
  const options = parseOptions(input.options);
  const direct = points.includes('산지직송');
  const drone = input.line === 'drone';
  // 진한 포인트색 칸은 앞쪽(옵션)·뒤쪽(안내 메시지)에 하나씩. 띠 템플릿은 머리가 이미 진한 칸이라 옵션은 뺀다.
  const accentOptions = template !== 'band' && rest.length > 0;
  const img = (src, alt) => `<img src="${src}" alt="${esc(alt)}">`;

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${styles(color, template)}</style></head><body>
<header class="head">
  ${input.origin ? `<p class="origin">${esc(input.origin)}</p>` : ''}
  <h1>${esc(input.name)}</h1>
  ${points.length ? `<div class="points">${points.map((p) => `<span>${esc(p)}</span>`).join('')}</div>` : ''}
</header>
${input.reviewEvent ? `<div class="event"><strong>포토 리뷰 이벤트</strong>받아 보신 그대로, 좋은 점도 아쉬운 점도 사진과 함께 남겨 주시면 감사 쿠폰을 드립니다.</div>` : ''}
<section class="photos">${main ? img(main, `${input.name} 대표 사진`) : ''}</section>
${options.length ? `<section class="sec${accentOptions ? ' acc' : ''}"><h2>${drone ? '구성 안내' : '옵션 안내'}</h2><ul class="opts">${options.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></section>` : ''}
${rest.length ? `<section class="sec"><h2>상품 사진</h2></section><section class="photos">${rest.map((p, i) => img(p, `${input.name} 사진 ${i + 2}`)).join('')}</section>` : ''}
${input.notice ? `<p class="notice acc">${esc(input.notice)}</p>` : ''}
${drone ? droneInfo(input) : fruitInfo(input, direct)}
</body></html>`;
}
