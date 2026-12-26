import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWordList, parseKeywordTable, rankKeywords, missingParts, buildTitle, titleCandidates, checkTitle, toCount } from '../js/keyword/core.js';

test('toCount reads commas and "< 10"', () => {
  assert.equal(toCount('50,550'), 50550);
  assert.equal(toCount('< 10'), 5);
  assert.equal(toCount('높음'), null);
});

test('parses the 엑셀 양식 sheet (키워드·카테고리·총 검색수·경쟁강도)', () => {
  const rows = parseKeywordTable('키워드\t대표 카테고리\t총 검색수\t경쟁강도\n도시락통\t생활\t50550\t4.39\n보온도시락\t생활\t29470\t17.65\n도시락통\t생활\t1\t1');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { keyword: '도시락통', search: 50550, products: null, competition: 4.39, compText: '' });
});

test('parses 네이버 광고 키워드도구 copy (PC + 모바일, 경쟁정도 글자)', () => {
  const rows = parseKeywordTable('연관키워드\t월간검색수(PC)\t월간검색수(모바일)\t경쟁정도\nFPV 드론\t1,200\t3,400\t높음\n광섬유드론\t< 10\t90\t낮음');
  assert.equal(rows[0].keyword, 'FPV드론');
  assert.equal(rows[0].search, 4600);
  assert.equal(rows[0].competition, null);
  assert.equal(rows[1].search, 95);
  assert.equal(rows[1].compText, '낮음');
});

test('computes competition from 상품수 ÷ 검색수 (아이템스카우트)', () => {
  const [r] = parseKeywordTable('키워드\t검색수\t상품수\n드론배터리\t2000\t1000');
  assert.equal(r.competition, 0.5);
});

test('plain rows without header: keyword, search, competition', () => {
  const rows = parseKeywordTable('드론프롭\t800\t2.5\n\n빈칸\t\t');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].competition, 2.5);
});

test('rankKeywords drops excluded brand words', () => {
  const ranked = rankKeywords([{ keyword: '스탠리죽통', search: 900, competition: 0.1, compText: '' }, { keyword: '죽통', search: 500, competition: 2, compText: '' }], { exclude: parseWordList('스탠리, 다이소') });
  assert.deepEqual(ranked.map((r) => r.keyword), ['죽통']);
});

test('rankKeywords puts golden first (by search) and marks golden by filters', () => {
  const ranked = rankKeywords([
    { keyword: 'a', search: 9000, competition: 20, compText: '' },
    { keyword: 'b', search: 300, competition: 0.8, compText: '' },
    { keyword: 'c', search: 50, competition: 0.5, compText: '' },
    { keyword: 'd', search: 500, competition: null, compText: '낮음' },
  ], { minSearch: 100, maxCompetition: 5 });
  assert.deepEqual(ranked.map((r) => r.keyword), ['d', 'b', 'a', 'c']);
  assert.deepEqual(ranked.map((r) => r.golden), [true, true, false, false]);
});

test('missingParts drops words already in the title', () => {
  assert.deepEqual(missingParts('보온도시락통', ['도시락통']), ['보온']);
  assert.deepEqual(missingParts('직장인보온도시락통', ['보온', '도시락통']), ['직장인']);
  assert.deepEqual(missingParts('도시락통', ['도시락통']), []);
  assert.deepEqual(missingParts('도시락가방', ['도시락통']), ['가방']);
  assert.deepEqual(missingParts('보온도시락', ['도시락통']), ['보온']);
  assert.deepEqual(missingParts('피크닉도시락', ['도시락통', '가방']), ['피크닉']);
  assert.deepEqual(missingParts('아기도시락통', ['남편도시락']), ['아기']);
  assert.deepEqual(missingParts('다이어트', ['다이소']), ['다이어트']);
});

test('buildTitle merges keywords without repeats and stops at the limit', () => {
  const { title, used } = buildTitle(['도시락통', '보온도시락통', '직장인도시락통'], { brand: '쏠비아' });
  assert.equal(title, '쏠비아 도시락통 보온 직장인');
  assert.equal(used.length, 3);
  const short = buildTitle(['가나다라마', '바사아자차'], { limit: 7 });
  assert.equal(short.title, '가나다라마');
});

test('titleCandidates gives distinct titles', () => {
  const picked = [
    { keyword: '도시락통', search: 50000, competition: 4 },
    { keyword: '스텐도시락통', search: 7000, competition: 0.5 },
  ];
  const list = titleCandidates(picked);
  assert.ok(list.length >= 1 && list.length <= 3);
  assert.equal(new Set(list.map((c) => c.title)).size, list.length);
  assert.deepEqual(titleCandidates([]), []);
});

test('checkTitle flags length, repeats, symbols, promo and risky words', () => {
  assert.equal(checkTitle('')[0].level, 'error');
  assert.deepEqual(checkTitle('FPV 광섬유 드론 키트'), []);
  const msgs = checkTitle('★무료배송 군용 드론 드론 드론키트').map((m) => m.text).join('\n');
  assert.match(msgs, /같은 낱말 반복: 드론/);
  assert.match(msgs, /3번 넘게/);
  assert.match(msgs, /특수문자/);
  assert.match(msgs, /무료배송/);
  assert.match(msgs, /군용/);
  assert.equal(checkTitle('가'.repeat(60))[0].level, 'warn');
  assert.equal(checkTitle('가'.repeat(101))[0].level, 'error');
});

test('parseCandidates strips numbering and quotes, drops sentences, banned words and repeats', async () => {
  const { parseCandidates } = await import('../js/keyword/core.js');
  const text = '후보입니다.\n1. 서귀포 귤\n- "효돈 감귤"\n* **타이벡 감귤**\n2) 서귀포귤\n\n겨울 수박, 하우스 감귤\n최저가 귤\n좋은 키워드를 골라 보세요';
  assert.deepEqual(parseCandidates(text), ['서귀포 귤', '효돈 감귤', '타이벡 감귤', '겨울 수박', '하우스 감귤']);
  assert.deepEqual(parseCandidates(''), []);
  assert.equal(parseCandidates(Array.from({ length: 30 }, (_, i) => `산지${i} 귤`).join('\n')).length, 20);
});

test('candidatePrompt names the item and the narrowing words per line', async () => {
  const { candidatePrompt } = await import('../js/keyword/core.js');
  assert.match(candidatePrompt('귤', 'fruit'), /귤[\s\S]*지역·계절/);
  assert.match(candidatePrompt('안테나', 'drone'), /안테나[\s\S]*규격·기종/);
});

test('parseCandidates keeps decimal specs like 5.8GHz while stripping list numbers', async () => {
  const { parseCandidates } = await import('../js/keyword/core.js');
  const text = '1. 5.8GHz FPV 안테나 RP-SMA\n2.4GHz FPV 안테나 RP-SMA\n3.서귀포 귤\n4) 1.2GHz 안테나\n좋은 말입니다.';
  assert.deepEqual(parseCandidates(text), ['5.8GHz FPV 안테나 RP-SMA', '2.4GHz FPV 안테나 RP-SMA', '서귀포 귤', '1.2GHz 안테나']);
});
