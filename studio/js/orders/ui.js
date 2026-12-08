// 발주 도우미 화면: 주문 붙여넣기 → 공급처별 발주 → 송장 받기 → 스마트스토어 발송처리 엑셀.

import {
  parseTable, toOrders, planDispatch, buildSupplierMessage, buildSupplierRows,
  parseTrackingReply, buildShipmentRows, COURIERS,
} from './core.js';
import {
  loadOrdersState, saveOrdersState, addLog, markSent, newId, formatTime, EMPTY_ORDERS_STATE,
} from './store.js';
import { buildXlsx, XLSX_MIME } from '../xlsx.js';
import { $, setStatus, copyText, downloadBlob, confirmDialog } from '../ui.js';

/** 연습용 가짜 주문(실제 고객 아님) */
const SAMPLE = [
  ['상품주문번호', '주문번호', '주문상태', '클레임상태', '상품번호', '상품명', '상품종류', '옵션정보', '수량', '수취인명', '수취인연락처1', '통합배송지', '우편번호', '배송메세지'],
  ['2027030200001', 'A1', '결제완료', '', '1001', '논산 설향 딸기', '조합형옵션상품', '500g x 2팩', '1', '연습고객1', '010-0000-0001', '서울특별시 연습구 연습로 1', '00001', '문 앞에 놓아 주세요'],
  ['2027030200002', 'A2', '결제완료', '', '1001', '논산 설향 딸기', '조합형옵션상품', '1kg', '2', '연습고객2', '010-0000-0002', '경기도 연습시 연습로 2', '00002', ''],
  ['2027030200003', 'A3', '결제완료', '', '2001', '촬영용 드론 배터리', '조합형옵션상품', '', '1', '연습고객3', '010-0000-0003', '부산광역시 연습구 연습로 3', '00003', ''],
  ['2027030200004', 'A4', '취소요청', '', '1001', '논산 설향 딸기', '조합형옵션상품', '500g x 2팩', '1', '연습고객4', '010-0000-0004', '대구광역시 연습구 연습로 4', '00004', ''],
  ['2027030200005', 'A5', '결제완료', '', '3001', '제주 감귤', '조합형옵션상품', '3kg', '1', '연습고객5', '010-0000-0005', '광주광역시 연습구 연습로 5', '00005', ''],
].map((r) => r.join('\t')).join('\n');

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const button = (text, onClick, className = 'btn btn--ghost') => el('button', { type: 'button', className, textContent: text, onclick: onClick });
const select = (options, value, onChange, label) => {
  const s = el('select', { ariaLabel: label });
  s.replaceChildren(...options.map(([v, label]) => new Option(label, v)));
  s.value = value ?? options[0]?.[0] ?? '';
  s.onchange = () => onChange(s.value);
  return s;
};

