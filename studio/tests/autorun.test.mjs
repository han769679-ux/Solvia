import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptionLines, autorunErrors, priceSummary } from '../js/autorun/plan.js';

test('parses option lines with commas, 원 and tabs', () => {
  assert.deepEqual(parseOptionLines('12과 27,000 42,900원\n\n사과 15과\t24000\t38900\n20과'), [
    { option: '12과', cost: '27000', price: '42900' },
    { option: '사과 15과', cost: '24000', price: '38900' },
    { option: '20과', cost: '', price: '' },
  ]);
});

test('reports missing name, options, photos and price below cost', () => {
  assert.deepEqual(autorunErrors({ name: ' ', options: [], photos: [] }), ['상품명을 넣어 주세요.', '옵션을 한 줄 이상 넣어 주세요.', '사진을 1장 이상 골라 주세요.']);
  assert.deepEqual(autorunErrors({ name: '사과', options: [{ option: '9과', cost: '30000', price: '29000' }], photos: [1] }), ['"9과" 판매가가 원가보다 낮거나 같습니다.']);
  assert.deepEqual(autorunErrors({ name: '사과', options: [{ option: '9과', cost: '', price: '' }], photos: Array(10).fill(1) }), ['사진은 9장까지입니다.']);
});

test('summarises prices for the precise product form', () => {
  assert.equal(priceSummary([{ option: '12과', price: '42900' }, { option: '20과', price: '' }]), '12과 42,900원');
});

test('detectOrigin reads the region written in the product name only', async () => {
  const { detectOrigin } = await import('../js/autorun/plan.js');
  assert.equal(detectOrigin('청송 꿀사과 3kg'), '경북 청송');
  assert.equal(detectOrigin('강원 고랭지 사과 선물세트'), '강원');
  assert.equal(detectOrigin('나주 배, 제주 감귤'), '전남 나주');
  assert.equal(detectOrigin('달콤한 사과'), '');
  assert.equal(detectOrigin('장수 진주 상주'), '');
});
