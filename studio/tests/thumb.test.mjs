import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addBadge, customBadgeError, clampCenter, coverRect, PRESET_BADGES } from '../js/thumb/badges.js';

test('addBadge keeps at most 2 badges and no duplicates', () => {
  let list = addBadge([], PRESET_BADGES[0]);
  list = addBadge(list, PRESET_BADGES[0]);
  assert.equal(list.length, 1);
  list = addBadge(list, PRESET_BADGES[2]);
  list = addBadge(list, PRESET_BADGES[3]);
  assert.deepEqual(list.map((b) => b.text), ['오늘의 특가', '산지직송']);
  assert.notEqual(list[0].x, list[1].x);
});

test('customBadgeError checks empty, length and risky words', () => {
  assert.match(customBadgeError(' '), /넣어/);
  assert.match(customBadgeError('일곱글자짜리다'), /6자/);
  assert.match(customBadgeError('최저가'), /최저가/);
  assert.equal(customBadgeError('제철 사과'), '');
});

test('clampCenter keeps the badge inside the 1000px square', () => {
  assert.deepEqual(clampCenter(-50, 2000, 200, 100), { x: 100, y: 950 });
  assert.deepEqual(clampCenter(500, 500, 200, 100), { x: 500, y: 500 });
});

test('coverRect fills the square from the short side', () => {
  assert.deepEqual(coverRect(2000, 1000), { x: -500, y: 0, w: 2000, h: 1000 });
  const zoomed = coverRect(1000, 1000, 2, -1, 0);
  assert.equal(zoomed.w, 2000);
  assert.equal(zoomed.x, 0); // 왼쪽 끝으로 붙임
});

test('coverRect fit shows the whole photo inside the square', async () => {
  const { coverRect: rect } = await import('../js/thumb/badges.js');
  const r = rect(2000, 500, 1, 0, 0, true);
  assert.deepEqual([r.w, r.h, r.x, r.y], [1000, 250, 0, 375]);
});
