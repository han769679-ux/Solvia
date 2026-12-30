// 마진 계산기 화면: 판매처(스마트스토어·토스쇼핑·쿠팡)별 수수료율로 과일 중량별 순수익을 계산한다.
// 원가·판매가는 이 기기 브라우저에만 저장한다.

import { calcRow, calcReview, calcSettlement, SETTLE_COSTS, targetSourcing, rowsForFruit, rowsForProduct, effectiveRate, toNumber, mergeFees } from './calc.js';
import { parseSettlement } from './settle-paste.js';
import { LINES, getLine } from '../line.js';
import { $, setStatus, confirmDialog } from '../ui.js';

const KEY = 'studio.margin.v1';
const CHANNELS = [['smartstore', '스마트스토어'], ['toss', '토스쇼핑'], ['coupang', '쿠팡']];
const COMPETITOR_SLOTS = 5;
const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const percent = (r) => (r === null ? '-' : `${(r * 100).toFixed(1)}%`);

const emptySheet = (name, line) => ({
  id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
  line, name, rows: line === 'fruit' ? rowsForFruit(name) : rowsForProduct(name), competitors: Array(COMPETITOR_SLOTS).fill(''),
  review: { reviewFee: '', count: '', price: '', cost: '' },
});

function load() {
  // shortcut: 수수료율 기본값은 calc.js DEFAULT_FEES(쿠팡·토스). 스마트스토어는 판매자센터 공지 확인 후 대표님이 입력.
  const base = { channel: 'smartstore', fees: mergeFees(), sheets: [], sheetId: '', settle: {}, settleLog: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && typeof saved === 'object' ? { ...base, ...saved, fees: mergeFees(saved.fees) } : base;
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
  const line = () => LINES[getLine()];
  const taxable = () => line().taxable;
  const lineSheets = () => state.sheets.filter((s) => (s.line ?? 'fruit') === getLine());
  const sheet = () => lineSheets().find((s) => s.id === state.sheetId) ?? lineSheets()[0];
  const channels = () => CHANNELS.filter(([id]) => line().channels.includes(id));
  const channel = () => (line().channels.includes(state.channel) ? state.channel : line().channels[0]);
  const fee = () => state.fees[channel()];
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
        ...channels().map(([id, label]) => el('button', {
          type: 'button', className: `btn ${channel() === id ? '' : 'btn--ghost'}`, textContent: label,
          ariaPressed: String(channel() === id),
          onclick: () => { state.channel = id; save(); render(); },
        }))),
      el('label', { className: 'field' }, `${CHANNELS.find(([id]) => id === channel())[1]} 수수료율(%) — 부가세 빼고`,
        el('input', {
          value: fee(), inputMode: 'decimal', placeholder: '예: 10.6',
          oninput: (e) => { state.fees = { ...state.fees, [channel()]: e.target.value }; save(); refresh(); },
        }),
        el('span', { className: 'small muted', id: 'margin-rate-note' })));
  }

  function sheetBar() {
    const what = getLine() === 'fruit' ? '과일 이름' : '상품 이름';
    const input = el('input', { placeholder: getLine() === 'fruit' ? '과일 이름 (예: 복숭아)' : '상품 이름 (예: FPV 안테나)', ariaLabel: what });
    const create = () => {
      const name = input.value.trim();
      if (!name) { setStatus(`${what}을 넣어 주세요.`, 'error'); return; }
      const s = emptySheet(name, getLine());
      state.sheets = [...state.sheets, s];
      state.sheetId = s.id;
      save();
      render();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
    return el('div', { className: 'stack' },
      el('div', { className: 'row' }, input, el('button', { type: 'button', className: 'btn', textContent: '생성', onclick: create })),
      lineSheets().length ? el('div', { className: 'row margin-sheets', role: 'group', ariaLabel: `${line().label} 시트` },
        ...lineSheets().map((s) => el('button', {
          type: 'button', className: `chip ${s.id === sheet().id ? 'is-on' : ''}`, textContent: s.name,
          ariaPressed: String(s.id === sheet().id),
          onclick: () => { state.sheetId = s.id; save(); render(); },
        }))) : null);
  }

  function rowsTable(s) {
    const outputs = [];
    const tax = taxable();
    const head = ['상품명', tax ? '매입가(부가세 포함)' : '원가', tax ? '판매가(부가세 포함)' : '판매가', '쿠폰적용 최종가', '택배비(1건)', '판매 개수', '수수료', ...(tax ? ['낼 부가세'] : []), '예상 순수익', '마진율', ''];
    const body = s.rows.map((row, i) => {
      const cells = { fee: el('td', { className: 'num' }), vat: tax ? el('td', { className: 'num' }) : null, net: el('td', { className: 'num strong' }), rate: el('td', { className: 'num' }) };
      outputs.push([i, cells]);
      const set = (key) => (v) => patchSheet({ rows: sheet().rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)) });
      return el('tr', {},
        el('td', {}, el('input', { value: row.name, ariaLabel: `${i + 1}번 상품명`, oninput: (e) => set('name')(e.target.value) })),
        el('td', {}, numInput(`${row.name} 원가`, row.cost, set('cost'))),
        el('td', {}, numInput(`${row.name} 판매가`, row.price, set('price'))),
        el('td', {}, numInput(`${row.name} 쿠폰적용 최종가`, row.finalPrice, set('finalPrice'), '판매가와 같음')),
        el('td', {}, numInput(`${row.name} 택배비`, row.shipping ?? '', set('shipping'), '0')),
        el('td', {}, numInput(`${row.name} 판매 개수`, row.qty, set('qty'), '1')),
        cells.fee, cells.vat, cells.net, cells.rate,
        el('td', {}, el('button', {
          type: 'button', className: 'btn btn--ghost', textContent: '줄 삭제', ariaLabel: `${row.name} 줄 삭제`,
          onclick: () => { patchSheet({ rows: sheet().rows.filter((_, j) => j !== i) }); render(); },
        })));
    });
    const totalCell = el('td', { className: 'num strong', colSpan: 3 });
    const table = el('div', { className: 'ord-table-wrap' }, el('table', { className: 'ord-table margin-table' },
      el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...body),
      el('tfoot', {}, el('tr', {}, el('th', { colSpan: tax ? 8 : 7, textContent: '판매 개수만큼 합친 순수익' }), totalCell, el('td')))));
    const update = () => {
      let total = 0;
      outputs.forEach(([i, cells]) => {
        const r = calcRow(sheet().rows[i], fee(), { taxable: tax });
        total += r.total;
        cells.fee.textContent = won(r.fee);
        if (cells.vat) cells.vat.textContent = won(r.vat);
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
      getLine() === 'fruit' ? el('p', { className: 'small', textContent: '같은 크기끼리 비교하세요. 대과를 팔면 대과 가격만, 로열과를 팔면 로열과 가격만 적습니다. 무게와 산지(국산·수입)도 맞춥니다.' }) : '',
      el('div', { className: 'grid3' }, ...s.competitors.map((c, i) => el('label', { className: 'field' }, `경쟁 ${i + 1}`, numInput(`경쟁 ${i + 1} 판매가`, c, set(i))))),
      out);
    const update = () => {
      const t = targetSourcing(sheet().competitors);
      out.textContent = t.count ? `평균 ${won(t.average)} (${t.count}곳) → 목표 소싱가 ${won(t.target)} 이하` : '판매가를 하나 이상 넣으면 목표 소싱가가 나옵니다.';
    };
    return { box, update };
  }

  function settleBox() {
    const cur = () => state.settle?.[getLine()] ?? {};
    const set = (key) => (v) => { state.settle = { ...state.settle, [getLine()]: { ...cur(), [key]: v } }; save(); };
    const out = el('p', { className: 'ord-alert', id: 'settle-result' });
    const log = el('div', { className: 'stack' });
    const dateInput = (key, label) => el('label', { className: 'field' }, label,
      el('input', { type: 'date', value: cur()[key] ?? '', onchange: (e) => set(key)(e.target.value) }));
    const update = () => {
      const r = calcSettlement(cur());
      out.textContent = r.sales
        ? `진짜 순수익 ${won(r.net)} · 순수익률 ${percent(r.rate)} (체험단 빼기 전 ${won(r.beforeReview)})`
        : '판매금액을 넣으면 순수익이 나옵니다.';
      out.className = `ord-alert ord-alert--${r.sales && r.net >= 0 ? 'ok' : 'warn'}`;
    };
    const renderLog = () => {
      const mine = (state.settleLog ?? []).filter((x) => x.line === getLine());
      log.replaceChildren(...mine.map((x) => el('div', { className: 'row' },
        el('span', { className: 'margin-target', textContent: `${x.from} ~ ${x.to}  순수익 ${won(x.net)} (${percent(x.rate)})` }),
        el('button', { type: 'button', className: 'btn btn--ghost', textContent: '지우기', ariaLabel: `${x.from} ~ ${x.to} 기록 지우기`,
          onclick: async () => {
            if (!(await confirmDialog(`${x.from} ~ ${x.to} 기록을 지울까요?`))) return;
            state.settleLog = state.settleLog.filter((y) => y !== x); save(); renderLog();
          } }))));
    };
    const keep = () => {
      const c = cur();
      if (!c.from || !c.to) { setStatus('기간(시작·끝)을 넣어 주세요.', 'error'); return; }
      const r = calcSettlement(c);
      const rec = { line: getLine(), from: c.from, to: c.to, net: r.net, rate: r.rate };
      state.settleLog = [...(state.settleLog ?? []).filter((x) => !(x.line === rec.line && x.from === rec.from && x.to === rec.to)), rec];
      save(); renderLog(); setStatus('이 기간 순수익을 기록했습니다.', 'ok');
    };
    const paste = el('textarea', { rows: 4, ariaLabel: '정산 엑셀 붙여넣기', placeholder: '쿠팡 윙·토스쇼핑 판매자센터 정산 엑셀에서 제목 줄부터 끝까지 복사해 여기에 붙여 넣으세요' });
    const pasteNote = el('p', { className: 'small', id: 'settle-paste-note' });
    const readPaste = () => {
      const r = parseSettlement(paste.value);
      if (!r.ok) { pasteNote.textContent = r.message; pasteNote.className = 'small ord-alert ord-alert--warn'; return; }
      state.settle = { ...state.settle, [getLine()]: { ...cur(), sales: String(r.sales), fee: String(r.fee), refund: String(r.refund) } };
      save();
      state.settleNote = `판매 ${r.count}건·반품 ${r.returns}건을 읽었습니다. 읽은 칸: ${r.found.join(', ')}. 원가·체험단·광고비는 직접 넣어 주세요.`;
      render();
    };
    const box = el('details', { className: 'margin-box', id: 'settle-box', open: Boolean(cur().sales) },
      el('summary', { textContent: '기간별 진짜 순수익 — 정산서 숫자로 계산' }),
      el('p', { className: 'small muted', textContent: '쿠팡·토스 정산 내역과 발주 결제 내역의 기간 합계를 넣으세요. 광고비·부분 환불까지 빼서 실제로 남은 돈을 봅니다. 마이너스로 적어도 빼는 돈으로 계산합니다. 이 기기에만 저장됩니다.' }),
      el('div', { className: 'grid2' }, dateInput('from', '시작'), dateInput('to', '끝')),
      el('label', { className: 'field' }, '쿠팡·토스쇼핑 정산 엑셀 붙여넣기 (판매금액·수수료·반품 환불이 채워집니다)', paste),
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'btn btn--ghost', textContent: '정산표 읽기', onclick: readPaste })),
      pasteNote,
      el('div', { className: 'grid2' },
        el('label', { className: 'field' }, '판매금액(판매가 합계 − 셀러 할인)', numInput('판매금액', cur().sales ?? '', set('sales'))),
        ...SETTLE_COSTS.map(([k, label]) => el('label', { className: 'field' }, label, numInput(label, cur()[k] ?? '', set(k))))),
      out,
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'btn', textContent: '이 기간 기록하기', onclick: keep })),
      log);
    if (state.settleNote) { pasteNote.textContent = state.settleNote; pasteNote.className = 'small ord-alert ord-alert--ok'; delete state.settleNote; }
    renderLog();
    return { box, update };
  }

  async function removeSheet() {
    const s = sheet();
    if (!(await confirmDialog(`"${s.name}" 시트를 지울까요? 넣은 원가·판매가도 함께 지워집니다.`))) return;
    state.sheets = state.sheets.filter((x) => x.id !== s.id);
    state.sheetId = lineSheets()[0]?.id ?? '';
    save();
    render();
  }

  function render() {
    const s = sheet();
    const summary = el('p', { className: 'ord-alert', id: 'margin-summary' });
    const parts = [];
    if (s) {
      const rows = rowsTable(s);
      const review = taxable() ? { box: null, update: () => 0 } : reviewBox(s);
      const comp = competitorBox(s);
      parts.push(rows.table,
        el('div', { className: 'row' },
          el('button', { type: 'button', className: 'btn btn--ghost', textContent: '+ 줄 추가', onclick: () => { patchSheet({ rows: [...sheet().rows, { name: `${sheet().name} `, cost: '', price: '', finalPrice: '', shipping: '', qty: '' }] }); render(); } }),
          el('button', { type: 'button', className: 'btn btn--danger', textContent: '이 시트 지우기', onclick: removeSheet })),
        review.box, summary, comp.box);
      refresh = () => {
        const salesTotal = rows.update();
        const reviewTotal = review.update();
        comp.update();
        summary.textContent = feeMissing()
          ? '수수료율이 비어 있어 수수료 0원으로 계산 중입니다. 위에 판매처 수수료율을 넣어 주세요.'
          : taxable()
            ? `실제 순수익 ${won(salesTotal)} (부가세 낼 금액까지 뺀 금액)`
            : `실제 순수익 ${won(salesTotal - reviewTotal)} (판매 순수익 ${won(salesTotal)} − 체험단 비용 ${won(reviewTotal)})`;
        summary.className = `ord-alert ord-alert--${feeMissing() || salesTotal - reviewTotal < 0 ? 'warn' : 'ok'}`;
        $('#margin-rate-note').textContent = feeMissing()
          ? '판매자센터의 수수료 안내에서 확인해 넣어 주세요.'
          : taxable()
            ? `수수료의 부가세 10%는 부가세 신고 때 공제되어 '낼 부가세'에서 빠집니다.`
            : `실제로 빠지는 비율 ${(effectiveRate(fee()) * 100).toFixed(2)}% (수수료 + 수수료의 부가세 10%)`;
        if (channel() === 'toss') $('#margin-rate-note').textContent += ' · 토스 기본 판매 수수료는 8%입니다. 결제 수수료(등급마다 다름)는 정산 내역에서 확인해 이 숫자에 더해 넣으세요.';
      };
    } else {
      refresh = () => { $('#margin-rate-note').textContent = ''; };
    }
    const settle = settleBox();
    root.replaceChildren(...[
      el('p', { className: 'small muted', textContent: taxable()
        ? '드론 상품은 부가세 10% 과세 상품입니다. 판매가·매입가는 부가세 포함 금액으로 넣으세요. 판매가 속 부가세에서 매입가·수수료에 낸 부가세를 빼고 남는 금액을 "낼 부가세"로 계산합니다(일반과세자 기준). 금액은 이 기기에만 저장됩니다.'
        : '과일은 부가세 면세라 상품 부가세는 빼지 않고, 판매처 수수료와 수수료의 부가세(10%)만 뺍니다. 택배비를 따로 내면 택배비 칸에 넣고, 원가에 이미 들어 있으면 비워 두세요. 원가·판매가는 이 기기에만 저장됩니다.' }),
      channelBar(),
      sheetBar(),
      s ? null : el('p', { className: 'small muted', textContent: getLine() === 'fruit'
        ? '과일 이름을 넣고 [생성]을 누르면 1·2·3·5kg 줄이 만들어집니다. 줄마다 이름·금액을 고치거나 지울 수 있습니다.'
        : '상품 이름을 넣고 [생성]을 누르면 줄이 하나 생깁니다. 구성(예: 10m, 50m)마다 [+ 줄 추가]로 늘리세요.' }),
      ...parts,
      settle.box,
    ].filter(Boolean));
    const sheetRefresh = refresh;
    refresh = () => { sheetRefresh(); settle.update(); };
    refresh();
  }

  return { render };
}
