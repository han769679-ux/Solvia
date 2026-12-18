// 자동 진행(순수 함수): 대표님이 넣은 값을 읽고, 시작 전에 고칠 것을 알려 준다.

export const MAX_AUTORUN_PHOTOS = 9;

const toNumber = (s) => Number(String(s).replace(/[,원\s]/g, ''));

/**
 * "옵션 원가 판매가" 줄 → [{ option, cost, price }]. 엑셀 복사(탭)·쉼표 숫자·"원"도 받는다.
 * 숫자가 없는 줄은 옵션 이름만 쓴다(원가·판매가는 빈칸).
 * 예: "12과 27,000 42,900원" → { option: '12과', cost: '27000', price: '42900' }
 */
export function parseOptionLines(text) {
  return String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.+?)[\s\t]+([\d,]+)\s*원?[\s\t]+([\d,]+)\s*원?$/);
    if (!m) return { option: line.replace(/\t+/g, ' '), cost: '', price: '' };
    return { option: m[1].trim(), cost: String(toNumber(m[2])), price: String(toNumber(m[3])) };
  });
}

/** 시작 전에 꼭 고칠 것 */
export function autorunErrors({ name, options, photos }) {
  const errors = [];
  if (!String(name ?? '').trim()) errors.push('상품명을 넣어 주세요.');
  if (!(options ?? []).length) errors.push('옵션을 한 줄 이상 넣어 주세요.');
  if (!(photos ?? []).length) errors.push('사진을 1장 이상 골라 주세요.');
  if ((photos ?? []).length > MAX_AUTORUN_PHOTOS) errors.push(`사진은 ${MAX_AUTORUN_PHOTOS}장까지입니다.`);
  (options ?? []).forEach((o) => {
    if (o.cost && o.price && Number(o.price) <= Number(o.cost)) errors.push(`"${o.option}" 판매가가 원가보다 낮거나 같습니다.`);
  });
  return errors;
}

/** 정밀 ① 제품 정보의 판매가 칸에 넣을 글: "12과 42,900원 / 15과 38,900원" */
export function priceSummary(options) {
  return (options ?? []).filter((o) => o.price)
    .map((o) => `${o.option} ${Number(o.price).toLocaleString('ko-KR')}원`).join(' / ');
}
