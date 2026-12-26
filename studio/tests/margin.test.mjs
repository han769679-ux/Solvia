import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveRate, calcRow, calcReview, targetSourcing, rowsForFruit } from '../js/margin/calc.js';

test('effectiveRate adds 10% VAT on the fee (10.6% → 11.66%)', () => {
  assert.equal(Math.round(effectiveRate(10.6) * 10000), 1166);
  assert.equal(effectiveRate(''), 0);
});

test('calcRow uses coupon price when given, else sale price', () => {
  const r = calcRow({ cost: '20,000', price: '39,000', finalPrice: '35,000', qty: 3 }, 10.6);
  assert.equal(r.sale, 35000);
  assert.equal(r.fee, 4081); // 35000 × 0.1166
  assert.equal(r.net, 35000 - 20000 - 4081);
  assert.equal(r.discount, 4000);
  assert.equal(r.total, r.net * 3);

  const plain = calcRow({ cost: 10000, price: 20000, finalPrice: '' }, 0);
  assert.equal(plain.sale, 20000);
  assert.equal(plain.net, 10000);
  assert.equal(plain.qty, 1);
  assert.equal(plain.marginRate, 0.5);
});

test('calcRow with no price has no margin rate', () => {
  assert.equal(calcRow({}, 5).marginRate, null);
});

test('calcReview counts review fee, fruit cost and channel fee per unit', () => {
  const r = calcReview({ reviewFee: 6000, count: 30, price: 10000, cost: 5000 }, 10.6);
  assert.equal(r.reviewTotal, 180000);
  assert.equal(r.costTotal, 150000);
  assert.equal(r.feeTotal, 1166 * 30);
  assert.equal(r.total, 180000 + 150000 + 34980);
});

test('targetSourcing averages filled prices and takes 70%', () => {
  assert.deepEqual(targetSourcing(['30,000', '', '40000', 'x']), { count: 2, average: 35000, target: 24500 });
  assert.deepEqual(targetSourcing(['', '']), { count: 0, average: 0, target: 0 });
});

test('rowsForFruit makes 1·2·3·5kg rows and ignores blank names', () => {
  assert.deepEqual(rowsForFruit(' 사과 ').map((r) => r.name), ['사과 1kg', '사과 2kg', '사과 3kg', '사과 5kg']);
  assert.deepEqual(rowsForFruit('  '), []);
});

test('calcRow taxable: VAT on sale minus VAT on cost and fee (일반과세자)', async () => {
  const { rowsForProduct } = await import('../js/margin/calc.js');
  // 판매가 11,000·매입가 5,500(부가세 포함), 수수료 5% → 공급가 기준 10,000 − 5,000 − 550
  const r = calcRow({ cost: 5500, price: 11000 }, 5, { taxable: true });
  assert.equal(r.fee, 605);
  assert.equal(r.vat, 1000 - 500 - 55);
  assert.equal(r.net, 10000 - 5000 - 550);
  assert.equal(calcRow({ cost: 5500, price: 11000 }, 5).vat, 0);
  assert.deepEqual(rowsForProduct(' FPV 안테나 ').map((x) => x.name), ['FPV 안테나']);
  assert.deepEqual(rowsForProduct(''), []);
});

test('calcSettlement subtracts every cost from sales, minus signs ignored', async () => {
  const { calcSettlement } = await import('../js/margin/calc.js');
  const r = calcSettlement({ sales: '1,000,000', fee: 100000, refund: '-20,000', cost: 500000, loss: 10000, review: 50000, ads: 30000, etc: '' });
  assert.equal(r.net, 290000);
  assert.equal(r.beforeReview, 340000);
  assert.equal(r.rate, 0.29);
  assert.equal(calcSettlement({}).rate, null);
});

test('parseSettlement sums sales minus discount, fees, and returns from a pasted settlement table', async () => {
  const { parseSettlement } = await import('../js/margin/settle-paste.js');
  const text = [
    '정산 내역 2026-11',
    '주문번호\t매출구분\t판매액\t셀러할인쿠폰\t판매수수료\t판매수수료 VAT',
    '1\t판매\t30,000\t2,000\t-3,180\t-318',
    '2\t판매\t20,000\t0\t-2,120\t-212',
    '3\t반품\t-20,000\t0\t2,120\t212',
    '합계\t\t30,000\t2,000\t-3,180\t-318',
  ].join('\n');
  const r = parseSettlement(text);
  assert.equal(r.ok, true);
  assert.equal(r.sales, 48000);
  assert.equal(r.refund, 20000);
  assert.equal(r.fee, 3498);
  assert.equal(r.count, 2);
  assert.equal(r.returns, 1);
  assert.deepEqual(r.found, ['판매액', '셀러할인쿠폰', '판매수수료', '판매수수료 VAT', '매출구분']);
  assert.equal(parseSettlement('아무 글').ok, false);
});

test('parseSettlement reads a Toss-style table: product amount first, platform discount kept', async () => {
  const { parseSettlement } = await import('../js/margin/settle-paste.js');
  const text = [
    '주문번호\t주문상태\t상품금액\t결제금액\t판매자 할인\t토스 부담 할인\t판매수수료\t정산예정금액',
    'A1\t구매확정\t30,000\t27,000\t1,000\t2,000\t2,700\t24,300',
    'A2\t반품완료\t10,000\t10,000\t0\t0\t-1,000\t-9,000',
  ].join('\n');
  const r = parseSettlement(text);
  assert.deepEqual(r.found, ['상품금액', '판매자 할인', '판매수수료', '주문상태']);
  assert.equal(r.sales, 29000);
  assert.equal(r.refund, 10000);
  assert.equal(r.fee, 1700);
});

test('calcRow subtracts shipping per unit, blank or missing means 0', () => {
  const r = calcRow({ cost: 10000, price: 20000, shipping: '3,000', qty: 2 }, 10);
  assert.equal(r.shipping, 3000);
  assert.equal(r.net, 20000 - 10000 - 3000 - 2200);
  assert.equal(r.total, r.net * 2);
  assert.equal(calcRow({ cost: 10000, price: 20000 }, 0).net, 10000);
  // 과세 상품: 택배비의 부가세는 공제하지 않는다(남는 돈을 적게 보는 쪽)
  const taxed = calcRow({ cost: 5500, price: 11000, shipping: 3000 }, 5, { taxable: true });
  assert.equal(taxed.vat, 445);
  assert.equal(taxed.net, 11000 - 5500 - 3000 - 605 - 445);
});

test('mergeFees fills Toss 8% and Coupang 10.6% when nothing was typed', async () => {
  const { mergeFees } = await import('../js/margin/calc.js');
  assert.deepEqual(mergeFees(), { smartstore: '', toss: '8', coupang: '10.6' });
  assert.deepEqual(mergeFees({ smartstore: '5.5', toss: '', coupang: '11' }), { smartstore: '5.5', toss: '8', coupang: '11' });
  assert.equal(mergeFees({ toss: '10.4' }).toss, '10.4');
});
