// 황금키워드·상품명: 붙여넣은 키워드 표(네이버 광고 키워드도구·아이템스카우트·엑셀 양식)를 읽어
// 검색수는 많고 경쟁은 낮은 키워드를 고르고, 상품명 후보를 만들고 검사한다. 모두 순수 함수.

import { findRiskyPhrases } from '../compliance.js';

export const TITLE_LIMIT = 50; // 네이버 권장 길이
export const TITLE_MAX = 100; // 스마트스토어 입력 한도
export const MAX_ROWS = 500;

// 경쟁강도 = 상품수 ÷ 검색수. 낮을수록 내 상품이 보이기 쉽다.
export const GRADES = Object.freeze([
  { id: 'gold', label: '황금', max: 1 },
  { id: 'good', label: '좋음', max: 5 },
  { id: 'normal', label: '보통', max: 10 },
  { id: 'hard', label: '어려움', max: Infinity },
]);
// 광고 키워드도구의 "경쟁정도"는 광고 경쟁이라 참고용으로만 등급을 붙인다.
const TEXT_GRADE = { 낮음: 'good', 중간: 'normal', 높음: 'hard' };

const PROMO_WORDS = ['무료배송', '특가', '할인', '세일', '이벤트', '사은품', '증정', '당일발송', '당일배송', '1+1', '베스트', '인기', '추천', '신상', '핫딜', '초특가', '정품'];
const SYMBOLS = /[★☆♥♡◆◇■□▶◀※!@#$%^*~|♣♠●○◎]/g;

const HEADERS = {
  keyword: /^(연관)?키워드$|^검색어$/,
  pc: /PC/i,
  mobile: /모바일|mobile/i,
  search: /검색수|검색량/,
  products: /상품\s*수/,
  competition: /경쟁/,
};

/** "1,234" "< 10" → 숫자. 숫자가 아니면 null */
export function toCount(value) {
  const s = String(value ?? '').replace(/[,\s원회개]/g, '');
  if (/^<\d+$/.test(s)) return Number(s.slice(1)) / 2; // "< 10" → 5로 셈
  return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
}

function columnMap(cells) {
  const find = (re, skip = []) => cells.findIndex((c, i) => re.test(c) && !skip.includes(i));
  const keyword = find(HEADERS.keyword);
  if (keyword === -1) return null;
  const pc = cells.findIndex((c) => HEADERS.search.test(c) && HEADERS.pc.test(c));
  const mobile = cells.findIndex((c) => HEADERS.search.test(c) && HEADERS.mobile.test(c));
  const search = pc !== -1 || mobile !== -1 ? -1 : find(HEADERS.search);
  return { keyword, pc, mobile, search, products: find(HEADERS.products), competition: find(HEADERS.competition) };
}

/**
 * 붙여넣은 표 → [{ keyword, search, products, competition, compText }]. 머리줄이 없으면
 * 첫 칸 = 키워드, 그다음 숫자 칸 = 검색수, 그다음 숫자 칸 = 경쟁강도로 본다. 같은 키워드는 한 번만.
 */
export function parseKeywordTable(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.split('\t').map((c) => c.trim())).filter((c) => c.some(Boolean));
  if (!lines.length) return [];
  const map = columnMap(lines[0]);
  const body = map ? lines.slice(1) : lines;
  const seen = new Set();
  const rows = [];
  for (const cells of body) {
    const row = map ? fromHeader(cells, map) : fromPlain(cells);
    if (!row || seen.has(row.keyword)) continue;
    seen.add(row.keyword);
    rows.push(row);
    if (rows.length >= MAX_ROWS) break;
  }
  return rows;
}

function finish(keyword, search, products, compCell) {
  const name = String(keyword ?? '').replace(/\s+/g, '');
  if (!name || search === null) return null;
  const compNumber = toCount(compCell);
  const compText = compNumber === null && TEXT_GRADE[compCell] ? compCell : '';
  const competition = compNumber ?? (products !== null && search > 0 ? products / search : null);
  return { keyword: name, search, products, competition, compText };
}

function fromHeader(cells, m) {
  const at = (i) => (i === -1 ? null : toCount(cells[i]));
  const search = m.search !== -1 ? at(m.search) : (m.pc === -1 && m.mobile === -1 ? null : (at(m.pc) ?? 0) + (at(m.mobile) ?? 0));
  return finish(cells[m.keyword], search, at(m.products), m.competition === -1 ? '' : cells[m.competition]);
}

