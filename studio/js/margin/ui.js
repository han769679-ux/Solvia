// 마진 계산기 화면: 판매처(스마트스토어·토스쇼핑·쿠팡)별 수수료율로 과일 중량별 순수익을 계산한다.
// 원가·판매가는 이 기기 브라우저에만 저장한다.

import { calcRow, calcReview, targetSourcing, rowsForFruit, effectiveRate, toNumber } from './calc.js';
import { $, setStatus, confirmDialog } from '../ui.js';

const KEY = 'studio.margin.v1';
const CHANNELS = [['smartstore', '스마트스토어'], ['toss', '토스쇼핑'], ['coupang', '쿠팡']];
const COMPETITOR_SLOTS = 5;
const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const percent = (r) => (r === null ? '-' : `${(r * 100).toFixed(1)}%`);

const emptySheet = (name) => ({
  id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
  name, rows: rowsForFruit(name), competitors: Array(COMPETITOR_SLOTS).fill(''),
  review: { reviewFee: '', count: '', price: '', cost: '' },
});

function load() {
  // shortcut: 수수료율 기본값은 셀스위치온 화면의 쿠팡 10.6%만 넣었다. 스마트스토어·토스는 판매자센터 공지 확인 후 대표님이 입력.
  const base = { channel: 'smartstore', fees: { smartstore: '', toss: '', coupang: '10.6' }, sheets: [], sheetId: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && typeof saved === 'object' ? { ...base, ...saved, fees: { ...base.fees, ...saved.fees } } : base;
  } catch {
    return base;
  }
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

export function createMarginPanel() {
  let state = load();
  const root = $('#margin-root');
  let refresh = () => {};

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { setStatus('브라우저 저장이 막혀 있어 입력 내용을 저장하지 못했습니다.', 'error'); }
  }
  const sheet = () => state.sheets.find((s) => s.id === state.sheetId) ?? state.sheets[0];
  const fee = () => state.fees[state.channel];
  const feeMissing = () => String(fee() ?? '').trim() === '';

  function patchSheet(patch) {
    const current = sheet();
    state.sheets = state.sheets.map((s) => (s.id === current.id ? { ...s, ...patch } : s));
    save();
  }

  const numInput = (label, value, onInput, placeholder = '') => el('input', {
    value, inputMode: 'numeric', placeholder, ariaLabel: label,
    oninput: (e) => { onInput(e.target.value); refresh(); },
  });

  function channelBar() {
    return el('div', { className: 'stack' },
      el('div', { className: 'row margin-channels', role: 'group', ariaLabel: '판매처' },
        ...CHANNELS.map(([id, label]) => el('button', {
          type: 'button', className: `btn ${state.channel === id ? '' : 'btn--ghost'}`, textContent: label,
          ariaPressed: String(state.channel === id),
          onclick: () => { state.channel = id; save(); render(); },
        }))),
      el('label', { className: 'field' }, `${CHANNELS.find(([id]) => id === state.channel)[1]} 수수료율(%) — 부가세 빼고`,
        el('input', {
          value: fee(), inputMode: 'decimal', placeholder: '예: 10.6',
          oninput: (e) => { state.fees = { ...state.fees, [state.channel]: e.target.value }; save(); refresh(); },
        }),
        el('span', { className: 'small muted', id: 'margin-rate-note' })));
  }

  function sheetBar() {
    const input = el('input', { placeholder: '과일 이름 (예: 복숭아)', ariaLabel: '과일 이름' });
    const create = () => {
      const name = input.value.trim();
      if (!name) { setStatus('과일 이름을 넣어 주세요.', 'error'); return; }
      const s = emptySheet(name);
      state.sheets = [...state.sheets, s];
      state.sheetId = s.id;
      save();
      render();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
    return el('div', { className: 'stack' },
      el('div', { className: 'row' }, input, el('button', { type: 'button', className: 'btn', textContent: '생성', onclick: create })),
      state.sheets.length ? el('div', { className: 'row margin-sheets', role: 'group', ariaLabel: '과일 시트' },
        ...state.sheets.map((s) => el('button', {
          type: 'button', className: `chip ${s.id === sheet().id ? 'is-on' : ''}`, textContent: s.name,
          ariaPressed: String(s.id === sheet().id),
          onclick: () => { state.sheetId = s.id; save(); render(); },
        }))) : null);
  }

  function rowsTable(s) {
    const outputs = [];
    const head = ['상품명', '원가', '판매가', '쿠폰적용 최종가', '판매 개수', '수수료', '예상 순수익', '마진율', ''];
    const body = s.rows.map((row, i) => {
      const cells = { fee: el('td', { className: 'num' }), net: el('td', { className: 'num strong' }), rate: el('td', { className: 'num' }) };
      outputs.push([i, cells]);
      const set = (key) => (v) => patchSheet({ rows: sheet().rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)) });
      return el('tr', {},
        el('td', {}, el('input', { value: row.name, ariaLabel: `${i + 1}번 상품명`, oninput: (e) => set('name')(e.target.value) })),
        el('td', {}, numInput(`${row.name} 원가`, row.cost, set('cost'))),
        el('td', {}, numInput(`${row.name} 판매가`, row.price, set('price'))),
        el('td', {}, numInput(`${row.name} 쿠폰적용 최종가`, row.finalPrice, set('finalPrice'), '판매가와 같음')),
        el('td', {}, numInput(`${row.name} 판매 개수`, row.qty, set('qty'), '1')),
        cells.fee, cells.net, cells.rate,
        el('td', {}, el('button', {
          type: 'button', className: 'btn btn--ghost', textContent: '줄 삭제', ariaLabel: `${row.name} 줄 삭제`,
          onclick: () => { patchSheet({ rows: sheet().rows.filter((_, j) => j !== i) }); render(); },
        })));
    });
    const totalCell = el('td', { className: 'num strong', colSpan: 3 });
    const table = el('div', { className: 'ord-table-wrap' }, el('table', { className: 'ord-table margin-table' },
      el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...body),
      el('tfoot', {}, el('tr', {}, el('th', { colSpan: 6, textContent: '판매 개수만큼 합친 순수익' }), totalCell, el('td')))));
    const update = () => {
      let total = 0;
      outputs.forEach(([i, cells]) => {
        const r = calcRow(sheet().rows[i], fee());
        total += r.total;
        cells.fee.textContent = won(r.fee);
        cells.net.textContent = won(r.net);
        cells.net.classList.toggle('margin-loss', r.net < 0);
        cells.rate.textContent = percent(r.marginRate);
      });
      totalCell.textContent = won(total);
      return total;
    };
    return { table, update };
  }

  function reviewBox(s) {
    const out = el('p', { className: 'small' });
    const set = (key) => (v) => patchSheet({ review: { ...sheet().review, [key]: v } });
    const box = el('details', { className: 'margin-box', open: toNumber(s.review.count) > 0 },
      el('summary', { textContent: '체험단 비용 — 안 했으면 비워 두세요' }),
      el('div', { className: 'grid2' },
        el('label', { className: 'field' }, '건당 리뷰비(택배비 포함)', numInput('건당 리뷰비', s.review.reviewFee, set('reviewFee'), '예: 6,000')),
        el('label', { className: 'field' }, '체험단 개수', numInput('체험단 개수', s.review.count, set('count'), '예: 30')),
        el('label', { className: 'field' }, '보낸 상품의 판매가', numInput('체험단 판매가', s.review.price, set('price'), '예: 10,000')),
        el('label', { className: 'field' }, '보낸 과일 원가', numInput('체험단 과일 원가', s.review.cost, set('cost'), '예: 5,000'))),
      out);
    const update = () => {
      const r = calcReview(sheet().review, fee());
      out.textContent = `리뷰비 ${won(r.reviewTotal)} · 과일 원가 ${won(r.costTotal)} · 수수료 ${won(r.feeTotal)} → 체험단 비용 ${won(r.total)}`;
      return r.total;
    };
    return { box, update };
  }

  function competitorBox(s) {
    const out = el('p', { className: 'margin-target' });
    const set = (i) => (v) => patchSheet({ competitors: sheet().competitors.map((c, j) => (j === i ? v : c)) });
    const box = el('details', { className: 'margin-box' },
      el('summary', { textContent: '경쟁 판매가로 목표 소싱가 정하기' }),
      el('p', { className: 'small muted', textContent: '같은 상품을 파는 다른 판매자의 판매가를 5곳까지 적으면 평균가와 목표 소싱가(평균가 × 0.7)가 나옵니다. 목표 소싱가는 거래처에서 사 올 때 넘기지 않으려는 원가 기준입니다.' }),
      el('div', { className: 'grid3' }, ...s.competitors.map((c, i) => el('label', { className: 'field' }, `경쟁 ${i + 1}`, numInput(`경쟁 ${i + 1} 판매가`, c, set(i))))),
      out);
    const update = () => {
      const t = targetSourcing(sheet().competitors);
      out.textContent = t.count ? `평균 ${won(t.average)} (${t.count}곳) → 목표 소싱가 ${won(t.target)} 이하` : '판매가를 하나 이상 넣으면 목표 소싱가가 나옵니다.';
    };
    return { box, update };
  }

  async function removeSheet() {
    const s = sheet();
    if (!(await confirmDialog(`"${s.name}" 시트를 지울까요? 넣은 원가·판매가도 함께 지워집니다.`))) return;
    state.sheets = state.sheets.filter((x) => x.id !== s.id);
    state.sheetId = state.sheets[0]?.id ?? '';
    save();
    render();
  }

  function render() {
    const s = sheet();
    const summary = el('p', { className: 'ord-alert', id: 'margin-summary' });
    const parts = [];
    if (s) {
      const rows = rowsTable(s);
      const review = reviewBox(s);
      const comp = competitorBox(s);
      parts.push(rows.table,
        el('div', { className: 'row' },
          el('button', { type: 'button', className: 'btn btn--ghost', textContent: '+ 줄 추가', onclick: () => { patchSheet({ rows: [...sheet().rows, { name: `${sheet().name} `, cost: '', price: '', finalPrice: '', qty: '' }] }); render(); } }),
          el('button', { type: 'button', className: 'btn btn--danger', textContent: '이 시트 지우기', onclick: removeSheet })),
        review.box, summary, comp.box);
      refresh = () => {
        const salesTotal = rows.update();
        const reviewTotal = review.update();
        comp.update();
        summary.textContent = feeMissing()
          ? '수수료율이 비어 있어 수수료 0원으로 계산 중입니다. 위에 판매처 수수료율을 넣어 주세요.'
          : `실제 순수익 ${won(salesTotal - reviewTotal)} (판매 순수익 ${won(salesTotal)} − 체험단 비용 ${won(reviewTotal)})`;
        summary.className = `ord-alert ord-alert--${feeMissing() || salesTotal - reviewTotal < 0 ? 'warn' : 'ok'}`;
        $('#margin-rate-note').textContent = feeMissing() ? '스마트스토어센터·토스쇼핑 판매자센터의 수수료 안내에서 확인해 넣어 주세요.' : `실제로 빠지는 비율 ${(effectiveRate(fee()) * 100).toFixed(2)}% (수수료 + 수수료의 부가세 10%)`;
      };
    } else {
      refresh = () => { $('#margin-rate-note').textContent = ''; };
    }
    root.replaceChildren(...[
      el('p', { className: 'small muted', textContent: '과일은 부가세 면세라 상품 부가세는 빼지 않고, 판매처 수수료와 수수료의 부가세(10%)만 뺍니다. 원가·판매가는 이 기기에만 저장됩니다.' }),
      channelBar(),
      sheetBar(),
      s ? null : el('p', { className: 'small muted', textContent: '과일 이름을 넣고 [생성]을 누르면 1·2·3·5kg 줄이 만들어집니다. 줄마다 이름·금액을 고치거나 지울 수 있습니다.' }),
      ...parts,
    ].filter(Boolean));
    refresh();
  }

  return { render };
}
