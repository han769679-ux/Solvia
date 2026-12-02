import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_PROJECT, update, loadProject, saveProject, loadApiKey, saveApiKey, parseProjectFile } from '../js/store.js';
import { buildFrameDoc } from '../js/frame.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
const brokenStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('blocked'); } };

test('update returns a new object without mutating', () => {
  const a = { ...EMPTY_PROJECT };
  const b = update(a, { evidence: 'x' });
  assert.equal(a.evidence, '');
  assert.equal(b.evidence, 'x');
});

test('project round-trips through storage', () => {
  const s = memoryStorage();
  assert.equal(saveProject(update(EMPTY_PROJECT, { conti: 'c' }), s), 'saved');
  assert.equal(loadProject(s).conti, 'c');
});

test('load falls back to empty project on bad data or blocked storage', () => {
  const s = memoryStorage();
  s.setItem('studio.project.v1', '[1,2]');
  assert.deepEqual(loadProject(s), { ...EMPTY_PROJECT });
  s.setItem('studio.project.v1', '{bad');
  assert.deepEqual(loadProject(s), { ...EMPTY_PROJECT });
  assert.deepEqual(loadProject(brokenStorage), { ...EMPTY_PROJECT });
  assert.equal(saveProject(EMPTY_PROJECT, brokenStorage), 'failed');
});

test('api key save, load and clear', () => {
  const s = memoryStorage();
  saveApiKey('sk-test', s);
  assert.equal(loadApiKey(s), 'sk-test');
  saveApiKey('', s);
  assert.equal(loadApiKey(s), '');
  assert.equal(loadApiKey(brokenStorage), '');
  assert.equal(saveApiKey('x', brokenStorage), false);
});

test('parseProjectFile validates input', () => {
  assert.equal(parseProjectFile('{"conti":"c","messages":[]}').conti, 'c');
  assert.throws(() => parseProjectFile('nope'), /읽을 수 없습니다/);
  assert.throws(() => parseProjectFile('[]'), /프로젝트 파일이 아닙니다/);
  assert.throws(() => parseProjectFile('{"messages":"x"}'), /프로젝트 파일이 아닙니다/);
});

test('buildFrameDoc injects capture and shot styles before head close', () => {
  const doc = buildFrameDoc('<html><head></head><body>a</body></html>', { shotCss: 'x{}' });
  assert.match(doc, /html\.capture[^<]*<\/style><style>x\{\}<\/style><\/head><body>a<\/body><\/html>$/);
  assert.doesNotMatch(doc, /<script/);
});

test('buildFrameDoc handles fragments and escapes closing tags in css', () => {
  const doc = buildFrameDoc('<p>hi</p>', { shotCss: 'a{}</style><script>' });
  assert.ok(doc.startsWith('<style>'));
  assert.doesNotMatch(doc, /a\{\}<\/style><script>/);
  assert.ok(doc.endsWith('<p>hi</p>'));
  assert.equal(buildFrameDoc(undefined), buildFrameDoc(''));
});

test('saveProject drops photos when storage is full', () => {
  const s = memoryStorage();
  const limited = { ...s, setItem: (k, v) => { if (v.length > 200) throw new Error('quota'); s.setItem(k, v); } };
  const big = update(EMPTY_PROJECT, { conti: 'c', shotPhotos: { P01: 'x'.repeat(500) } });
  assert.equal(saveProject(big, limited), 'partial');
  assert.deepEqual(loadProject(s).shotPhotos, {});
  assert.equal(loadProject(s).conti, 'c');
});