function fromPlain(cells) {
  const numbers = cells.slice(1).map(toCount).map((n, i) => [n, cells[i + 1]]).filter(([n]) => n !== null);
  const textComp = cells.slice(1).find((c) => TEXT_GRADE[c]) ?? '';
  return finish(cells[0], numbers[0]?.[0] ?? null, null, numbers[1]?.[1] ?? textComp);
}

/** 키워드 한 줄의 등급 id(gold/good/normal/hard). 경쟁 정보가 없으면 '' */
export function gradeOf(row) {
  if (row.competition !== null) return GRADES.find((g) => row.competition <= g.max).id;
  return TEXT_GRADE[row.compText] ?? '';
}

/**
 * 기준을 넘는 키워드(황금 후보)를 위로, 그 안에서는 검색수 많은 순. 뺄 말이 든 키워드는 아예 뺀다.
 * @param {{ minSearch?: number, maxCompetition?: number, exclude?: string[] }} opts
 */
export function rankKeywords(rows, { minSearch = 0, maxCompetition = 5, exclude = [] } = {}) {
  const banned = exclude.map((w) => w.replace(/\s+/g, '')).filter(Boolean);
  return rows
    .filter((r) => !banned.some((w) => r.keyword.includes(w)))
    .map((r) => {
      const grade = gradeOf(r);
      const okComp = r.competition !== null ? r.competition <= maxCompetition : grade === 'good';
      return { ...r, grade, golden: r.search >= minSearch && okComp };
    })
    .sort((a, b) => Number(b.golden) - Number(a.golden) || b.search - a.search);
}

/** "스탠리, 스타벅스 다이소" → ['스탠리','스타벅스','다이소'] */
export const parseWordList = (text) => String(text ?? '').split(/[,，、\s]+/).map((w) => w.trim()).filter(Boolean);

const squash = (s) => String(s ?? '').replace(/\s+/g, '');

/** a와 b가 함께 가진 가장 긴 글자 묶음 */
const MIN_OVERLAP = 3; // 두 글자 겹침은 "다이어트"−"다이소"처럼 엉뚱하게 잘라서 세 글자부터
function commonPart(a, b) {
  for (let len = Math.min(a.length, b.length); len >= MIN_OVERLAP; len -= 1) {
    for (let i = 0; i + len <= a.length; i += 1) {
      const piece = a.slice(i, i + len);
      if (b.includes(piece)) return piece;
    }
  }
  return '';
}

/**
 * 이미 상품명에 있는 낱말을 키워드에서 빼고 남은 조각들. 네이버는 붙여 쓴 말도 나눠 읽으므로
 * 앞뒤가 겹치는 말도 뺀다. "보온도시락통" − [도시락통] → [보온], "도시락가방" − [도시락통] → [가방]
 */
export function missingParts(keyword, words) {
  const long = [...words].filter((w) => w.length >= 2).sort((a, b) => b.length - a.length);
  let parts = [squash(keyword)];
  for (const w of long) parts = parts.flatMap((p) => p.split(w)).filter(Boolean);
  // 겹치는 말(3자 이상)을 빼고, 남은 한 글자 조각은 버린다("통"처럼 혼자서는 검색어가 안 됨).
  for (let changed = true; changed;) {
    changed = false;
    parts = parts.flatMap((p) => {
      const piece = long.map((w) => commonPart(p, w)).find((c) => c && c !== p);
      if (!piece) return [p];
      changed = true;
      return p.split(piece).filter(Boolean);
    });
  }
  return parts.filter((p) => p.length >= 2);
}

/** 키워드를 차례로 넣어 상품명 하나를 만든다. 겹치는 낱말은 한 번만, 50자를 넘기면 그만 넣는다. */
export function buildTitle(keywords, { brand = '', limit = TITLE_LIMIT } = {}) {
  const words = String(brand ?? '').trim() ? [String(brand).trim()] : [];
  const used = [];
  for (const k of keywords) {
    const add = missingParts(k, words);
    if (!add.length) { used.push(k); continue; }
    if ([...words, ...add].join(' ').length > limit) continue;
    words.push(...add);
    used.push(k);
  }
  return { title: words.join(' '), used };
}

/**
 * 고른 키워드로 상품명 후보 3개(검색수 순·황금 순·경쟁 낮은 순). 같은 상품명은 하나만.
 * @param {Array<{keyword:string,search:number,competition:number|null}>} picked
 */
