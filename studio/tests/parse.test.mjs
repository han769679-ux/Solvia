import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMockupResponse, listShots, buildShotCss, sliceHeights, estimateCost } from '../js/parse.js';

const reply = [
  '## 시안', '```html', '<!doctype html><html><body>',
  '<div class="shot" data-shot="P01">📷 P01 · 수확 <b>바구니</b></div>',
  '<div class="shot" data-shot="G01">🎬 G01 · 쏟아지는 딸기</div>',
  '<div class="shot" data-shot="P01">중복</div>',
  '</body></html>', '```', '## 카피 원문', '1. 헤드', '## 컷리스트', '| P01 | 바구니 |',
].join('\n');

test('parseMockupResponse splits html, copy and cut list', () => {
  const out = parseMockupResponse(reply);
  assert.ok(out.html.startsWith('<!doctype html>'));
  assert.ok(out.html.endsWith('</html>'));
  assert.equal(out.copy, '1. 헤드');
  assert.equal(out.cuts, '| P01 | 바구니 |');
});

test('parseMockupResponse falls back to bare html and empty sections', () => {
  const out = parseMockupResponse('설명\n<html><body>x</body></html>\n끝');
  assert.equal(out.html, '<html><body>x</body></html>');
  assert.equal(out.copy, '');
  assert.equal(parseMockupResponse('').html, '');
});

test('listShots returns unique shots in order with kind and plain label', () => {
  assert.deepEqual(listShots(parseMockupResponse(reply).html), [
    { id: 'P01', kind: 'photo', label: '📷 P01 · 수확 바구니' },
    { id: 'G01', kind: 'gif', label: '🎬 G01 · 쏟아지는 딸기' },
  ]);
});

test('buildShotCss keeps only valid ids and image data urls', () => {
  const css = buildShotCss({
    P01: 'data:image/jpeg;base64,AAAA',
    'P02"]{}body{': 'data:image/jpeg;base64,AAAA',
    P03: 'javascript:alert(1)',
  });
  assert.match(css, /\[data-shot="P01"\]/);
  assert.equal(css.split('\n').length, 1);
});

test('sliceHeights splits into max-height pieces', () => {
  assert.deepEqual(sliceHeights(4500, 2000), [
    { y: 0, height: 2000 }, { y: 2000, height: 2000 }, { y: 4000, height: 500 },
  ]);
  assert.deepEqual(sliceHeights(0), []);
  assert.throws(() => sliceHeights(100, 0), /1 이상/);
});

test('estimateCost uses model price table', () => {
  const usd = estimateCost('claude-opus-5-5', { input_tokens: 1_000_000, output_tokens: 100_000 });
  assert.equal(usd, 4 + 2);
  assert.equal(estimateCost('unknown', { input_tokens: 5 }), 0);
});
