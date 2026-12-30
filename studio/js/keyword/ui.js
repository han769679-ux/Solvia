// 황금키워드·상품명 화면: 키워드 표 붙여넣기 → 황금키워드 고르기 → 상품명 후보·검사.
// 붙여넣은 표와 고른 키워드는 상품 종류(과일·드론)별로 이 기기 브라우저에만 저장한다.

import { parseWordList, parseKeywordTable, rankKeywords, titleCandidates, checkTitle, candidatePrompt, parseCandidates, GRADES, TITLE_LIMIT } from './core.js';
import { LINES, getLine } from '../line.js';
import { $, setStatus, copyText } from '../ui.js';

const KEY = 'studio.keyword.v1';
const SHOW_ROWS = 100;
const AUTO_PICK = 8;
const TOOL_LIMIT = 5; // 네이버 키워드 도구에 한 번에 넣는 개수
// 황금키워드 만드는 법(2026-12-26 대표님): 넓은 말에 한 낱말을 붙여 좁힌 뒤 표로 확인한다.
const HOW_TO = Object.freeze({
  fruit: [
    '작년 같은 달에 인기였던 과일을 봅니다(네이버 데이터랩·셀스위치온에서 날짜를 작년으로).',
    '올릴 시점(참고): 파는 기간이 3개월보다 짧은 과일은 서둘러 올립니다. 더 긴 과일은 다른 판매자가 몰리는 때를 지나 올리는 방법도 있습니다. 한 판매자의 경험이라 검색 추이를 보고 정합니다.',
    '"귤", "수박"처럼 넓은 말은 그대로 쓰지 않습니다. 경쟁이 셉니다.',
    '지역이나 계절 한 낱말을 붙입니다. 예: 서귀포 귤, 효돈 감귤, 겨울 수박',
    '좁힌 말의 검색수와 상품수를 아래 표에 붙여넣어 경쟁강도를 확인합니다.',
    '실제 산지·재배와 맞는 말만 쓰고, 상세페이지 첫 화면에서 바로 답합니다(어디서, 언제 딴 것).',
  ],
  drone: [
    '"안테나", "프로펠러"처럼 넓은 말은 그대로 쓰지 않습니다. 경쟁이 셉니다.',
    '규격이나 쓰는 기종 한 낱말을 붙입니다. 예: 5.8GHz 안테나, 5인치 프로펠러',
    '좁힌 말의 검색수와 상품수를 아래 표에 붙여넣어 경쟁강도를 확인합니다.',
    '실제 상품 규격과 맞는 말만 쓰고, 상세페이지 첫 화면에서 바로 답합니다(어디에 맞는지).',
  ],
});

const blank = () => ({ text: '', minSearch: '100', maxCompetition: '5', brand: '', exclude: '', picked: null, own: '', item: '', candidates: [] });

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const num = (v, fallback) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : fallback);
const gradeLabel = (id) => GRADES.find((g) => g.id === id)?.label ?? '-';

function checkList(title) {
  const issues = checkTitle(title);
  if (!issues.length) return el('p', { className: 'ord-alert ord-alert--ok', textContent: `검사 통과 — ${title.length}자, 반복·홍보 문구·금지 표현 없음` });
  const bad = issues.some((i) => i.level === 'error');
  return el('div', { className: `ord-alert ord-alert--${bad ? 'danger' : 'warn'}` },
    el('strong', { textContent: bad ? '고쳐야 할 곳이 있습니다' : '확인해 보세요' }),
    el('ul', {}, ...issues.map((i) => el('li', { textContent: i.text }))));
}

