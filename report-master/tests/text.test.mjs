// 실행: npm test (report-master/tools)
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../tools/node_modules/esbuild/lib/main.js';

const { outputFiles } = await build({ stdin: { contents: "export * from './text.js';export * from './types.js'", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, format: 'esm', write: false });
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('답에서 원고만 남기고 날짜·쌍점·줄표를 고친다', () => {
  assert.equal(m.tidy('네, 작성했습니다.\n\n# 제목\n\n- 일시 : 2026.03.02 ~ 2026-12-31\n- **가** — 나'), '# 제목\n\n- 일시: 2026. 3. 2.~2026. 12. 31.\n- 가, 나');
});
test('날짜 뒤 글자가 붙어도 자리를 잃지 않는다', () => assert.equal(m.tidy('# 가\n2026. 12. 10.(목) 14:00'), '# 가\n2026. 12. 10.(목) 14:00'));
test('고치기 칸을 거쳐도 모든 서식의 원고가 그대로다', () => {
  for (const t of m.TYPES) assert.equal(m.fromEdit(m.toEdit(t.blank({}))), t.blank({}), t.id);
});
test('빈 줄이 빠진 글도 구조를 살린다', () => assert.equal(m.fromEdit('□ 배경\n○ 첫째\n  - 세부\n□ 결과'), '### 배경\n\n- 첫째\n  - 세부\n\n### 결과'));
test('자료에 없는 숫자만 찾는다', () => {
  assert.deepEqual(m.strayNumbers('면적 1,200ha, 98%, 14:00, 계획서 1부.', '1200ha를 오후 2시에'), ['98']);
  assert.deepEqual(m.strayNumbers('2026. 3. 2.', '2026-03-02'), []);
});
test('한글 고수 규칙이 돈다', () => {
  assert.ok(m.gosuCheck('- 상생의 여정!', 'result').some(i => i.must));
  assert.equal(m.gosuCheck('- 방제 면적 확대', 'result').length, 0);
});
test('사진대지 설명 속 세로줄이 표를 깨지 않는다', () => assert.ok(m.photoSheet([{ caption: 'a|b' }], true).includes('사진 1. a b |')));
test('사진을 칸 너비에 맞춘다', () => {
  const pic = '<hp:pic><hp:orgSz width="48000" height="36000"/><hp:sz width="48000" height="36000"/></hp:pic>';
  const out = m.fitPhotos(`<hp:tbl>${pic}<hp:cellSz width="30000" height="1"/><hp:cellSz width="18000" height="1"/></hp:tbl>`);
  assert.match(out, /orgSz width="23400" height="17550"/);
  assert.equal(out.match(/cellSz width="24000"/g).length, 2);
});
