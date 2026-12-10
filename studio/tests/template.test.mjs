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
