// 썸네일 뱃지 규칙(순수 함수). 좌표는 1000×1000 썸네일 기준.

import { findRiskyPhrases } from '../compliance.js';

export const SIZE = 1000;
export const MAX_BADGES = 2;
export const MAX_CUSTOM_LENGTH = 6;

/** need: 근거가 있어야 쓸 수 있는 뱃지 */
export const PRESET_BADGES = Object.freeze([
  { text: '오늘의 특가', color: '#d7261e' },
  { text: '한정 특가', color: '#d7261e' },
  { text: '산지직송', color: '#2f6b3a', need: '농가에서 바로 보내는 상품일 때만' },
  { text: '당일수확', color: '#2f6b3a', need: '수확한 날 발송하는 농가일 때만' },
  { text: '당도선별', color: '#c25a00', need: '농가가 당도계로 선별할 때만(측정값 확인)' },
  { text: '무료배송', color: '#1b2a41' },
]);

/** 드론 상품(스마트스토어)용 뱃지 */
export const DRONE_BADGES = Object.freeze([
  { text: '오늘의 특가', color: '#d7261e' },
  { text: '당일출고', color: '#1b2a41', need: '공급처가 그날 보내 주는 시간 안에 주문했을 때만' },
  { text: '정품', color: '#2f6b3a', need: '공급처에서 정품 확인(수입·유통 서류)을 받았을 때만' },
  { text: 'A/S 지원', color: '#2f6b3a', need: '공급처와 A/S 방법을 정해 두었을 때만' },
  { text: 'KC 인증', color: '#c25a00', need: '상품의 KC 인증번호를 받아 두었을 때만' },
  { text: '무료배송', color: '#1b2a41' },
]);

/** 뱃지를 하나 더한다. 최대 개수를 넘거나 같은 글자면 그대로 돌려준다. */
export function addBadge(badges, badge) {
  if (badges.length >= MAX_BADGES || badges.some((b) => b.text === badge.text)) return badges;
  const slot = badges.length;
  return [...badges, { ...badge, x: slot === 0 ? 230 : 770, y: 140 }];
}

/** 직접 입력 뱃지 글자 검사: 오류 문구 또는 '' */
export function customBadgeError(text) {
  const t = String(text ?? '').trim();
  if (!t) return '뱃지 글자를 넣어 주세요.';
  if (t.length > MAX_CUSTOM_LENGTH) return `뱃지 글자는 ${MAX_CUSTOM_LENGTH}자까지입니다.`;
  const risky = findRiskyPhrases(t);
  return risky.length ? `"${risky[0].word}"은(는) 쓰기 어려운 표현입니다: ${risky[0].reason}` : '';
}

/** 뱃지 사각형(글자 폭은 그리는 쪽에서 재서 넘긴다) */
export function badgeRect(badge, textWidth, fontSize = 64) {
  const w = textWidth + fontSize * 1.1;
  const h = fontSize * 1.7;
  return { x: badge.x - w / 2, y: badge.y - h / 2, w, h };
}

/** 썸네일 밖으로 나가지 않게 가운데 좌표를 맞춘다 */
export function clampCenter(x, y, w, h) {
  return {
    x: Math.min(SIZE - w / 2, Math.max(w / 2, x)),
    y: Math.min(SIZE - h / 2, Math.max(h / 2, y)),
  };
}

/** 사진을 정사각형에 그릴 위치. zoom 1 = 꽉 채움(fit이면 전체 보이기), 오프셋은 -1~1 */
export function coverRect(imgW, imgH, zoom = 1, offsetX = 0, offsetY = 0, fit = false) {
  const scale = (SIZE / (fit ? Math.max(imgW, imgH) : Math.min(imgW, imgH))) * zoom;
  const w = imgW * scale;
  const h = imgH * scale;
  return { x: ((SIZE - w) / 2) * (1 + offsetX) + 0, y: ((SIZE - h) / 2) * (1 + offsetY) + 0, w, h }; // + 0: -0 없애기
}