export function titleCandidates(picked, opts = {}) {
  if (!picked.length) return [];
  const comp = (r) => r.competition ?? Infinity;
  const ways = [
    ['검색수 많은 순', [...picked].sort((a, b) => b.search - a.search)],
    ['황금 순(검색수 ÷ 경쟁)', [...picked].sort((a, b) => b.search / (comp(b) || 0.01) - a.search / (comp(a) || 0.01))],
    ['경쟁 낮은 순', [...picked].sort((a, b) => comp(a) - comp(b) || b.search - a.search)],
  ];
  const seen = new Set();
  return ways.flatMap(([how, list]) => {
    const { title, used } = buildTitle(list.map((r) => r.keyword), opts);
    if (!title || seen.has(title)) return [];
    seen.add(title);
    return [{ how, title, used, missed: list.length - used.length }];
  });
}

/**
 * 상품명 검사: [{ level: 'error'|'warn', text }]. 길이·반복·특수문자·홍보 문구·금지 표현.
 */
export function checkTitle(title) {
  const t = String(title ?? '').trim();
  const out = [];
  const warn = (text) => out.push({ level: 'warn', text });
  if (!t) return [{ level: 'error', text: '상품명이 비어 있습니다.' }];
  if (t.length > TITLE_MAX) out.push({ level: 'error', text: `${t.length}자 — 스마트스토어는 ${TITLE_MAX}자까지만 들어갑니다.` });
  else if (t.length > TITLE_LIMIT) warn(`${t.length}자 — ${TITLE_LIMIT}자 이내를 권장합니다. 뒤쪽 낱말은 검색에 덜 반영될 수 있습니다.`);
  const words = t.split(/\s+/);
  const dup = [...new Set(words.filter((w, i) => words.indexOf(w) !== i))];
  if (dup.length) warn(`같은 낱말 반복: ${dup.join(', ')} — 한 번만 쓰세요. 반복은 검색에 도움이 안 되고 어뷰징으로 보일 수 있습니다.`);
  const flat = squash(t);
  const tooMany = [...new Set(words.filter((w) => w.length >= 2 && flat.split(w).length - 1 >= 3))];
  if (tooMany.length) warn(`3번 넘게 들어간 말: ${tooMany.join(', ')} — 키워드를 나열한 상품명으로 보일 수 있습니다.`);
  const symbols = [...new Set(t.match(SYMBOLS) ?? [])];
  if (symbols.length) warn(`특수문자 ${symbols.join(' ')} — 상품명에는 쓰지 않는 게 좋습니다.`);
  const promo = PROMO_WORDS.filter((w) => t.includes(w));
  if (promo.length) warn(`홍보 문구: ${promo.join(', ')} — 상품명이 아니라 상세페이지·혜택 칸에 쓰세요.`);
  for (const r of findRiskyPhrases(t)) out.push({ level: 'error', text: `"${r.word}" — ${r.reason}` });
  return out;
}

const MAX_CANDIDATES = 20;

/** 품목 하나로 좁힌 키워드 후보를 부탁하는 글. 숫자는 묻지 않는다(지어내게 된다). */
export function candidatePrompt(item, line) {
  const narrow = line === 'drone'
    ? '규격·기종·쓰임 낱말을 붙인다. 실제로 있는 규격·기종만 쓴다.'
    : '지역·계절·품종 낱말을 붙인다. 그 과일이 실제로 나는 지역, 실제 있는 품종만 쓴다.';
  return `네이버 쇼핑에서 "${item}"을(를) 파는 작은 판매자가 겨뤄 볼 만한 좁은 검색어 후보를 ${MAX_CANDIDATES}개 만들어 주세요.
${narrow}
다른 회사 브랜드, 홍보 말(특가·최저가·1위), 효능 말은 쓰지 않는다. 검색수나 설명은 쓰지 않는다.
한 줄에 검색어 하나만 씁니다. 다른 글은 쓰지 않습니다.`;
}

/** 답에서 검색어만 고른다. 번호·기호를 떼고, 문장·금지 표현·겹치는 말은 버린다. */
export function parseCandidates(text) {
  const seen = new Set();
  return String(text ?? '').split(/[\n,]+/)
    .map((l) => l.replace(/^\s*(?:[-*•·]|\d+(?:\)|\.(?!\d)))\s*/, '').replace(/[*"'“”`]/g, '').trim())
    .filter((w) => {
      const key = w.replace(/\s+/g, '');
      if (key.length < 2 || w.length > 30 || w.split(/\s+/).length > 4 || /\.(?!\d)|[:!?()]|(니다|세요|예요)\.?$/.test(w)) return false;
      if (seen.has(key) || checkTitle(w).some((i) => i.level === 'error')) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_CANDIDATES);
}
