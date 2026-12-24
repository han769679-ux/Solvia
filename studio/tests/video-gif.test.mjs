import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const core = (text) => text.match(/\/\/ \[영상→GIF 시작\][\s\S]*\/\/ \[영상→GIF 끝\]/)?.[0];

test('777과 사무실의 영상→GIF 코드는 똑같다', () => {
  const office = core(read('../js/video-gif.js'));
  assert.ok(office);
  assert.equal(core(read('../../solvia777/index.html')), office);
});
