// 실행: npm test (report-master/tools)
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../tools/node_modules/esbuild/lib/main.js';

const { outputFiles } = await build({ stdin: { contents: "export * from './text.js';export * from './types.js';export * from './slides.js';export { readChanges } from './clone.js'", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, format: 'esm', write: false });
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
test('슬라이드: 표 첫 칸과 줄 표시로 모양을 고른다', () => {
  const d = m.parseSlides('# 가\n\n> 기간\n\n## 나\n\n> 결론\n\n| 숫자 | 항목 | 설명 |\n| --- | --- | --- |\n| 60일 | 운영 | 휴장 제외 |\n\n- 강풍: 중단 → 재개\n\n### 카드\n\n- 하나\n\n※ 강조');
  assert.deepEqual(d.slides[0].blocks.map(b => b.kind), ['kpi', 'bands', 'cards', 'note']);
  assert.equal(d.slides[0].lead, '결론');
  assert.deepEqual(d.slides[0].blocks[1].items[0], { title: '강풍', text: '중단 → 재개' });
});
test('슬라이드: 글이 많아도 종이 밖으로 나가지 않고 빠지는 줄이 없다', () => {
  const rows = Array.from({ length: 30 }, (_, i) => `| 항목${i} | ${'긴 설명 '.repeat(20)} |`).join('\n');
  const pages = m.layout(`# 가\n\n## 나\n\n| 구분 | 내용 |\n| --- | --- |\n${rows}`, {});
  const tables = pages.flatMap(p => p.shapes.filter(s => s.t === 'table'));
  assert.equal(tables.reduce((n, s) => n + s.items.length, 0), 30);
  for (const s of pages.flatMap(p => p.shapes)) assert.ok(s.y + s.h <= 7.51 && s.x + s.w <= 13.34, JSON.stringify(s).slice(0, 120));
});
test('견본 답: 있는 칸의 바뀐 글만 받는다', () => {
  const texts = new Map([[1, '가'], [2, '나']]);
  assert.deepEqual([...m.readChanges('설명\n1=다\n[2]=나\n9=라\n', texts)], [[1, '다']]);
});
test('작업일지: 농장마다 한 쪽, 날짜가 여러 날이면 요약을 붙인다', () => {
  const md = '# 가\n\n> 날\n\n| 날짜 | 농장명 |\n| --- | --- |\n| 3. 5. | 갑 |\n| 3. 6. | 을 |';
  const out = m.worklogPages(md, [{ url: 'data:x' }]);
  assert.equal(out.match(/^야생동물/gm).length, 2);
  const p = t => `<hp:p paraPrIDRef="1" pageBreak="0"><hp:run charPrIDRef="2"><hp:t>${t}</hp:t></hp:run></hp:p>`;
  assert.equal(m.breakPages(p(m.WORKLOG) + p(m.WORKLOG) + p(m.WORKLOG)).match(/pageBreak="1"/g).length, 2);
  assert.match(out, /\| 3\. 6\. \| 1 \| 을 \|/);
  assert.match(out, /!\[사진\]\(data:x\) \| \(사진\)/);
});
test('준공 서류: 용역명이 있을 때만 두 쪽이 앞에 붙고, 빈 값은 ○○', () => {
  const md = '# 가\n\n| 날짜 | 농장명 |\n| --- | --- |\n| 3. 5. | 갑 |';
  assert.doesNotMatch(m.worklogPages(md, []), /준 공 계/);
  const out = m.worklogPages(md, [], { project: '시험 용역', amount: '17,840,000' });
  assert.match(out, /^# 준 공 계/);
  assert.match(out, /준 공 검 사 원/);
  assert.match(out, /일금 일천칠백팔십사만 원정 \(₩17,840,000\)/);
  assert.match(out, /6\\\. 준 공 일 : ○○/);
});
