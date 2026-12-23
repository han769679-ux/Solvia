import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvidencePrompt, buildContiPrompt, buildMockupPrompt, buildRevisionPrompt,
  findVagueWords, buildReferenceImagePrompt,
} from '../js/prompts.js';

const product = {
  category: '과일', name: '설향 딸기', volume: '500g x 2팩', price: '19,900원',
  target: '아이에게 좋은 과일을 먹이고 싶은 30~50대 엄마',
  claims: ['수확한 날 보낸다', '', '농가 직거래'], attachments: '',
  strengths: ['수확일 표시', '', '농가 직송'], coreMessage: '언제 딴 딸기인지 알고 산다',
  banned: '질병 예방, 면역', mainColor: '#7a4a2c', subColor: '#ede6da', pointColor: '',
};

test('evidence prompt fills product fields and numbers only non-empty claims', () => {
  const text = buildEvidencePrompt(product);
  assert.match(text, /너는 과일 상세페이지를 기획하는 리서처야/);
  assert.match(text, /\[제품\] 설향 딸기 \/ 500g x 2팩 \/ 19,900원/);
  assert.match(text, /1\. 수확한 날 보낸다\n2\. 농가 직거래/);
  assert.match(text, /링크: \(미입력\)/);
  assert.match(text, /신호등으로 판정/);
});

test('evidence prompt marks every field blank when product is missing', () => {
  const text = buildEvidencePrompt(undefined);
  assert.match(text, /1\. \(미입력\)/);
  assert.doesNotMatch(text, /undefined/);
});

test('conti prompt carries chosen evidence, strengths and the OK gate', () => {
  const text = buildContiPrompt(product, '주장1 초록');
  assert.ok(text.startsWith('[확정한 근거]'));
  assert.match(text, /주장1 초록/);
  assert.match(text, /설향 딸기 — 수확일 표시 · 농가 직송/);
  assert.match(text, /#7a4a2c · #ede6da · \(미입력\)/);
  assert.match(text, /먼저 ① 콘티 표만 보여줘/);
  assert.match(text, /지어내지 말고/);
});

test('mockup prompt fixes the parseable output headings', () => {
  const text = buildMockupPrompt();
  for (const part of ['## 시안', '```html', '## 카피 원문', '## 컷리스트', 'data-shot="P01"', '스크립트를 끈 상태']) {
    assert.ok(text.includes(part), part);
  }
});

test('revision prompt numbers fixes and keeps the do-not-touch rule', () => {
  const text = buildRevisionPrompt({
    keep: ['히어로 카피', ''],
    fixes: [{ where: '3번 섹션', problem: '글자가 사진과 겹침', change: '사진 아래로' }, { where: '', problem: '', change: '' }],
  });
  assert.match(text, /잘한 것: 1\) 히어로 카피/);
  assert.match(text, /1\. 3번 섹션 — 글자가 사진과 겹침 — 사진 아래로/);
  assert.doesNotMatch(text, /2\./);
  assert.match(text, /고치라고 안 한 곳은 건드리지 마/);
});

test('revision prompt throws when there is nothing to fix', () => {
  assert.throws(() => buildRevisionPrompt({ keep: ['a'], fixes: [] }), /최소 1개/);
});

test('findVagueWords flags vague style orders', () => {
  assert.deepEqual(findVagueWords('좀 더 예쁘게, 하이퀄리티로'), ['예쁘게', '하이퀄리티']);
  assert.deepEqual(findVagueWords('3번 섹션 글자 크기 18px로'), []);
});

test('reference image prompt builds single, grid and gif variants', () => {
  const single = buildReferenceImagePrompt({ mainColor: 'red', subColor: 'white', scenes: ['mom slicing'] });
  assert.match(single, /\[Scene\] mom slicing$/);
  const grid = buildReferenceImagePrompt({ scenes: ['a', 'b', 'c', 'd', 'e'] });
  assert.match(grid, /four different scenes: 1\) a 2\) b 3\) c 4\) d$/);
  const gif = buildReferenceImagePrompt({ scenes: ['pouring'], gif: true });
  assert.match(gif, /4 consecutive frames of the same scene: pouring/);
  assert.match(buildReferenceImagePrompt(), /\[Scene\] \(미입력\)/);
});

