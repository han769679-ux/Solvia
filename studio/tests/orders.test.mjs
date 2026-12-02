import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  parseTable, detectColumns, toOrders, isCancelled, isAddon, matchRule, isPastCutoff,
  planDispatch, buildSupplierMessage, buildSupplierRows, parseTrackingReply, buildShipmentRows,
} from '../js/orders/core.js';
import { buildXlsx, crc32 } from '../js/xlsx.js';

const HEADER = ['상품주문번호', '주문번호', '주문상태', '클레임상태', '상품번호', '상품명', '상품종류', '옵션정보', '수량', '수취인명', '수취인연락처1', '통합배송지', '우편번호', '배송메세지'];
const row = (no, extra = {}) => {
  const base = {
    상품주문번호: no, 주문번호: `O${no}`, 주문상태: '결제완료', 클레임상태: '', 상품번호: '111', 상품명: '논산 설향 딸기',
    상품종류: '조합형옵션상품', 옵션정보: '500g x 2팩', 수량: '1', 수취인명: `고객${no}`, 수취인연락처1: '010-0000-0000',
    통합배송지: '서울시 어딘가 1', 우편번호: '01234', 배송메세지: '',
  };
  const merged = { ...base, ...extra };
  return HEADER.map((h) => merged[h]);
};
const tsv = (rows) => rows.map((r) => r.join('\t')).join('\n');

const suppliers = [
  { id: 'farm', name: '논산 딸기농가', cutoff: '14:00', courier: '우체국택배' },
  { id: 'asetta', name: '아쎄따', cutoff: '', courier: 'CJ대한통운' },
];
const rules = [
  { productNo: '111', supplierId: 'farm', shipping: 'direct' },
  { keyword: '드론', supplierId: 'asetta', shipping: 'direct' },
  { keyword: '소분', supplierId: 'farm', shipping: 'self' },
];

