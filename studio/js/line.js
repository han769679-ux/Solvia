// 상품 종류: 과일(토스쇼핑·쿠팡, 면세) / 드론 상품(스마트스토어, 과세). 화면 전체가 이 값에 맞춰 바뀐다.

const KEY = 'studio.line.v1';

export const LINES = Object.freeze({
  fruit: { label: '과일', shops: '토스쇼핑·쿠팡', channels: ['toss', 'coupang'], taxable: false },
  drone: { label: '드론 상품', shops: '스마트스토어', channels: ['smartstore'], taxable: true },
});

export function getLine() {
  try {
    const saved = localStorage.getItem(KEY);
    return Object.hasOwn(LINES, saved ?? '') ? saved : 'fruit';
  } catch {
    return 'fruit';
  }
}

export function setLine(line) {
  if (!Object.hasOwn(LINES, line)) return;
  try { localStorage.setItem(KEY, line); } catch { /* 저장이 막혀도 이번 화면에서는 바뀐다 */ }
}
