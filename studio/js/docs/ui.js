// 견적서·거래명세표 화면: 내 정보·거래처를 저장해 두고, 품목만 넣으면 서류를 만들어 PDF로 저장한다.
// 사업자번호·주소·연락처는 이 기기 브라우저에만 저장한다(공개 저장소나 Claude로 보내지 않음).

import { calcItems, calcBalance, koreanAmountLine, formatWon, isBizNo } from './money.js';
import { $, setStatus, downloadBlob, confirmDialog } from '../ui.js';

const KEY = 'studio.docs.v1';
const PARTY_FIELDS = [
  ['bizNo', '등록번호'], ['name', '상호'], ['ceo', '성명'], ['address', '주소'],
  ['bizType', '업태'], ['bizItem', '종목'], ['contact', '연락처'], ['email', '이메일'],
];
const SHEET_WIDTH = 794;
const EMPTY_ITEM = Object.freeze({ name: '', spec: '-', unit: 'EA', qty: '1', price: '', note: '' });

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function koreanDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일` : '';
}

function load() {
  const base = {
    me: {}, clients: [], clientId: '',
    doc: { kind: 'quote', date: today(), items: [{ ...EMPTY_ITEM }], taxFree: false, payMethod: '현금', paid: '', validDays: '30', deliveryDate: today(), payTerms: '현금' },
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return saved && typeof saved === 'object' ? { ...base, ...saved, doc: { ...base.doc, ...saved.doc } } : base;
  } catch {
    return base;
  }
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const text = (tag, value, className = '') => el(tag, { textContent: value ?? '', className });

export function createDocsPanel() {
  let state = load();
  const root = $('#docs-root');

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { setStatus('브라우저 저장이 막혀 있어 입력 내용을 저장하지 못했습니다.', 'error'); }
  }

  function client() {
    return state.clients.find((c) => c.id === state.clientId) ?? {};
  }

  /* ---------- 입력 폼 ---------- */

  function partyForm(title, values, onChange, fields = PARTY_FIELDS) {
    return el('fieldset', { className: 'stack' }, text('legend', title),
      ...fields.map(([key, label]) => el('label', { className: 'field' }, label,
        el('input', { value: values[key] ?? '', oninput: (e) => onChange(key, e.target.value) }))));
  }

  function renderForm() {
    const doc = state.doc;
    const kind = el('div', { className: 'row' },
      ...[['quote', '견적서'], ['statement', '거래명세표']].map(([v, label]) => el('label', { className: 'check' },
        el('input', { type: 'radio', name: 'doc-kind', value: v, checked: doc.kind === v, onchange: () => { update({ kind: v }); renderForm(); } }), label)));

    const clientSelect = el('select', { ariaLabel: '거래처 선택', onchange: (e) => { state.clientId = e.target.value; save(); renderForm(); renderPreview(); } });
    clientSelect.replaceChildren(new Option('거래처 선택', ''), ...state.clients.map((c) => new Option(c.name || '(이름 없음)', c.id)));
    clientSelect.value = state.clientId;

    const clientBox = state.clientId
      ? partyForm('거래처 정보', client(), (key, value) => {
        state.clients = state.clients.map((c) => (c.id === state.clientId ? { ...c, [key]: value } : c));
        save(); renderPreview();
      }, PARTY_FIELDS.filter(([k]) => k !== 'contact'))
      : null;

    const items = el('div', { className: 'stack' }, ...doc.items.map((item, i) => el('div', { className: 'doc-item' },
      ...[['name', '품목', 'text'], ['spec', '규격', 'text'], ['unit', '단위', 'text'], ['qty', '수량', 'number'], ['price', '단가', 'number'], ['note', '비고', 'text']]
        .map(([key, label, type]) => el('label', { className: 'field' }, label, el('input', {
          value: item[key] ?? '', type, inputMode: type === 'number' ? 'numeric' : undefined,
          oninput: (e) => { updateItem(i, { [key]: e.target.value }); },
        }))),
      el('button', { type: 'button', className: 'btn btn--ghost', textContent: '삭제', onclick: () => { update({ items: doc.items.filter((_, j) => j !== i) }); renderForm(); } }),
    )));

    const extra = doc.kind === 'quote'
      ? el('div', { className: 'grid3' },
        el('label', { className: 'field' }, '견적 유효기간(일)', el('input', { value: doc.validDays, inputMode: 'numeric', oninput: (e) => update({ validDays: e.target.value }) })),
        el('label', { className: 'field' }, '납품일', el('input', { type: 'date', value: doc.deliveryDate, oninput: (e) => update({ deliveryDate: e.target.value }) })),
        el('label', { className: 'field' }, '결제조건', el('input', { value: doc.payTerms, oninput: (e) => update({ payTerms: e.target.value }) })))
      : el('div', { className: 'grid2' },
        el('label', { className: 'field' }, '결제 방법', el('input', { value: doc.payMethod, oninput: (e) => update({ payMethod: e.target.value }) })),
        el('label', { className: 'field' }, '받은 금액(원)', el('input', { value: doc.paid, inputMode: 'numeric', placeholder: '전액 받았으면 합계 금액', oninput: (e) => update({ paid: e.target.value }) })));

    const meOpen = !state.me.name;
    root.replaceChildren(
      el('p', { className: 'small muted', textContent: '사업자번호·주소·연락처는 이 기기에만 저장되고 다른 곳으로 보내지 않습니다.' }),
      el('div', { className: 'docs-layout' },
        el('div', { className: 'stack' },
          kind,
          el('label', { className: 'field' }, '날짜', el('input', { type: 'date', value: doc.date, oninput: (e) => update({ date: e.target.value }) })),
          el('details', { open: meOpen }, el('summary', { textContent: `내 정보(공급자)${state.me.name ? ` — ${state.me.name}` : ' — 처음 한 번 입력'}` }),
            partyForm('공급자', state.me, (key, value) => { state.me = { ...state.me, [key]: value }; save(); renderPreview(); }, PARTY_FIELDS.filter(([k]) => k !== 'email'))),
          el('div', { className: 'row' }, clientSelect,
            el('button', { type: 'button', className: 'btn btn--ghost', textContent: '+ 새 거래처', onclick: addClient }),
            state.clientId ? el('button', { type: 'button', className: 'btn btn--ghost', textContent: '거래처 삭제', onclick: removeClient }) : null),
          clientBox,
          text('h3', '품목'),
          items,
          el('div', { className: 'row' },
            el('button', { type: 'button', className: 'btn btn--ghost', textContent: '+ 품목 추가', onclick: () => { update({ items: [...doc.items, { ...EMPTY_ITEM }] }); renderForm(); } }),
            el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: doc.taxFree, onchange: (e) => update({ taxFree: e.target.checked }) }), '면세(세액 0원 — 과일 등 미가공 농산물)')),
          extra,
          el('p', { className: 'small warn', id: 'doc-warn', hidden: true }),
          el('div', { className: 'row' },
            el('button', { type: 'button', className: 'btn', textContent: 'PDF 받기', onclick: exportPdf }),
            el('button', { type: 'button', className: 'btn btn--ghost', textContent: '이미지(PNG) 받기', onclick: exportPng })),
        ),
        el('div', { className: 'doc-preview-wrap' }, el('div', { id: 'doc-sheet', className: 'doc-sheet' })),
      ),
    );
    renderPreview();
  }

  function update(patch) {
    state.doc = { ...state.doc, ...patch };
    save();
    renderPreview();
  }

  function updateItem(index, patch) {
    update({ items: state.doc.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) });
  }

  function addClient() {
    const id = `c${Date.now().toString(36)}`;
    state.clients = [...state.clients, { id, name: '' }];
    state.clientId = id;
    save();
    renderForm();
  }

  async function removeClient() {
    if (!(await confirmDialog(`거래처 "${client().name || '(이름 없음)'}"를 지울까요?`))) return;
    state.clients = state.clients.filter((c) => c.id !== state.clientId);
    state.clientId = '';
    save();
    renderForm();
  }

  /* ---------- 미리보기(인쇄용 서류) ---------- */

  function partyTable(title, p, withContact) {
    const rows = [['등록번호', p.bizNo, 'big'], ['상호', p.name, '', '성명', p.ceo ? `${p.ceo} (인)` : '(인)'], ['주소', p.address], ['업태', p.bizType, '', '종목', p.bizItem]];
    if (withContact) rows.push(['연락처', p.contact]);
    else rows.push(['이메일', p.email]);
    return el('table', { className: 'doc-party' }, el('tbody', {},
      ...rows.map((r, i) => el('tr', {},
        i === 0 ? el('th', { rowSpan: rows.length, className: 'doc-vertical', textContent: title.split('').join('\n') }) : null,
        text('th', r[0]),
        el('td', { colSpan: r[3] ? 1 : 3, className: r[2] === 'big' ? 'doc-big' : '', textContent: r[1] ?? '' }),
        r[3] ? text('th', r[3]) : null,
        r[3] ? text('td', r[4]) : null))));
  }

  function itemsTable(calc, minRows) {
    const head = ['No', '품목', '규격', '단위', '수량', '단가', '공급가액', '세액', '비고'];
    const body = calc.lines.map((l, i) => [String(i + 1), l.name, l.spec, l.unit, formatWon(l.qty), formatWon(l.price), formatWon(l.supply), formatWon(l.tax), l.note]);
    while (body.length < minRows) body.push(Array(9).fill(''));
    return el('table', { className: 'doc-items' },
      el('thead', {}, el('tr', {}, ...head.map((h) => text('th', h)))),
      el('tbody', {}, ...body.map((r) => el('tr', {}, ...r.map((c, i) => text('td', c, i >= 4 && i <= 7 ? 'num' : ''))))),
      el('tfoot', {},
        el('tr', {}, el('th', { colSpan: 4, textContent: '합 계' }), text('td', formatWon(calc.qty), 'num'), text('td', ''), text('td', formatWon(calc.supply), 'num strong'), text('td', formatWon(calc.tax), 'num strong'), text('td', '')),
        el('tr', {}, el('th', { colSpan: 4, textContent: '총 합계' }), el('td', { colSpan: 5, className: 'num total', textContent: `${formatWon(calc.total)} 원` }))));
  }

  function quoteSheet(calc) {
    const doc = state.doc;
    return el('div', { className: 'doc-page' },
      text('h1', '견 적 서'),
      el('p', { className: 'doc-to' }, el('strong', { textContent: client().name || '(거래처)' }), ' 귀중'),
      text('p', `견적일자: ${koreanDate(doc.date)}`, 'doc-small'),
      text('p', '아래와 같이 견적합니다.', 'doc-small'),
      el('div', { className: 'doc-parties' }, partyTable('공급자', state.me, true), partyTable('공급받는자', client(), false)),
      el('table', { className: 'doc-sum' }, el('tbody', {}, el('tr', {}, el('th', {}, '합계금액', el('br'), text('span', `(${doc.taxFree ? '면세' : '부가세 포함'})`, 'doc-small')), text('td', koreanAmountLine(calc.total), 'strong')))),
      itemsTable(calc, 10),
      el('table', { className: 'doc-terms' }, el('tbody', {}, el('tr', {}, text('th', '견적 조건'), el('td', {},
        ...[`견적 유효기간: 견적일로부터 ${doc.validDays || 30}일`, `납품일: ${koreanDate(doc.deliveryDate)}`, `결제조건: ${doc.payTerms}`, doc.taxFree ? '상기 금액은 면세 금액입니다.' : '상기 금액은 부가가치세 포함 금액입니다.']
          .map((t) => text('div', `· ${t}`)))))));
  }

  function statementCopy(calc, copyLabel) {
    const doc = state.doc;
    const balance = calcBalance(calc.total, doc.paid === '' ? calc.total : doc.paid);
    return el('div', { className: 'doc-copy' },
      text('h1', '거 래 명 세 표'),
      text('p', `(${copyLabel})`, 'doc-center doc-small'),
      el('table', { className: 'doc-sum' }, el('tbody', {}, el('tr', {}, text('th', '거래일자'), text('td', koreanDate(doc.date)), text('th', '합계금액'), el('td', { className: 'strong', textContent: `₩${formatWon(calc.total)} (${doc.taxFree ? '면세' : 'VAT 포함'})` })))),
      el('div', { className: 'doc-parties' }, partyTable('공급자', state.me, true), partyTable('공급받는자', client(), false)),
      itemsTable(calc, 3),
      el('table', { className: 'doc-terms' }, el('tbody', {},
        el('tr', {}, text('th', '결제'), text('td', `${doc.payMethod} ${formatWon(balance.paid)}원 / 미수금 ${formatWon(balance.unpaid)}원${balance.settled ? ' — 영수함' : ' — 청구함'}`)),
        el('tr', {}, text('th', '인수자'), text('td', '(인)', 'num')))));
  }

  function renderPreview() {
    const sheet = $('#doc-sheet');
    if (!sheet) return;
    const calc = calcItems(state.doc.items, { taxFree: state.doc.taxFree });
    sheet.replaceChildren(state.doc.kind === 'quote'
      ? quoteSheet(calc)
      : el('div', { className: 'doc-page' }, statementCopy(calc, '공급받는자 보관용'), el('div', { className: 'doc-cut', textContent: '✂' }), statementCopy(calc, '공급자 보관용')));
    const warnings = [];
    if (!isBizNo(state.me.bizNo)) warnings.push('내 사업자번호 형식을 확인해 주세요(000-00-00000).');
    if (!isBizNo(client().bizNo)) warnings.push('거래처 사업자번호 형식을 확인해 주세요.');
    if (!calc.lines.length) warnings.push('품목을 1개 이상 넣어 주세요.');
    const warn = $('#doc-warn');
    if (warn) { warn.hidden = !warnings.length; warn.textContent = warnings.join(' '); }
    fitPreview();
  }

  /** A4 폭(794px) 서류를 미리보기 칸에 맞게 줄여 보여 준다. 저장할 때는 원래 크기로 찍는다. */
  function fitPreview() {
    const sheet = $('#doc-sheet');
    const wrap = sheet?.parentElement;
    if (!sheet || !wrap) return;
    const available = wrap.clientWidth - 24;
    const scale = available > 0 ? Math.min(1, available / SHEET_WIDTH) : 1;
    sheet.style.transform = `scale(${scale})`;
    sheet.style.marginBottom = `${-(1 - scale) * sheet.offsetHeight}px`;
    sheet.style.marginRight = `${-(1 - scale) * SHEET_WIDTH}px`;
  }

  /* ---------- 저장 ---------- */

  function fileName(ext) {
    const kind = state.doc.kind === 'quote' ? '견적서' : '거래명세표';
    const who = (client().name || '거래처').replace(/[\\/:*?"<>|\s]/g, '');
    return `${kind}_${who}_${state.doc.date.replace(/-/g, '')}.${ext}`;
  }

  async function renderCanvas() {
    if (typeof globalThis.html2canvas !== 'function') throw new Error('이미지 도구를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
    // 줄여 보이는 미리보기 대신, 화면 밖에 원래 크기 복사본을 만들어 찍는다.
    const holder = document.createElement('div');
    Object.assign(holder.style, { position: 'fixed', left: '-10000px', top: '0', width: `${SHEET_WIDTH}px` });
    holder.className = 'doc-sheet';
    holder.append($('#doc-sheet .doc-page').cloneNode(true));
    document.body.append(holder);
    try {
      return await globalThis.html2canvas(holder.firstElementChild, { scale: 2, backgroundColor: '#ffffff', logging: false, windowWidth: SHEET_WIDTH });
    } finally {
      holder.remove();
    }
  }

  function ready() {
    if (!calcItems(state.doc.items).lines.length) { setStatus('품목을 1개 이상 넣어 주세요.', 'error'); return false; }
    if (!state.me.name) { setStatus('내 정보(공급자)의 상호를 먼저 넣어 주세요.', 'error'); return false; }
    if (!state.clientId) { setStatus('거래처를 골라 주세요.', 'error'); return false; }
    return true;
  }

  async function exportPdf() {
    if (!ready()) return;
    try {
      const JsPdf = globalThis.jspdf?.jsPDF;
      if (!JsPdf) throw new Error('PDF 도구를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
      setStatus('PDF를 만드는 중…');
      const canvas = await renderCanvas();
      const pdf = new JsPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margin = 8;
      const maxW = 210 - margin * 2;
      const maxH = 297 - margin * 2;
      const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (210 - canvas.width * ratio) / 2, margin, canvas.width * ratio, canvas.height * ratio);
      const ok = await downloadBlob(pdf.output('blob'), fileName('pdf'));
      if (ok) setStatus(`${fileName('pdf')}을 저장했습니다.`, 'ok');
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  async function exportPng() {
    if (!ready()) return;
    try {
      const canvas = await renderCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const ok = await downloadBlob(blob, fileName('png'));
      if (ok) setStatus(`${fileName('png')}을 저장했습니다.`, 'ok');
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  window.addEventListener('resize', () => fitPreview());

  return { render: renderForm };
}