test('parseTable reads excel paste (tab) and csv with quotes and newlines', () => {
  assert.deepEqual(parseTable('a\tb\n1\t2\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseTable('﻿a,b\r\n"x, y","line1\nline2"\r\n'), [['a', 'b'], ['x, y', 'line1\nline2']]);
  assert.deepEqual(parseTable('"say ""hi""",2'), [['say "hi"', '2']]);
  assert.deepEqual(parseTable('  \n'), []);
});

test('detectColumns finds the header below notice lines and reports missing columns', () => {
  const rows = [['※ 개인정보 취급 주의'], HEADER, row('1')];
  const found = detectColumns(rows);
  assert.equal(found.headerIndex, 1);
  assert.equal(found.columns.receiver, 9);
  assert.deepEqual(detectColumns([['상품명', '수량']]).missing, ['productOrderNo', 'receiver', 'address']);
});

test('toOrders maps rows and refuses tables without required columns', () => {
  const { orders } = toOrders(parseTable(tsv([HEADER, row('1', { 수량: '2개' })])));
  assert.equal(orders[0].quantity, 2);
  assert.equal(orders[0].address, '서울시 어딘가 1');
  assert.deepEqual(toOrders([['아무', '표']]).orders, []);
  assert.ok(toOrders([['아무', '표']]).missing.length > 0);
});

test('cancel, addon, rule matching and cutoff helpers', () => {
  assert.equal(isCancelled({ status: '취소요청', claimStatus: '' }), true);
  assert.equal(isCancelled({ status: '결제완료', claimStatus: '반품요청' }), true);
  assert.equal(isCancelled({ status: '결제완료', claimStatus: '' }), false);
  assert.equal(isAddon({ productType: '추가구성상품', option: '' }), true);
  assert.equal(isAddon({ productType: '', option: '추가상품: 아이스팩' }), true);
  assert.equal(matchRule({ productNo: '111', productName: 'x', option: '' }, rules).supplierId, 'farm');
  assert.equal(matchRule({ productNo: '9', productName: '촬영용 드론', option: '' }, rules).supplierId, 'asetta');
  assert.equal(matchRule({ productNo: '9', productName: '사과', option: '' }, rules), null);
  const at = (h, m) => new Date(2027, 2, 2, h, m);
  assert.equal(isPastCutoff('14:00', at(14, 1)), true);
  assert.equal(isPastCutoff('14:00', at(13, 59)), false);
  assert.equal(isPastCutoff('', at(23, 0)), false);
});

test('planDispatch groups by supplier and stops unmatched, cancelled and self-ship orders', () => {
  const { orders } = toOrders(parseTable(tsv([
    HEADER,
    row('1'),
    row('2', { 상품번호: '9', 상품명: '촬영용 드론', 옵션정보: '' }),
    row('3', { 상품번호: '9', 상품명: '사과' }),
    row('4', { 주문상태: '취소완료' }),
    row('5', { 클레임상태: '반품요청' }),
    row('6', { 상품번호: '9', 상품명: '딸기 소분 1kg' }),
    row('7', { 상품종류: '추가구성상품', 옵션정보: '아이스팩' }),
  ])));
  const plan = planDispatch(orders, { rules, suppliers, sentOrderNos: ['5'], now: new Date(2027, 2, 2, 15, 0) });
  assert.deepEqual(plan.groups.map((g) => [g.supplier.id, g.orders.map((o) => o.productOrderNo), g.pastCutoff]), [
    ['farm', ['1', '7'], true],
    ['asetta', ['2'], false],
  ]);
  assert.deepEqual(plan.unmatched.map((o) => o.productOrderNo), ['3']);
  assert.deepEqual(plan.cancelled.map((o) => o.productOrderNo), ['4']);
  assert.deepEqual(plan.cancelledAfterSend.map((o) => o.productOrderNo), ['5']);
  assert.deepEqual(plan.self.map((o) => o.productOrderNo), ['6']);
  assert.deepEqual(plan.addons.map((o) => o.productOrderNo), ['7']);
});

test('supplier message and rows carry everything the supplier needs', () => {
  const { orders } = toOrders(parseTable(tsv([HEADER, row('1', { 배송메세지: '문 앞' })])));
  const group = { supplier: suppliers[0], pastCutoff: true, orders };
  const text = buildSupplierMessage(group, { now: new Date(2027, 2, 2, 15, 0) });
  assert.match(text, /^\[쏠비아 발주\] 3\/2\(화\) 1건/);
  assert.match(text, /마감\(14:00\) 이후/);
  assert.match(text, /받는 분: 고객1 010-0000-0000/);
  assert.match(text, /배송메모: 문 앞/);
  assert.match(text, /주문번호: 1/);
  const rows = buildSupplierRows(group);
  assert.equal(rows[0].at(-1), '송장번호');
  assert.equal(rows[1][9], '우체국택배');
});

test('parseTrackingReply reads lines, names and returned excel; flags problems', () => {
  const { orders } = toOrders(parseTable(tsv([HEADER, row('101'), row('102'), row('103', { 수취인명: '고객101' })])));
  const reply = parseTrackingReply('101 6123-4567-8901\n고객102: 612345678902\n고객101 612345678903\n104 612345678904\n102 없음', orders);
  assert.deepEqual(reply.matched, { 101: '612345678901', 102: '612345678902' });
  assert.equal(reply.problems.length, 3);
  assert.match(reply.problems.join('|'), /같은 이름/);
  assert.match(reply.problems.join('|'), /104: 해당 주문을 찾지 못했습니다/);
  const fromSheet = parseTrackingReply('상품주문번호\t송장번호\n103\t612345678909\n', orders);
  assert.deepEqual(fromSheet.matched, { 103: '612345678909' });
  const twice = parseTrackingReply('101 612345678901\n101 612345678999', orders);
  assert.match(twice.problems[0], /두 개/);
});

test('buildShipmentRows never calls a partial result complete', () => {
  const orders = [{ productOrderNo: '1' }, { productOrderNo: '2' }];
  const partial = buildShipmentRows(orders, { 1: '612345678901' }, () => '우체국택배');
  assert.equal(partial.ready, 1);
  assert.equal(partial.complete, false);
  assert.match(partial.summary, /1건 빠짐 — 완료 아님/);
  assert.deepEqual(partial.rows[1], ['1', '택배,등기,소포', '우체국택배', '612345678901']);
  const full = buildShipmentRows(orders, { 1: '612345678901', 2: '612345678902' }, () => 'CJ대한통운');
  assert.equal(full.complete, true);
  assert.equal(buildShipmentRows([], {}, () => 'x').complete, false);
});

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')).toString(16), 'cbf43926');
});

test('buildXlsx output opens in openpyxl with Korean text intact', () => {
  const dir = mkdtempSync(join(tmpdir(), 'xlsx-'));
  const file = join(dir, 'out.xlsx');
  writeFileSync(file, buildXlsx([['상품주문번호', '송장번호'], ['2027030212345', '6123 & <4>'], ['', '"q"']], '발송처리'));
  const out = execFileSync('python3', ['-I', '-c', `import openpyxl,sys,json
wb=openpyxl.load_workbook(sys.argv[1]); ws=wb.active
print(json.dumps([ws.title,[[c.value for c in r] for r in ws.iter_rows()]],ensure_ascii=False))`, file]).toString();
  assert.deepEqual(JSON.parse(out), ['발송처리', [['상품주문번호', '송장번호'], ['2027030212345', '6123 & <4>'], ['', '"q"']]]);
});