test('evidence prompt without web search asks to mark uncertain sources', () => {
  const offline = buildEvidencePrompt(product, { webSearch: false });
  assert.match(offline, /웹 검색을 할 수 없어/);
  assert.match(offline, /확인 필요/);
  assert.doesNotMatch(buildEvidencePrompt(product), /웹 검색을 할 수 없어/);
});

import { buildChatResearchPrompt, checkPastedEvidence, SYSTEM_PROMPT } from '../js/prompts.js';

test('chat research prompt carries rules, web-search evidence prompt and source rule', () => {
  const text = buildChatResearchPrompt(product, { photoCount: 2 });
  assert.ok(text.startsWith(SYSTEM_PROMPT.split('\n')[0]));
  assert.match(text, /해외 논문·공공기관 자료까지 찾아/);
  assert.doesNotMatch(text, /웹 검색을 할 수 없어/);
  assert.match(text, /출처 링크를 붙여/);
  assert.match(text, /제품 사진 2장/);
  assert.doesNotMatch(buildChatResearchPrompt(product), /제품 사진 \d+장/);
  assert.doesNotMatch(text, /\n\n\n/);
});

test('checkPastedEvidence rejects short text and the prompt itself', () => {
  assert.match(checkPastedEvidence('짧음'), /답변 전체/);
  assert.match(checkPastedEvidence(buildChatResearchPrompt(product)), /명령문이 붙여/);
  assert.equal(checkPastedEvidence('| 주장 | 신호등 | 출처 |\n|---|---|---|\n'.repeat(5)), '');
});

test('과일이면 근거·콘티 명령문에 당도(브릭스)·한 알 무게 같은 리뷰 필수 항목이 들어간다', async () => {
  const { buildEvidencePrompt: ev, buildContiPrompt: co } = await import('../js/prompts.js');
  const product = { name: '사과', claims: ['아삭함'] };
  assert.match(ev(product, { fruit: true }), /브릭스/);
  assert.match(ev(product, { fruit: true }), /나쁜 후기/);
  assert.match(co(product, '근거', { fruit: true }), /한 알 무게/);
  assert.match(co(product, '근거', { fruit: true }), /상세페이지 참조"로 넘기지/);
  assert.doesNotMatch(ev(product), /브릭스/);
  assert.doesNotMatch(co(product, '근거'), /브릭스/);
});

test('과일마다 손님이 가장 걱정하는 핵심 칸이 다르고, 꿀사과를 꿀로 보지 않는다', async () => {
  const { fruitKey, buildContiPrompt: co, buildMockupPrompt: mk, buildCustomerEyePrompt: eye } = await import('../js/prompts.js');
  assert.match(fruitKey('청송 꿀사과'), /크기가 고른지/);
  assert.match(fruitKey('아카시아 벌꿀'), /진짜 꿀/);
  assert.match(fruitKey('야생화 꿀 1kg'), /진짜 꿀/);
  assert.match(fruitKey('제주 감귤'), /신맛/);
  assert.match(fruitKey('대봉감'), /떫지/);
  assert.match(fruitKey('나주 배'), /한 알 크기/);
  assert.match(fruitKey('처음 보는 과일'), /나쁜 후기/);
  assert.match(co({ name: '설향 딸기' }, '근거', { fruit: true }), /무르지 않고/);
  assert.match(mk({ fruit: true, name: '설향 딸기', photoCount: 4 }), /사진은 4장[\s\S]*6개를 넘기지/);
  assert.doesNotMatch(mk() + co({ name: '사과' }, '근거'), /핵심 칸/);
  assert.match(eye({ fruit: true, name: '망고' }), /언제 먹어야/);
  assert.match(eye(), /## 시안/);
});

test('과일이면 시안 명령문에 모범 시안이 붙고, 가상 숫자를 베끼지 말라고 한다', async () => {
  const { buildMockupPrompt: mk } = await import('../js/prompts.js');
  const fruit = mk({ fruit: true });
  assert.match(fruit, /이 상자의 사과/);
  assert.match(fruit, /절대 베끼지 말고/);
  assert.doesNotMatch(fruit, /data:image/);
  assert.match(fruit, /보정 없이 찍은/);
  assert.match(fruit, /사진 3장/);
  assert.doesNotMatch(fruit, /상세페이지 참조<\/td>/);
  assert.doesNotMatch(mk(), /모범 시안/);
});
