import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDetailHtml, parseOptions, templateErrors, templateWarnings } from '../js/thumb/template.js';

const PHOTO = 'data:image/jpeg;base64,AAAA';

test('parseOptions splits on commas and drops blanks', () => {
  assert.deepEqual(parseOptions('3kg, 5kg,,10과 '), ['3kg', '5kg', '10과']);
});

test('templateErrors asks for name and a photo, enforces limits', () => {
  assert.deepEqual(templateErrors({ name: '', photos: [] }), ['상품명을 넣어 주세요.', '사진을 1장 이상 넣어 주세요.']);
  const errs = templateErrors({ name: '사과', photos: Array(10).fill(PHOTO), notice: 'x'.repeat(51), customPoints: ['일곱글자짜리다'] });
  assert.equal(errs.length, 3);
  assert.deepEqual(templateErrors({ name: '사과', photos: [PHOTO] }), []);
});

test('templateWarnings flags risky words in typed text', () => {
  assert.equal(templateWarnings({ name: '최고 당도 사과', notice: '' })[0].word, '최고');
});

test('buildDetailHtml escapes text, drops non-image URLs and shows sections', () => {
  const html = buildDetailHtml({
    name: '<b>청송 사과</b>', origin: '경북 청송', options: '3kg, 5kg', photos: [PHOTO, 'javascript:alert(1)', PHOTO],
    color: 'red;}body{', template: 'frame', points: ['산지직송'], customPoints: ['꿀사과'], reviewEvent: true,
    notice: '박스 포함 무게입니다', cs: '010-0000-0000',
  });
  assert.ok(html.includes('&lt;b&gt;청송 사과&lt;/b&gt;'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('red;}'));
  assert.equal((html.match(/<img /g) ?? []).length, 2);
  for (const t of ['옵션 안내', '<li>5kg</li>', '꿀사과', '포토 리뷰 이벤트', '좋은 점도 아쉬운 점도', '박스 포함 무게입니다', '산지(농가)에서 바로', '문의: 010-0000-0000']) {
    assert.ok(html.includes(t), t);
  }
});

test('buildDetailHtml leaves out optional parts when empty', () => {
  const html = buildDetailHtml({ name: '배', photos: [PHOTO] });
  for (const t of ['옵션 안내', '포토 리뷰', 'class="notice"', '문의:', '상품 사진']) assert.ok(!html.includes(t), t);
});

test('drone line: 구성·제품 정보·KC, no fresh-food wording, KC needs a number', async () => {
  const { buildDetailHtml: build, templateErrors: errorsOf, pointsFor } = await import('../js/thumb/template.js');
  const photo = 'data:image/png;base64,AAAA';
  const html = build({ line: 'drone', name: 'FPV 광섬유 키트', origin: '제조사', options: '10m, 50m', photos: [photo], kc: 'R-R-abc-123', points: ['KC 인증'] });
  assert.match(html, /구성 안내/);
  assert.match(html, /KC 인증번호: R-R-abc-123/);
  assert.doesNotMatch(html, /신선식품/);
  assert.ok(pointsFor('drone').includes('KC 인증'));
  assert.ok(errorsOf({ line: 'drone', name: 'x', photos: [photo], points: ['KC 인증'] }).some((e) => e.includes('KC')));
});

test('parseSpecs splits "항목: 값" lines and renders an escaped table for drone', async () => {
  const { parseSpecs, buildDetailHtml: build } = await import('../js/thumb/template.js');
  assert.deepEqual(parseSpecs('주파수: 5.8GHz\n\n길이：10m\n방수 지원'), [['주파수', '5.8GHz'], ['길이', '10m'], ['', '방수 지원']]);
  const html = build({ line: 'drone', name: 'x', photos: ['data:image/png;base64,AAAA'], specs: '커넥터: <SMA>' });
  assert.match(html, /<th>커넥터<\/th><td>&lt;SMA&gt;<\/td>/);
  assert.doesNotMatch(build({ name: 'x', photos: [], specs: 'a: b' }), /제품 사양/);
});

test('parseSpecs accepts pasted Excel, pipe tables, bullets and spaced columns', async () => {
  const { parseSpecs } = await import('../js/thumb/template.js');
  assert.deepEqual(parseSpecs('항목\t내용\n주파수\t5.8GHz\n무게\t120g'), [['주파수', '5.8GHz'], ['무게', '120g']]);
  assert.deepEqual(parseSpecs('| 항목 | 사양 |\n|---|---|\n| 길이 | 10m |'), [['길이', '10m']]);
  assert.deepEqual(parseSpecs('- 커넥터: SMA\n• 전압 = 5V\n1. 방수 미지원\n작동 온도   -10~50℃'),
    [['커넥터', 'SMA'], ['전압', '5V'], ['', '방수 미지원'], ['작동 온도', '-10~50℃']]);
  assert.deepEqual(parseSpecs('사용 시간: 12:30분'), [['사용 시간', '12:30분']]);
});

test('return / A/S lines appear only when filled, escaped', async () => {
  const { buildDetailHtml: build } = await import('../js/thumb/template.js');
  const photo = 'data:image/png;base64,AAAA';
  const html = build({ line: 'drone', name: 'x', photos: [photo], returnTo: '물류센터 <1층>', asInfo: '1년' });
  assert.match(html, /반품 보내실 곳: 물류센터 &lt;1층&gt;/);
  assert.match(html, /A\/S: 1년/);
  assert.doesNotMatch(html, /반품 배송비/);
  assert.doesNotMatch(build({ name: 'x', photos: [photo] }), /반품 보내실 곳/);
});

test('templateBlanks flags placeholders and unreadable photos but not clean input', async () => {
  const { templateBlanks } = await import('../js/thumb/template.js');
  assert.deepEqual(templateBlanks({ name: '사과', photos: [PHOTO], notice: '박스 포함' }), []);
  const out = templateBlanks({ name: '사과 [후기 입력]', photos: [PHOTO, 'bad'], cs: '(미입력)' });
  assert.equal(out.length, 3);
  assert.ok(out.some((t) => t.includes('[후기 입력]')) && out.some((t) => t.includes('사진 1장')));
});

test('accent sections: notice always, options only with extra photos and not on band', () => {
  const base = { name: '배', options: '3kg', notice: '안내', photos: [PHOTO, PHOTO] };
  assert.ok(buildDetailHtml({ ...base, template: 'frame' }).includes('class="sec acc"'));
  assert.ok(!buildDetailHtml({ ...base, template: 'band' }).includes('class="sec acc"'));
  assert.ok(!buildDetailHtml({ ...base, template: 'frame', photos: [PHOTO] }).includes('class="sec acc"'));
  assert.ok(buildDetailHtml({ ...base, template: 'band' }).includes('class="notice acc"'));
});