export function createOrdersPanel() {
  let state = loadOrdersState();
  let plan = null;

  function commit(next, logText, level) {
    state = logText ? addLog(next, logText, level) : next;
    if (!saveOrdersState(state)) setStatus('브라우저 저장이 막혀 있어 발주 기록을 저장하지 못했습니다.', 'error');
    renderLog();
  }

  function stamp() {
    return new Date();
  }

  async function saveXlsx(rows, filename, sheet) {
    const ok = await downloadBlob(new Blob([buildXlsx(rows, sheet)], { type: XLSX_MIME }), filename);
    if (ok) commit(state, `파일 저장: ${filename}`);
  }

  /* ---------- 설정: 공급처·상품 연결 ---------- */

  function renderSetup() {
    const suppliersBox = $('#ord-suppliers');
    suppliersBox.replaceChildren(...state.suppliers.map((s) => {
      const name = el('input', { value: s.name, ariaLabel: '공급처 이름', placeholder: '공급처 이름', onchange: (e) => updateSupplier(s.id, { name: e.target.value.trim() }) });
      const cutoff = el('input', { value: s.cutoff ?? '', ariaLabel: '발주 마감 시각', placeholder: '마감 예: 14:00', onchange: (e) => updateSupplier(s.id, { cutoff: e.target.value.trim() }) });
      const courier = select(COURIERS.map((c) => [c, c]), s.courier, (v) => updateSupplier(s.id, { courier: v }), '공급처 택배사');
      const remove = button('삭제', async () => {
        if (!(await confirmDialog(`공급처 "${s.name}"와 연결된 상품 규칙을 지울까요?`))) return;
        commit({ ...state, suppliers: state.suppliers.filter((x) => x.id !== s.id), rules: state.rules.filter((r) => r.supplierId !== s.id) }, `공급처 삭제: ${s.name}`);
        renderSetup();
      });
      return el('div', { className: 'ord-row' }, name, cutoff, courier, remove);
    }));
    if (!state.suppliers.length) suppliersBox.append(el('p', { className: 'small muted', textContent: '공급처가 없습니다. 예: 논산 딸기농가, 아쎄따' }));

    const supplierOptions = state.suppliers.map((s) => [s.id, s.name || '(이름 없음)']);
    const rulesBox = $('#ord-rules');
    rulesBox.replaceChildren(...state.rules.map((r) => el('div', { className: 'ord-row' },
      el('input', { value: r.productNo ?? '', ariaLabel: '상품번호', placeholder: '상품번호', onchange: (e) => updateRule(r.id, { productNo: e.target.value.trim() }) }),
      el('input', { value: r.keyword ?? '', ariaLabel: '상품명 키워드', placeholder: '또는 상품명 키워드', onchange: (e) => updateRule(r.id, { keyword: e.target.value.trim() }) }),
      select(supplierOptions, r.supplierId, (v) => updateRule(r.id, { supplierId: v }), '보낼 공급처'),
      select([['direct', '공급처 직송'], ['self', '내가 직접 발송(소분)']], r.shipping, (v) => updateRule(r.id, { shipping: v }), '배송 방법'),
      button('삭제', async () => {
        if (!(await confirmDialog(`상품 연결 "${r.productNo || r.keyword || '(빈 칸)'}"을 지울까요?`))) return;
        commit({ ...state, rules: state.rules.filter((x) => x.id !== r.id) }, '상품 연결 삭제'); renderSetup(); renderPlan();
      }),
    )));
    if (!state.rules.length) rulesBox.append(el('p', { className: 'small muted', textContent: '상품 연결이 없습니다. 쇼핑몰 상품번호(또는 상품명 키워드)마다 공급처를 정해 주세요.' }));
    $('#ord-self-courier').value = state.selfCourier;
    $('#ord-shop').value = state.shopName;
  }

  function updateSupplier(id, patch) {
    commit({ ...state, suppliers: state.suppliers.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    renderSetup();
    renderPlan();
  }

  function updateRule(id, patch) {
    commit({ ...state, rules: state.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
    renderPlan();
  }

  function addRule(patch = {}) {
    if (!state.suppliers.length) {
      setStatus('먼저 공급처를 추가해 주세요.', 'error');
      return;
    }
    commit({ ...state, rules: [...state.rules, { id: newId(), productNo: '', keyword: '', supplierId: state.suppliers[0].id, shipping: 'direct', ...patch }] }, '상품 연결 추가');
    renderSetup();
    renderPlan();
  }

  /* ---------- ① 주문 읽기 ---------- */

  function loadOrders(text, source) {
    const { orders, missing } = toOrders(parseTable(text));
    if (missing.length) {
      setStatus(`주문 표에서 필요한 열을 찾지 못했습니다: ${missing.join(', ')}. 제목 줄까지 함께 복사해 주세요.`, 'error');
      return;
    }
    if (!orders.length) {
      setStatus('읽을 주문이 없습니다.', 'error');
      return;
    }
    commit({ ...state, batch: { at: Date.now(), orders, tracking: {} } }, `주문 ${orders.length}건 읽음 (${source})`);
    $('#ord-paste').value = '';
    renderPlan();
    setStatus(`주문 ${orders.length}건을 읽었습니다. 아래 확인 결과를 보세요.`, 'ok');
  }

  /* ---------- ②③④ 발주 계획 ---------- */

  function renderPlan() {
    const box = $('#ord-plan');
    if (!state.batch) {
      box.replaceChildren(el('p', { className: 'muted', textContent: '아직 읽은 주문이 없습니다.' }));
      $('#ord-tracking-section').hidden = true;
      return;
    }
    plan = planDispatch(state.batch.orders, { rules: state.rules, suppliers: state.suppliers, sentOrderNos: state.sent.map((s) => s.no), now: stamp() });
    const parts = [];
    const summary = `${formatTime(state.batch.at)}에 읽은 주문 ${state.batch.orders.length}건 · 공급처 발주 ${plan.groups.reduce((n, g) => n + g.orders.length, 0)}건 · 직접 발송 ${plan.self.length}건`;
    parts.push(el('p', { className: 'small muted', textContent: summary }));

    if (plan.cancelledAfterSend.length) {
      parts.push(alertBox('danger', `🚨 이미 발주한 주문이 취소·반품·교환되었습니다 (${plan.cancelledAfterSend.length}건). 출고 전이면 공급처에 바로 취소를 알리세요.`, plan.cancelledAfterSend));
    }
    if (plan.unmatched.length) {
      const box2 = alertBox('warn', `⚠️ 공급처가 연결되지 않은 주문 ${plan.unmatched.length}건은 발주하지 않았습니다. 상품을 연결한 뒤 다시 확인하세요.`, plan.unmatched);
      const productNos = [...new Set(plan.unmatched.map((o) => o.productNo).filter(Boolean))];
      if (productNos.length) {
        box2.append(el('div', { className: 'row' }, ...productNos.map((no) => button(`상품번호 ${no} 연결하기`, () => { addRule({ productNo: no }); $('#ord-setup').open = true; $('#ord-setup').scrollIntoView(); }))));
      }
      parts.push(box2);
    }
    if (plan.cancelled.length) parts.push(alertBox('info', `취소·반품·교환 주문 ${plan.cancelled.length}건은 발주에서 뺐습니다.`, plan.cancelled));
    if (plan.addons.length) parts.push(alertBox('warn', `⚠️ 추가상품(옵션 부속품) ${plan.addons.length}건: 본상품과 같은 공급처로 가는 게 맞는지 확인하세요.`, plan.addons));

    plan.groups.forEach((group) => parts.push(groupCard(group)));
    if (plan.self.length) parts.push(selfCard(plan.self));
    if (!plan.groups.length && !plan.self.length) parts.push(el('p', { className: 'muted', textContent: '발주할 주문이 없습니다.' }));

    box.replaceChildren(...parts);
    $('#ord-tracking-section').hidden = !(plan.groups.length || plan.self.length);
    renderTracking();
  }

  function alertBox(kind, text, orders) {
    const list = el('ul', { className: 'small' }, ...orders.slice(0, 20).map((o) => el('li', { textContent: `${o.productOrderNo} · ${o.productName}${o.option ? ` / ${o.option}` : ''} · ${o.receiver} ${o.status || ''} ${o.claimStatus || ''}`.trim() })));
    return el('div', { className: `ord-alert ord-alert--${kind}` }, el('strong', { textContent: text }), list);
  }

  function groupCard(group) {
    const message = buildSupplierMessage(group, { shopName: state.shopName, now: stamp() });
    const area = el('textarea', { rows: 8, readOnly: true, value: message, ariaLabel: `${group.supplier.name} 발주 메시지` });
    const already = group.orders.filter((o) => o.alreadySent).length;
    const stamps = [
      group.pastCutoff ? el('span', { className: 'ord-tag ord-tag--warn', textContent: `마감 ${group.supplier.cutoff} 지남 → 다음 발송일` }) : null,
      already ? el('span', { className: 'ord-tag', textContent: `이미 발주 표시 ${already}건` }) : null,
    ];
    const safeName = (group.supplier.name || '공급처').replace(/[\\/:*?"<>|]/g, '');
    return el('div', { className: 'ord-card' },
      el('h4', { textContent: `${group.supplier.name} · ${group.orders.length}건` }), ...stamps.filter(Boolean),
      area,
      el('div', { className: 'row' },
        button('카톡용 메시지 복사', async () => {
          const ok = await copyText(message);
          if (!ok) area.select();
          setStatus(ok ? `${group.supplier.name} 발주 메시지를 복사했습니다. 카톡에 붙여 넣어 보내세요.` : '자동 복사가 막혀 있습니다. 메시지를 길게 눌러 복사하세요.', ok ? 'ok' : 'error');
        }, 'btn'),
        button('공급처용 엑셀 받기', () => saveXlsx(buildSupplierRows(group), `발주_${safeName}_${fileDate()}.xlsx`, '발주')),
        button('보냄 표시', () => {
          commit(markSent(state, group.orders.map((o) => o.productOrderNo)), `발주 보냄 표시: ${group.supplier.name} ${group.orders.length}건${group.pastCutoff ? ' (마감 지나서 실행됨)' : ''}`, group.pastCutoff ? 'warn' : 'info');
          renderPlan();
          setStatus(`${group.supplier.name} ${group.orders.length}건을 발주 보냄으로 기록했습니다.`, 'ok');
        }),
      ));
  }

  function selfCard(orders) {
    const rows = [['상품주문번호', '상품명', '옵션', '수량', '수취인', '연락처', '우편번호', '주소', '배송메모'],
      ...orders.map((o) => [o.productOrderNo, o.productName, o.option, String(o.quantity), o.receiver, o.phone, o.zip, o.address, o.message])];
    return el('div', { className: 'ord-card ord-card--self' },
      el('h4', { textContent: `내가 직접 발송(소분) · ${orders.length}건` }),
      el('ul', { className: 'small' }, ...orders.map((o) => el('li', { textContent: `${o.productName}${o.option ? ` / ${o.option}` : ''} × ${o.quantity} → ${o.receiver}` }))),
      el('div', { className: 'row' }, button('포장 목록 엑셀 받기', () => saveXlsx(rows, `포장목록_${fileDate()}.xlsx`, '포장'))));
  }

  /* ---------- ⑤ 송장 → 발송처리 엑셀 ---------- */

  function shippableOrders() {
    if (!plan) return [];
    return [...plan.groups.flatMap((g) => g.orders), ...plan.self];
  }

  function courierOf(order) {
    if (plan.self.some((o) => o.productOrderNo === order.productOrderNo)) return state.selfCourier;
    const group = plan.groups.find((g) => g.orders.some((o) => o.productOrderNo === order.productOrderNo));
    return group?.supplier.courier ?? '';
  }

  function renderTracking() {
    if (!state.batch || !plan) return;
    const orders = shippableOrders();
    const table = el('table', { className: 'ord-table' },
      el('thead', {}, el('tr', {}, ...['상품주문번호', '받는 분', '상품', '택배사', '송장번호'].map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...orders.map((o) => {
        const input = el('input', {
          value: state.batch.tracking[o.productOrderNo] ?? '',
          inputMode: 'numeric',
          ariaLabel: `${o.productOrderNo} 송장번호`,
          placeholder: '송장번호',
          onchange: (e) => setTracking(o.productOrderNo, e.target.value.replace(/[^\d]/g, '')),
        });
        return el('tr', {}, el('td', { textContent: o.productOrderNo }), el('td', { textContent: o.receiver }), el('td', { textContent: `${o.productName}${o.option ? ` / ${o.option}` : ''}` }), el('td', { textContent: courierOf(o) }), el('td', {}, input));
      })));
    $('#ord-tracking-table').replaceChildren(table);
    const result = buildShipmentRows(orders, state.batch.tracking, courierOf);
    const summary = $('#ord-tracking-summary');
    summary.textContent = result.summary;
    summary.className = `ord-alert ${result.complete ? 'ord-alert--ok' : 'ord-alert--warn'}`;
    $('#ord-shipment').disabled = result.ready === 0;
  }

  function setTracking(no, value) {
    const tracking = { ...state.batch.tracking };
    if (value) tracking[no] = value;
    else delete tracking[no];
    commit({ ...state, batch: { ...state.batch, tracking } });
    renderTracking();
  }

  function applyReply() {
    const text = $('#ord-reply').value;
    if (!text.trim()) return;
    const { matched, problems } = parseTrackingReply(text, shippableOrders());
    const count = Object.keys(matched).length;
    commit({ ...state, batch: { ...state.batch, tracking: { ...state.batch.tracking, ...matched } } },
      `송장 회신 반영: ${count}건${problems.length ? `, 문제 ${problems.length}건` : ''}`, problems.length ? 'warn' : 'info');
    $('#ord-reply-problems').replaceChildren(...problems.map((p) => el('li', { textContent: p })));
    $('#ord-reply').value = problems.length ? text : '';
    renderTracking();
    setStatus(problems.length ? `송장 ${count}건을 넣었고, ${problems.length}건은 확인이 필요합니다.` : `송장 ${count}건을 넣었습니다.`, problems.length ? 'error' : 'ok');
  }

  async function exportShipment() {
    const result = buildShipmentRows(shippableOrders(), state.batch.tracking, courierOf);
    if (!result.complete && !(await confirmDialog(`${result.summary}. 준비된 ${result.ready}건만 발송처리 엑셀로 받을까요? 빠진 건은 나중에 따로 처리해야 합니다.`))) return;
    await saveXlsx(result.rows, `발송처리_${fileDate()}.xlsx`, '발송처리');
    commit(state, `발송처리 엑셀: ${result.summary}`, result.complete ? 'info' : 'warn');
    setStatus(`발송처리 엑셀을 만들었습니다(${result.summary}). 판매자센터 → 발송처리 → 엑셀 일괄발송에 올린 뒤, 업로드 결과의 실패 건을 꼭 확인하세요.`, result.complete ? 'ok' : 'error');
  }

  /* ---------- 기록 ---------- */

  function renderLog() {
    const list = $('#ord-log');
    if (!list) return;
    list.replaceChildren(...[...state.log].reverse().slice(0, 50).map((entry) => el('li', { className: `ord-log--${entry.level}`, textContent: `${formatTime(entry.at)}  ${entry.text}` })));
  }

  function fileDate() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  }

  /* ---------- 이벤트 ---------- */

  $('#ord-add-supplier').onclick = () => {
    commit({ ...state, suppliers: [...state.suppliers, { id: newId(), name: '', cutoff: '', courier: COURIERS[0] }] }, '공급처 추가');
    renderSetup();
  };
  $('#ord-add-rule').onclick = () => addRule();
  $('#ord-self-courier').replaceChildren(...COURIERS.map((c) => new Option(c, c)));
  $('#ord-self-courier').onchange = (e) => { commit({ ...state, selfCourier: e.target.value }); renderPlan(); };
  $('#ord-shop').onchange = (e) => { commit({ ...state, shopName: e.target.value.trim() || EMPTY_ORDERS_STATE.shopName }); renderPlan(); };
  $('#ord-read').onclick = () => loadOrders($('#ord-paste').value, '붙여넣기');
  $('#ord-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setStatus('엑셀 파일은 바로 읽을 수 없습니다(스마트스토어 엑셀은 비밀번호가 걸려 있음). 엑셀에서 열어 표 전체를 복사해 붙여 넣거나, CSV로 저장해 올려 주세요.', 'error');
    } else {
      loadOrders(await file.text(), file.name);
    }
    e.target.value = '';
  };
  $('#ord-sample').onclick = () => {
    $('#ord-paste').value = SAMPLE;
    setStatus('연습용 가짜 주문을 넣었습니다. "주문 읽기"를 누르세요. 실제 주문은 연습을 끝낸 뒤에 넣으세요.', 'ok');
  };
  $('#ord-apply-reply').onclick = applyReply;
  $('#ord-shipment').onclick = exportShipment;
  $('#ord-clear').onclick = async () => {
    if (!(await confirmDialog('지금 읽은 주문과 송장(고객 이름·주소 포함)을 이 기기에서 지울까요? 공급처·상품 연결·기록은 남습니다.'))) return;
    plan = null;
    commit({ ...state, batch: null }, '주문 데이터 지움');
    renderPlan();
  };
  $('#ord-export-log').onclick = () => {
    const text = state.log.map((l) => `${new Date(l.at).toLocaleString('ko-KR')}\t${l.level}\t${l.text}`).join('\n');
    downloadBlob(new Blob([text || '기록 없음'], { type: 'text/plain' }), `발주기록_${fileDate()}.txt`);
  };

  function render() {
    renderSetup();
    renderPlan();
    renderLog();
    if (!state.suppliers.length) $('#ord-setup').open = true;
  }

  return { render };
}