/** @param {{ suggest: (prompt: string) => Promise<string> }} deps suggest: Claude에게 글을 보내고 답을 받는다 */
export function createKeywordPanel({ suggest }) {
  let all = load();
  const root = $('#keyword-root');
  const st = () => ({ ...blank(), ...all[getLine()] });
  function patch(p, line = getLine()) {
    all = { ...all, [line]: { ...blank(), ...all[line], ...p } };
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { setStatus('브라우저 저장이 막혀 있어 입력 내용을 저장하지 못했습니다.', 'error'); }
  }

  const ranked = () => {
    const s = st();
    return rankKeywords(parseKeywordTable(s.text), { minSearch: num(s.minSearch, 0), maxCompetition: num(s.maxCompetition, 5), exclude: parseWordList(s.exclude) });
  };
  // 고른 적이 없으면 황금 기준을 넘는 위쪽 키워드를 자동으로 고른다.
  const pickedSet = (rows) => new Set(st().picked ?? rows.filter((r) => r.golden).slice(0, AUTO_PICK).map((r) => r.keyword));

  function pasteBox() {
    const s = st();
    const area = el('textarea', {
      rows: 6, value: s.text, ariaLabel: '키워드 표 붙여넣기',
      placeholder: '키워드\t총 검색수\t경쟁강도\n도시락통\t50550\t4.39\n…',
      oninput: (e) => { patch({ text: e.target.value, picked: null }); renderResults(); },
    });
    const field = (label, key, hint) => el('label', { className: 'field' }, label,
      el('input', { inputMode: 'decimal', value: s[key], ariaLabel: label, oninput: (e) => { patch({ [key]: e.target.value, picked: null }); renderResults(); } }),
      el('span', { className: 'small muted', textContent: hint }));
    return el('div', { className: 'stack' },
      el('div', { className: 'callout' },
        el('strong', { textContent: '어디서 복사하나요?' }),
        el('ul', {},
          el('li', { textContent: '네이버 광고 → 도구 → 키워드 도구: 결과 표를 드래그해 복사(PC·모바일 검색수를 더해서 셉니다)' }),
          el('li', { textContent: '아이템스카우트 키워드 분석 표: 검색수·상품수가 있으면 경쟁강도(상품수 ÷ 검색수)를 직접 계산합니다' }),
          el('li', { textContent: '네이버 키워드 분석 엑셀 양식의 "키워드전체" 시트: 머리줄부터 통째로 복사' }))),
      el('label', { className: 'field' }, '키워드 표 붙여넣기', area,
        el('span', { className: 'small muted', textContent: '머리줄(키워드·검색수·상품수·경쟁)이 있으면 칸을 알아서 찾습니다. 최대 500줄.' })),
      el('div', { className: 'grid2' },
        field('최소 검색수(한 달)', 'minSearch', '이보다 적게 찾는 키워드는 황금에서 뺍니다'),
        field('경쟁강도 최대', 'maxCompetition', '1 이하 황금 · 5 이하 좋음 · 10 이하 보통 · 그 위는 어려움')),
      el('label', { className: 'field' }, '뺄 말(남의 브랜드·연예인·안 파는 것)',
        el('input', { value: s.exclude, ariaLabel: '뺄 말', placeholder: '예: 스탠리, 스타벅스, 다이소', oninput: (e) => { patch({ exclude: e.target.value, picked: null }); renderResults(); } }),
        el('span', { className: 'small muted', textContent: '남의 브랜드 키워드는 경쟁이 낮아 보여도 쓰면 안 됩니다(상표권 침해·검색 제재). 쉼표로 나눠 적으면 그 말이 든 키워드를 표에서 뺍니다.' })));
  }

  let asking = false;
  const candidates = el('div', { className: 'stack' });

  function renderCandidates() {
    const list = st().candidates;
    const input = el('input', { value: st().item, ariaLabel: '품목', placeholder: getLine() === 'fruit' ? '예: 귤' : '예: 안테나', oninput: (e) => patch({ item: e.target.value }) });
    const button = el('button', { type: 'button', className: 'btn', disabled: asking, textContent: asking ? '만드는 중…' : '후보 자동 만들기', onclick: () => ask() });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(); });
    const groups = Array.from({ length: Math.ceil(list.length / TOOL_LIMIT) }, (_, i) => list.slice(i * TOOL_LIMIT, (i + 1) * TOOL_LIMIT));
    candidates.replaceChildren(
      el('label', { className: 'field' }, '품목만 넣으면 후보를 만듭니다', input),
      el('div', { className: 'row' }, button),
      ...(list.length ? [
        el('p', { className: 'ord-alert ord-alert--warn', textContent: '아직 후보일 뿐입니다. 검색수와 상품수는 모릅니다. 5개씩 복사해 네이버 광고 키워드 도구에서 조회한 뒤, 나온 표를 아래에 붙여넣으세요.' }),
        ...groups.map((g, i) => el('div', { className: 'keyword-title' },
          el('p', { textContent: g.join(' · ') }),
          el('button', { type: 'button', className: 'btn btn--ghost', textContent: `${i * TOOL_LIMIT + 1}~${i * TOOL_LIMIT + g.length}번 복사`,
            onclick: async () => { await copyText(g.map((w) => w.replace(/\s+/g, '')).join('\n')); setStatus('띄어쓰기를 빼고 복사했습니다. 키워드 도구의 키워드 칸에 붙여넣으세요.', 'ok'); } }))),
      ] : []));
  }

  async function ask() {
    const line = getLine();
    const item = st().item.trim();
    if (asking) return;
    if (!item) { setStatus('품목을 넣어 주세요.', 'error'); return; }
    asking = true;
    renderCandidates();
    try {
      const list = parseCandidates(await suggest(candidatePrompt(item, line)));
      if (list.length) { patch({ candidates: list }, line); setStatus(`후보 ${list.length}개를 만들었습니다.`, 'ok'); }
      else setStatus('후보를 읽지 못했습니다. 한 번 더 눌러 주세요.', 'error');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      asking = false;
      renderCandidates();
    }
  }

  const results = el('div', { className: 'stack' });

  function renderResults() {
    const rows = ranked();
    if (!rows.length) {
      results.replaceChildren(el('p', { className: 'small muted', textContent: st().text.trim() ? '표를 읽지 못했습니다. 키워드와 검색수 칸이 함께 복사됐는지 확인해 주세요.' : '표를 붙여넣으면 황금키워드가 여기에 나옵니다.' }));
      return;
    }
    const picked = pickedSet(rows);
    const toggle = (k, on) => {
      const next = new Set(pickedSet(ranked()));
      if (on) next.add(k); else next.delete(k);
      patch({ picked: [...next] });
      renderTitles();
    };
    const golden = rows.filter((r) => r.golden).length;
    const table = el('div', { className: 'ord-table-wrap' }, el('table', { className: 'ord-table keyword-table' },
      el('thead', {}, el('tr', {}, ...['쓰기', '키워드', '검색수', '상품수', '경쟁강도', '등급'].map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...rows.slice(0, SHOW_ROWS).map((r) => el('tr', { className: r.golden ? 'is-golden' : '' },
        el('td', {}, el('input', { type: 'checkbox', checked: picked.has(r.keyword), ariaLabel: `${r.keyword} 상품명에 쓰기`, onchange: (e) => toggle(r.keyword, e.target.checked) })),
        el('td', { textContent: r.keyword }),
        el('td', { className: 'num', textContent: r.search.toLocaleString('ko-KR') }),
        el('td', { className: 'num', textContent: r.products === null ? '-' : r.products.toLocaleString('ko-KR') }),
        el('td', { className: 'num', textContent: r.competition === null ? (r.compText ? `광고 ${r.compText}` : '-') : r.competition.toFixed(2) }),
        el('td', { textContent: `${r.golden ? '★ ' : ''}${gradeLabel(r.grade)}` }))))));
    results.replaceChildren(
      el('p', { className: `ord-alert ord-alert--${golden ? 'ok' : 'warn'}`, textContent: golden
        ? `키워드 ${rows.length}개 중 황금 기준을 넘는 것 ${golden}개. 위에서부터 ${Math.min(golden, AUTO_PICK)}개를 골라 두었습니다. 체크로 바꿀 수 있습니다.`
        : `키워드 ${rows.length}개 중 기준을 넘는 것이 없습니다. 최소 검색수를 낮추거나 경쟁강도 최대를 올려 보세요. 직접 체크해도 됩니다.` }),
      rows.length > SHOW_ROWS ? el('p', { className: 'small muted', textContent: `위쪽 ${SHOW_ROWS}개만 보여 줍니다.` }) : null,
      table);
    renderTitles();
  }

  const titles = el('div', { className: 'stack' });

  function renderTitles() {
    const rows = ranked();
    const picked = pickedSet(rows);
    const chosen = rows.filter((r) => picked.has(r.keyword));
    const list = titleCandidates(chosen, { brand: st().brand });
    titles.replaceChildren(...(list.length ? list.map((c, i) => el('div', { className: 'keyword-title' },
      el('p', { className: 'small muted', textContent: `후보 ${i + 1} · ${c.how}${c.missed ? ` · ${TITLE_LIMIT}자가 넘어 ${c.missed}개는 못 넣음` : ''}` }),
      el('p', { className: 'keyword-title__text', textContent: c.title }),
      checkList(c.title),
      el('div', { className: 'row' },
        el('button', { type: 'button', className: 'btn btn--ghost', textContent: '복사', onclick: async () => { await copyText(c.title); setStatus('상품명을 복사했습니다. 스마트스토어 상품명 칸에 붙여넣으세요.', 'ok'); } }),
        el('button', { type: 'button', className: 'btn btn--ghost', textContent: '아래에서 고치기', onclick: () => { patch({ own: c.title }); renderOwn(); } }))))
      : [el('p', { className: 'small muted', textContent: '표에서 키워드를 체크하면 상품명 후보가 나옵니다.' })]));
  }

  const own = el('div', { className: 'stack' });

  function renderOwn() {
    const out = el('div');
    const input = el('input', { value: st().own, ariaLabel: '상품명 직접 검사', placeholder: '예: FPV 광섬유 드론 키트 10km 릴',
      oninput: (e) => { patch({ own: e.target.value }); out.replaceChildren(e.target.value.trim() ? checkList(e.target.value.trim()) : ''); } });
    out.replaceChildren(st().own.trim() ? checkList(st().own.trim()) : '');
    own.replaceChildren(el('label', { className: 'field' }, '상품명 직접 고치기·검사', input,
      el('span', { className: 'small muted', textContent: '고칠 때마다 바로 검사합니다. 핵심 키워드를 앞쪽에 두세요.' })), out);
  }

  function render() {
    const s = st();
    const line = LINES[getLine()];
    root.replaceChildren(
      el('p', { className: 'muted', textContent: `팔 상품을 정하기 전에, 사람들이 실제로 많이 찾는데 파는 곳은 적은 키워드부터 봅니다. 지금은 ${line.label}(${line.shops}) 기준으로 저장됩니다.` }),
      el('details', { className: 'margin-box', open: !s.text.trim() },
        el('summary', { textContent: '황금키워드 만드는 법' }),
        el('ol', {}, ...HOW_TO[getLine()].map((textContent) => el('li', { textContent })))),
      candidates,
      pasteBox(),
      el('h3', { textContent: '황금키워드' }),
      results,
      el('h3', { textContent: '상품명 후보' }),
      el('label', { className: 'field' }, '브랜드(맨 앞에 붙임, 없으면 비움)',
        el('input', { value: s.brand, ariaLabel: '브랜드', placeholder: '예: 쏠비아', oninput: (e) => { patch({ brand: e.target.value }); renderTitles(); } })),
      titles,
      own,
      el('p', { className: 'small muted', textContent: '상품명은 상위노출 조건 중 하나입니다. 네이버는 판매량·리뷰·클릭도 함께 봅니다. 다른 회사 브랜드명은 넣지 마세요.' }));
    renderCandidates();
    renderResults();
    renderOwn();
  }

  return { render };
}
