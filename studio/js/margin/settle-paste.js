// 쿠팡·토스쇼핑 정산 엑셀(매출 내역)을 복사해 붙여 넣으면 기간 합계(판매금액·수수료·반품 환불)를 낸다.
// shortcut: 제목 칸 이름은 낱말로 찾는다(판매액·할인·수수료·구분). 실제 쿠팡 정산 엑셀 샘플을 받으면 이름을 맞춰 고친다.

import { parseTable } from '../orders/core.js';
import { toNumber } from './calc.js';

// 판매금액 칸은 앞쪽 이름부터 찾는다(토스는 상품금액·결제금액이 같이 있을 수 있음).
const SALES = [/판매(액|금액|가)|매출(액|금액)/, /(상품|주문)\s?금액/, /결제(액|금액)/];
const DISCOUNT = /할인|쿠폰/;
// 판매처가 부담한 할인은 내 판매금액에서 빼지 않는다.
const PLATFORM_PAID = /수수료|토스|쿠팡|플랫폼|본사/;
const FEE = /수수료/;
const TYPE = /구분|유형|상태/;
const RETURN = /반품|취소|환불/;
const TOTAL_ROW = /^\s*(합계|총계|소계)/;

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const cells = rows[i].map((c) => c.trim());
    const ok = (c) => !FEE.test(c) && !DISCOUNT.test(c) && !/배송|정산/.test(c);
    const sales = SALES.map((re) => cells.findIndex((c) => re.test(c) && ok(c))).find((j) => j >= 0) ?? -1;
    if (sales === -1) continue;
    const pick = (re, not = /$^/) => cells.map((c, j) => (re.test(c) && !not.test(c) ? j : -1)).filter((j) => j >= 0);
    return {
      index: i, cells, sales,
      discount: pick(DISCOUNT, PLATFORM_PAID),
      fee: pick(FEE),
      type: cells.findIndex((c) => TYPE.test(c) && !/배송/.test(c)),
    };
  }
  return null;
}

/**
 * @param {string} text 엑셀에서 복사한 표 또는 CSV
 * @returns {{ ok: boolean, message?: string, sales?: number, fee?: number, refund?: number, count?: number, returns?: number, found?: string[] }}
 */
export function parseSettlement(text) {
  // parseTable은 첫 줄로 구분자를 정하므로, 위쪽 안내 문구 줄(탭 없음)은 떼고 넘긴다.
  const src = String(text ?? '');
  const tab = src.indexOf('\t');
  const rows = parseTable(tab === -1 ? src : src.slice(src.lastIndexOf('\n', tab) + 1));
  const h = findHeader(rows);
  if (!h) return { ok: false, message: '판매액(판매금액·매출금액) 제목 칸을 찾지 못했습니다. 제목 줄까지 같이 복사해 주세요.' };
  let sales = 0; let refund = 0; let feeNormal = 0; let feeReturn = 0; let count = 0; let returns = 0;
  for (const row of rows.slice(h.index + 1)) {
    if (TOTAL_ROW.test(row[0] ?? '')) continue;
    const s = toNumber(row[h.sales]);
    const d = h.discount.reduce((a, j) => a + Math.abs(toNumber(row[j])), 0);
    const f = h.fee.reduce((a, j) => a + toNumber(row[j]), 0);
    if (!s && !f) continue;
    const isReturn = (h.type >= 0 && RETURN.test(row[h.type] ?? '')) || s < 0;
    if (isReturn) { refund += Math.max(0, Math.abs(s) - d); feeReturn += f; returns += 1; }
    else { sales += s - d; feeNormal += f; count += 1; }
  }
  // 쿠팡은 수수료를 +/− 어느 쪽으로도 적을 수 있어, 반품 줄에서 돌려받은 수수료만큼 뺀다.
  const fee = Math.max(0, Math.abs(feeNormal) - Math.abs(feeReturn));
  const found = [h.cells[h.sales], ...h.discount.map((j) => h.cells[j]), ...h.fee.map((j) => h.cells[j]), h.type >= 0 ? h.cells[h.type] : null].filter(Boolean);
  return { ok: true, sales: Math.round(sales), fee: Math.round(fee), refund: Math.round(refund), count, returns, found };
}
