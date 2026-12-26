// 마진 계산(순수 함수).
// 과일(미가공 농산물)은 면세: 상품 부가세 없음, 판매처 수수료의 부가세 10%는 돌려받지 못해 비용으로 뺀다.
// 드론 상품은 과세(일반과세자 기준): 판매가 속 부가세를 내고, 매입가·수수료에 낸 부가세는 공제받는다.

export const FEE_VAT = 0.1;
export const TARGET_SOURCING_RATIO = 0.7;
export const DEFAULT_WEIGHTS = ['1kg', '2kg', '3kg', '5kg'];

/** 처음 채워 두는 판매처 수수료율(%, 부가세 빼고). 토스 8%는 2026-12-26 공식 정산 안내의 기본 판매 수수료. 스마트스토어는 직접 넣는다. */
export const DEFAULT_FEES = Object.freeze({ smartstore: '', toss: '8', coupang: '10.6' });

/** 저장해 둔 수수료율에서 빈칸은 기본값으로 채운다. */
export function mergeFees(saved = {}) {
  const typed = Object.entries(saved).filter(([, v]) => String(v ?? '').trim() !== '');
  return { ...DEFAULT_FEES, ...Object.fromEntries(typed) };
}

export function toNumber(value) {
  const n = Number(String(value ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** 수수료율 10.6 → 실제로 빠지는 비율 0.1166 (수수료 + 수수료의 부가세) */
export function effectiveRate(feePercent) {
  return (toNumber(feePercent) / 100) * (1 + FEE_VAT);
}

/**
 * 한 줄 계산. 쿠폰적용 최종가를 비우면 판매가로 계산한다.
 * @param {{ cost?: any, price?: any, finalPrice?: any, shipping?: any, qty?: any }} row shipping: 1건 보내는 택배비(셀러 부담)
 * @param {number|string} feePercent 판매처 수수료율(%) — 부가세 빼고
 * @param {{ taxable?: boolean }} [options] taxable: 과세 상품(판매가·원가는 부가세 포함 금액)
 */
export function calcRow(row, feePercent, { taxable = false } = {}) {
  const cost = toNumber(row.cost);
  const sale = String(row.finalPrice ?? '').trim() === '' ? toNumber(row.price) : toNumber(row.finalPrice);
  const fee = Math.round(sale * effectiveRate(feePercent));
  const shipping = toNumber(row.shipping);
  // 낼 부가세 = 판매가 속 부가세 − 매입가 속 부가세 − 수수료의 부가세
  const vat = taxable ? Math.round(sale / 11) - Math.round(cost / 11) - Math.round((sale * toNumber(feePercent)) / 1000) : 0;
  const net = sale - cost - shipping - fee - vat;
  const qty = String(row.qty ?? '').trim() === '' ? 1 : toNumber(row.qty);
  return {
    sale,
    shipping,
    fee,
    vat,
    net,
    marginRate: sale > 0 ? net / sale : null,
    discount: Math.max(0, toNumber(row.price) - sale),
    qty,
    total: net * qty,
  };
}

/**
 * 체험단 비용. 체험단 고객이 판매가로 사면 수수료가 빠지고, 보낸 과일 원가와 리뷰비(판매가 환급 포함 X)가 든다.
 * 1건 비용 = 리뷰비(택배비 포함) + 보낸 과일 원가 + 판매가 × 실제 수수료율
 */
export function calcReview({ reviewFee, count, price, cost }, feePercent) {
  const n = toNumber(count);
  const perFee = Math.round(toNumber(price) * effectiveRate(feePercent));
  const reviewTotal = toNumber(reviewFee) * n;
  const costTotal = toNumber(cost) * n;
  const feeTotal = perFee * n;
  return { reviewTotal, costTotal, feeTotal, total: reviewTotal + costTotal + feeTotal };
}

/** 경쟁 판매가(빈칸 제외) 평균과 목표 소싱가(평균 × 0.7) */
export function targetSourcing(prices) {
  const list = prices.map(toNumber).filter((n) => n > 0);
  if (!list.length) return { count: 0, average: 0, target: 0 };
  const average = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
  return { count: list.length, average, target: Math.round(average * TARGET_SOURCING_RATIO) };
}

/** 과일 이름으로 기본 중량 줄을 만든다: "사과" → 사과 1kg, 2kg, 3kg, 5kg */
export function rowsForFruit(fruit) {
  const name = String(fruit ?? '').trim();
  if (!name) return [];
  return DEFAULT_WEIGHTS.map((w) => ({ name: `${name} ${w}`, cost: '', price: '', finalPrice: '', shipping: '', qty: '' }));
}

/** 드론 상품처럼 중량이 없는 상품: 이름 그대로 한 줄 */
export function rowsForProduct(product) {
  const name = String(product ?? '').trim();
  return name ? [{ name, cost: '', price: '', finalPrice: '', shipping: '', qty: '' }] : [];
}

/** 기간 정산 항목(빼는 돈). 판매금액에서 이 항목을 모두 빼면 진짜 순수익. */
export const SETTLE_COSTS = Object.freeze([
  ['fee', '수수료(정산서 기준, 배송비 수수료 포함)'],
  ['refund', '반품 환불(판매처가 고객에게 돌려준 금액)'],
  ['cost', '원가(거래처 발주 결제 합계)'],
  ['loss', '반품·취소 손실(결제했는데 거래처에서 못 돌려받은 발주액)'],
  ['review', '체험단 비용(진행비·배송비·수수료)'],
  ['ads', '광고비'],
  ['etc', '부분 환불·기타 비용'],
]);

/**
 * 기간 진짜 순수익 = 판매금액 − 빼는 돈 전부. 체험단 빼기 전 금액도 같이 준다.
 * @param {Record<string, any>} f sales(판매가 합계 − 셀러 할인)와 SETTLE_COSTS 키
 */
export function calcSettlement(f) {
  const sales = toNumber(f.sales);
  const costs = Object.fromEntries(SETTLE_COSTS.map(([k]) => [k, Math.abs(toNumber(f[k]))]));
  const net = sales - Object.values(costs).reduce((a, b) => a + b, 0);
  return { sales, costs, net, beforeReview: net + costs.review, rate: sales > 0 ? net / sales : null };
}
