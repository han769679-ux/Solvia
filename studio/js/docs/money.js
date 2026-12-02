// 견적서·거래명세표 금액 계산(순수 함수). 세액은 공급가액의 10%, 원 단위 미만 버림.

const DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL_UNITS = ['', '십', '백', '천'];
const BIG_UNITS = ['', '만', '억', '조', '경'];

/** 11000000 → "일천일백만" (서류 관례대로 십·백·천 앞의 "일"도 씀) */
export function koreanNumber(value) {
  const n = Math.floor(Math.abs(Number(value) || 0));
  if (n === 0) return '영';
  const digits = String(n).split('').reverse().map(Number);
  const groups = [];
  for (let g = 0; g * 4 < digits.length; g += 1) {
    let text = '';
    for (let i = 3; i >= 0; i -= 1) {
      const d = digits[g * 4 + i] ?? 0;
      if (d) text += DIGITS[d] + SMALL_UNITS[i];
    }
    if (text) groups.unshift(text + BIG_UNITS[g]);
  }
  return (Number(value) < 0 ? '마이너스 ' : '') + groups.join('');
}

/** "일금 일천일백만 원정 (₩11,000,000)" */
export function koreanAmountLine(value) {
  return `일금 ${koreanNumber(value)} 원정 (₩${formatWon(value)})`;
}

export function formatWon(value) {
  return Math.round(Number(value) || 0).toLocaleString('ko-KR');
}

function toNumber(value) {
  const n = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/**
 * @param {{ name?: string, spec?: string, unit?: string, qty?: number|string, price?: number|string, note?: string }[]} items
 * @param {{ taxFree?: boolean }} [options] 면세 품목(예: 과일 등 미가공 농산물)이면 세액 0
 */
export function calcItems(items, { taxFree = false } = {}) {
  const lines = (items ?? [])
    .filter((it) => String(it.name ?? '').trim())
    .map((it) => {
      const qty = toNumber(it.qty);
      const price = toNumber(it.price);
      const supply = Math.round(qty * price);
      const tax = taxFree ? 0 : Math.floor(supply / 10);
      return { ...it, qty, price, supply, tax };
    });
  const supply = lines.reduce((s, l) => s + l.supply, 0);
  const tax = lines.reduce((s, l) => s + l.tax, 0);
  const qty = lines.reduce((s, l) => s + l.qty, 0);
  return { lines, qty, supply, tax, total: supply + tax };
}

/** 받은 금액으로 미수금 계산 */
export function calcBalance(total, paid) {
  const received = Math.max(0, toNumber(paid));
  return { paid: received, unpaid: Math.max(0, total - received), settled: received >= total };
}

/** 사업자등록번호 형식(000-00-00000) 확인. 비어 있으면 통과 */
export function isBizNo(value) {
  const v = String(value ?? '').trim();
  return v === '' || /^\d{3}-?\d{2}-?\d{5}$/.test(v);
}
