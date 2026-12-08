import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeSummary } from '../js/home.js';

const order = (no, productName, extra = {}) => ({
  productOrderNo: no, productNo: '', productName, option: '', productType: '', status: '결제완료', claimStatus: '', ...extra,
});
const suppliers = [{ id: 'farm', name: '농가', cutoff: '', courier: '우체국택배' }];
const rules = [
  { keyword: '딸기', supplierId: 'farm', shipping: 'direct' },
  { keyword: '소분', supplierId: 'farm', shipping: 'self' },
];

test('homeSummary is all zero with no saved orders', () => {
  assert.deepEqual(homeSummary({ sent: [], log: [] }), { orders: 0, toDispatch: 0, toTrack: 0, recent: [] });
});

test('homeSummary counts unsent supplier orders, unmatched orders and missing tracking', () => {
  const state = {
    suppliers, rules,
    sent: [{ no: '1', at: 0 }],
    batch: {
      orders: [order('1', '딸기 1kg'), order('2', '딸기 2kg'), order('3', '소분 딸기', { productName: '소분 상품' }), order('4', '모르는 상품'), order('5', '딸기', { status: '취소완료' })],
      tracking: { 1: '612345678901' },
    },
    log: [1, 2, 3, 4, 5].map((at) => ({ at, text: `기록 ${at}`, level: 'info' })),
  };
  const s = homeSummary(state);
  assert.equal(s.orders, 5);
  assert.equal(s.toDispatch, 2); // 2번(안 보냄) + 4번(연결 안 됨); 1번은 보냄, 3번은 직접 발송, 5번은 취소
  assert.equal(s.toTrack, 2); // 2번, 3번(직접 발송도 송장 필요); 1번은 송장 있음
  assert.deepEqual(s.recent.map((r) => r.at), [5, 4, 3, 2]);
});
