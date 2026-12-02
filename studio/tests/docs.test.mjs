import { test } from 'node:test';
import assert from 'node:assert/strict';
import { koreanNumber, koreanAmountLine, formatWon, calcItems, calcBalance, isBizNo } from '../js/docs/money.js';

test('koreanNumber writes amounts the way invoices do', () => {
  assert.equal(koreanNumber(11000000), '일천일백만');
  assert.equal(koreanNumber(10500), '일만오백');
  assert.equal(koreanNumber(1000), '일천');
  assert.equal(koreanNumber(123456789), '일억이천삼백사십오만육천칠백팔십구');
  assert.equal(koreanNumber(100000000), '일억');
  assert.equal(koreanNumber(0), '영');
  assert.equal(koreanNumber(-5000), '마이너스 오천');
});

test('koreanAmountLine matches the sample quote', () => {
  assert.equal(koreanAmountLine(11000000), '일금 일천일백만 원정 (₩11,000,000)');
  assert.equal(formatWon('1234.6'), '1,235');
});

test('calcItems totals supply, 10% tax (floored) and skips empty rows', () => {
  const r = calcItems([
    { name: '통신기', qty: 2, price: '5,000,000' },
    { name: '케이블', qty: '3', price: 3333 },
    { name: '', qty: 9, price: 9 },
  ]);
  assert.deepEqual(r.lines.map((l) => [l.supply, l.tax]), [[10000000, 1000000], [9999, 999]]);
  assert.equal(r.qty, 5);
  assert.equal(r.supply, 10009999);
  assert.equal(r.tax, 1000999);
  assert.equal(r.total, 11010998);
});

test('calcItems handles tax-free goods', () => {
  const r = calcItems([{ name: '딸기', qty: 10, price: 20000 }], { taxFree: true });
  assert.equal(r.tax, 0);
  assert.equal(r.total, 200000);
});

test('calcBalance and isBizNo', () => {
  assert.deepEqual(calcBalance(11000000, '11,000,000'), { paid: 11000000, unpaid: 0, settled: true });
  assert.deepEqual(calcBalance(100, '30'), { paid: 30, unpaid: 70, settled: false });
  assert.deepEqual(calcBalance(100, ''), { paid: 0, unpaid: 100, settled: false });
  assert.equal(isBizNo('123-45-67890'), true);
  assert.equal(isBizNo('1234567890'), true);
  assert.equal(isBizNo('12-34'), false);
  assert.equal(isBizNo(''), true);
});
