import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  textFromHtml, parseBannedList, findRiskyPhrases, allChecked, REVIEW_CHECKS,
  buildNoticeText, missingNoticeFields, NOTICE_FIELDS,
} from '../js/compliance.js';
import { planSegments } from '../js/parse.js';

test('textFromHtml keeps visible text only', () => {
  const html = '<style>.a{}</style><h1>면역&nbsp;딸기 &amp; 사과</h1><script>var 최저가=1</script><p>끝</p>';
  assert.equal(textFromHtml(html), '면역 딸기 & 사과 끝');
  assert.equal(textFromHtml(undefined), '');
});

test('parseBannedList splits user input', () => {
  assert.deepEqual(parseBannedList('예: 질병 예방·면역, 경쟁사 실명\n최저가, a'), ['질병 예방', '면역', '경쟁사 실명', '최저가']);
});

test('findRiskyPhrases reports each word once with context and reason', () => {
  const found = findRiskyPhrases('아이 면역에 좋은 딸기, 면역 걱정 끝! 경쟁사A보다 맛있어요', ['경쟁사A', '면역']);
  assert.deepEqual(found.map((f) => f.word), ['면역', '경쟁사A']);
  assert.match(found[0].reason, /식품표시광고법/);
  assert.match(found[0].context, /아이 면역에 좋은/);
  assert.deepEqual(findRiskyPhrases('수확일을 보고 고르는 딸기'), []);
});

test('allChecked requires every review item', () => {
  const all = Object.fromEntries(REVIEW_CHECKS.map(({ id }) => [id, true]));
  assert.equal(allChecked(all), true);
  assert.equal(allChecked({ ...all, photo: false }), false);
  assert.equal(allChecked(undefined), false);
});

test('notice text lists every field and marks blanks', () => {
  const text = buildNoticeText({ origin: '국산(충남 논산)' });
  assert.equal(text.split('\n').length, NOTICE_FIELDS.length);
  assert.match(text, /원산지: 국산\(충남 논산\)/);
  assert.match(text, /상품구성: \(미입력\)/);
  assert.equal(missingNoticeFields({ origin: 'x' }).length, NOTICE_FIELDS.length - 1);
});

test('planSegments cuts images around gif shots', () => {
  assert.deepEqual(planSegments(3000, [{ id: 'G01', top: 1200.4, bottom: 1600.2 }], 1000), [
    { type: 'image', y: 0, height: 1000 },
    { type: 'image', y: 1000, height: 200 },
    { type: 'gif', id: 'G01' },
    { type: 'image', y: 1601, height: 1000 },
    { type: 'image', y: 2601, height: 399 },
  ]);
});

test('planSegments handles no gifs, overlaps, gif at top and empty docs', () => {
  assert.deepEqual(planSegments(500, [], 1000), [{ type: 'image', y: 0, height: 500 }]);
  assert.deepEqual(planSegments(500, [{ id: 'G02', top: 100, bottom: 300 }, { id: 'G01', top: 0, bottom: 200 }], 1000), [
    { type: 'gif', id: 'G01' },
    { type: 'image', y: 200, height: 300 },
  ]);
  assert.deepEqual(planSegments(0, [{ id: 'G01', top: 0, bottom: 10 }]), []);
  assert.deepEqual(planSegments(300, [{ id: 'G01', top: 100, bottom: 300 }], 1000), [
    { type: 'image', y: 0, height: 100 },
    { type: 'gif', id: 'G01' },
  ]);
});

test('drone line uses 소형전자 notice fields and catches drone claims', async () => {
  const { noticeFieldsFor, DRONE_NOTICE_FIELDS: drone } = await import('../js/compliance.js');
  assert.equal(noticeFieldsFor('drone'), drone);
  assert.equal(noticeFieldsFor('fruit'), NOTICE_FIELDS);
  const text = buildNoticeText({ kc: 'R-R-abc-1' }, 'drone');
  assert.match(text, /KC 인증정보\(전파법 등 인증 대상일 때\): R-R-abc-1/);
  assert.equal(missingNoticeFields({ kc: 'x' }, 'drone').length, drone.length - 1);
  const words = findRiskyPhrases('군용급 모든 기종 호환, 끊김 없는 영상').map((f) => f.word);
  assert.deepEqual(words, ['군용', '모든 기종', '끊김 없']);
});

test('findBlanks finds unfilled placeholders once each', async () => {
  const { findBlanks } = await import('../js/compliance.js');
  assert.deepEqual(findBlanks('후기 [ ] 와 [후기 입력], (미입력), 확인 필요, [ ]'), ['[ ]', '[후기 입력]', '(미입력)', '확인 필요']);
  assert.deepEqual(findBlanks('깨끗한 문장'), []);
});
