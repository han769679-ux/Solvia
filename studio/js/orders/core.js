// 발주 도우미 핵심 로직(순수 함수). 화면·저장소와 무관해서 node:test로 검증한다.
// 원칙(멀티파이프 명령문 2단계 함정 반영):
//  - 연결 안 된 상품은 발주하지 않고 목록으로 알린다(함정 2)
//  - 마감 지나면 "마감 지남"으로 표시하고 억지로 처리하지 않는다(함정 3)
//  - 취소·반품·교환은 발주에서 빼고, 이미 발주했다면 빨간 경고(함정 4)
//  - 송장은 입력 성공/실패 건수로 판정하고, 하나라도 빠지면 "완료"라고 하지 않는다(함정 5)

/** 쇼핑몰 주문 엑셀의 열 이름 후보(네이버 스마트스토어 기준, 쿠팡 일부 포함) */
export const COLUMN_ALIASES = Object.freeze({
  productOrderNo: ['상품주문번호'],
  orderNo: ['주문번호'],
  status: ['주문상태', '주문 상태'],
  claimStatus: ['클레임상태', '클레임 상태', '취소/반품/교환상태'],
  productNo: ['상품번호', '노출상품ID', '등록상품ID'],
  productName: ['상품명', '노출상품명', '등록상품명'],
  productType: ['상품종류'],
  option: ['옵션정보', '옵션명', '등록옵션명'],
  quantity: ['수량', '구매수(수량)', '구매수'],
  receiver: ['수취인명', '수취인이름', '수령인'],
  phone: ['수취인연락처1', '수취인연락처', '수취인전화번호', '수령인 연락처'],
  phone2: ['수취인연락처2'],
  address: ['통합배송지', '배송지', '수취인 주소', '기본배송지'],
  zip: ['우편번호'],
  message: ['배송메세지', '배송메시지'],
});

const REQUIRED = ['productOrderNo', 'productName', 'quantity', 'receiver', 'address'];
const CANCEL_PATTERN = /취소|반품|교환/;
const TRACKING_PATTERN = /^\d{9,14}$/;

/**
 * 엑셀에서 복사한 표(탭 구분) 또는 CSV 텍스트를 2차원 배열로 바꾼다. 따옴표 안의 줄바꿈·구분자를 처리한다.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseTable(text) {
  const source = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!source.trim()) return [];
  const firstLine = source.slice(0, source.indexOf('\n') === -1 ? undefined : source.indexOf('\n'));
  const delimiter = firstLine.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/**
 * 제목 줄을 찾아 열 위치를 정한다. 엑셀 위쪽에 안내 문구 줄이 있어도 앞 10줄 안에서 찾는다.
 * @returns {{ headerIndex: number, columns: Record<string, number>, missing: string[] }}
 */
export function detectColumns(rows) {
  const limit = Math.min(rows.length, 10);
  let best = { headerIndex: -1, columns: {}, missing: [...REQUIRED] };
  for (let r = 0; r < limit; r += 1) {
    const header = rows[r].map((c) => c.trim());
    const columns = {};
    for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
      const index = header.findIndex((h) => aliases.includes(h));
      if (index !== -1) columns[key] = index;
    }
    const missing = REQUIRED.filter((k) => columns[k] === undefined);
    if (missing.length < best.missing.length) best = { headerIndex: r, columns, missing };
    if (missing.length === 0) break;
  }
  return best;
}

/**
 * 표를 주문 목록으로 바꾼다.
 * @returns {{ orders: object[], missing: string[] }}
 */
export function toOrders(rows) {
  const { headerIndex, columns, missing } = detectColumns(rows);
  if (headerIndex === -1 || missing.length) return { orders: [], missing };
  const get = (row, key) => (columns[key] === undefined ? '' : String(row[columns[key]] ?? '').trim());
  const orders = rows.slice(headerIndex + 1)
    .map((row) => ({
      productOrderNo: get(row, 'productOrderNo'),
      orderNo: get(row, 'orderNo'),
      status: get(row, 'status'),
      claimStatus: get(row, 'claimStatus'),
      productNo: get(row, 'productNo'),
      productName: get(row, 'productName'),
      productType: get(row, 'productType'),
      option: get(row, 'option'),
      quantity: Number.parseInt(get(row, 'quantity').replace(/[^\d]/g, ''), 10) || 0,
      receiver: get(row, 'receiver'),
      phone: get(row, 'phone') || get(row, 'phone2'),
      address: get(row, 'address'),
      zip: get(row, 'zip'),
      message: get(row, 'message'),
    }))
    .filter((o) => o.productOrderNo);
  return { orders, missing: [] };
}

export function isCancelled(order) {
  return CANCEL_PATTERN.test(`${order.status} ${order.claimStatus}`);
}

export function isAddon(order) {
  return order.productType.includes('추가') || /^추가상품/.test(order.option);
}

/**
 * 상품 연결 규칙으로 공급처를 찾는다. 상품번호가 같으면 우선, 없으면 상품명에 키워드가 들어 있는지.
 * @param {object} order
 * @param {{ productNo?: string, keyword?: string, supplierId: string, shipping: 'direct'|'self' }[]} rules
 */
export function matchRule(order, rules) {
  const byNo = rules.find((r) => r.productNo && r.productNo.trim() === order.productNo);
  if (byNo) return byNo;
  const name = `${order.productName} ${order.option}`;
  return rules.find((r) => r.keyword && r.keyword.trim() && name.includes(r.keyword.trim())) ?? null;
}

/** "HH:MM" 마감 시각이 지났는지 */
export function isPastCutoff(cutoff, now = new Date()) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(cutoff ?? '').trim());
  if (!m) return false;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return now.getHours() * 60 + now.getMinutes() > minutes;
}

/**
 * 주문을 발주 묶음으로 나눈다.
 * @param {object[]} orders
 * @param {{ rules: object[], suppliers: object[], sentOrderNos?: string[], now?: Date }} setup
 * @returns {{ groups: object[], self: object[], unmatched: object[], cancelled: object[], cancelledAfterSend: object[], addons: object[] }}
 */
export function planDispatch(orders, { rules = [], suppliers = [], sentOrderNos = [], now = new Date() } = {}) {
  const sent = new Set(sentOrderNos);
  const result = { groups: [], self: [], unmatched: [], cancelled: [], cancelledAfterSend: [], addons: [] };
  const groupMap = new Map();

  for (const order of orders) {
    if (isCancelled(order)) {
      (sent.has(order.productOrderNo) ? result.cancelledAfterSend : result.cancelled).push(order);
      continue;
    }
    const rule = matchRule(order, rules);
    const supplier = rule && suppliers.find((s) => s.id === rule.supplierId);
    if (!rule || !supplier) {
      result.unmatched.push(order);
      continue;
    }
    if (isAddon(order)) result.addons.push({ ...order, supplierName: supplier.name });
    if (rule.shipping === 'self') {
      result.self.push({ ...order, supplierName: supplier.name });
      continue;
    }
    if (!groupMap.has(supplier.id)) {
      groupMap.set(supplier.id, {
        supplier,
        pastCutoff: isPastCutoff(supplier.cutoff, now),
        orders: [],
      });
    }
    groupMap.get(supplier.id).orders.push({ ...order, alreadySent: sent.has(order.productOrderNo) });
  }
  result.groups = [...groupMap.values()];
  return result;
}

function shortDate(now) {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${now.getMonth() + 1}/${now.getDate()}(${days[now.getDay()]})`;
}

/** 공급처에 카톡·문자로 보낼 발주 메시지 */
export function buildSupplierMessage(group, { shopName = '쏠비아', now = new Date() } = {}) {
  const lines = [`[${shopName} 발주] ${shortDate(now)} ${group.orders.length}건`];
  if (group.pastCutoff) lines.push(`※ 오늘 마감(${group.supplier.cutoff}) 이후 발주입니다. 다음 발송일에 보내 주세요.`);
  group.orders.forEach((o, i) => {
    lines.push('');
    lines.push(`${i + 1}) ${o.productName}${o.option ? ` / ${o.option}` : ''} × ${o.quantity}`);
    lines.push(`받는 분: ${o.receiver} ${o.phone}`);
    lines.push(`주소: ${o.zip ? `(${o.zip}) ` : ''}${o.address}`);
    if (o.message) lines.push(`배송메모: ${o.message}`);
    lines.push(`주문번호: ${o.productOrderNo}`);
  });
  lines.push('');
  lines.push('발송 후 송장번호를 "주문번호 송장번호" 형식으로 보내 주세요.');
  return lines.join('\n');
}

/** 공급처용 엑셀 행(제목 포함). 공급처가 송장번호 칸을 채워 돌려줄 수 있게 비워 둔다. */
export function buildSupplierRows(group) {
  return [
    ['상품주문번호', '상품명', '옵션', '수량', '수취인', '연락처', '우편번호', '주소', '배송메모', '택배사', '송장번호'],
    ...group.orders.map((o) => [
      o.productOrderNo, o.productName, o.option, String(o.quantity), o.receiver, o.phone, o.zip, o.address, o.message,
      group.supplier.courier ?? '', '',
    ]),
  ];
}

/**
 * 공급처가 보낸 송장 회신을 읽는다. "주문번호 송장번호" 줄, 또는 엑셀 표(상품주문번호·송장번호 열)를 받는다.
 * 주문번호 대신 받는 분 이름을 쓴 경우, 이름이 한 명에게만 해당하면 연결한다.
 * @returns {{ matched: Record<string, string>, problems: string[] }}
 */
export function parseTrackingReply(text, orders) {
  const matched = {};
  const problems = [];
  const byNo = new Map(orders.map((o) => [o.productOrderNo, o]));
  const rows = parseTable(text);
  const header = rows[0]?.map((c) => c.trim()) ?? [];
  const noCol = header.indexOf('상품주문번호');
  const trCol = header.indexOf('송장번호');
  const pairs = noCol !== -1 && trCol !== -1
    ? rows.slice(1).map((r) => [String(r[noCol] ?? '').trim(), String(r[trCol] ?? '').trim()])
    : String(text ?? '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const parts = line.replace(/[,:：/\t]/g, ' ').split(/\s+/).filter(Boolean);
      const tracking = [...parts].reverse().find((p) => TRACKING_PATTERN.test(p.replace(/-/g, '')));
      const key = parts.find((p) => p !== tracking) ?? '';
      return [key, tracking ? tracking.replace(/-/g, '') : ''];
    });

  for (const [key, rawTracking] of pairs) {
    if (!key && !rawTracking) continue;
    const tracking = rawTracking.replace(/-/g, '');
    if (!TRACKING_PATTERN.test(tracking)) {
      if (key) problems.push(`${key}: 송장번호를 찾지 못했습니다`);
      continue;
    }
    let order = byNo.get(key);
    if (!order) {
      const byName = orders.filter((o) => o.receiver && o.receiver === key);
      if (byName.length === 1) [order] = byName;
      else if (byName.length > 1) { problems.push(`${key}: 같은 이름 주문이 여러 건이라 주문번호가 필요합니다`); continue; }
    }
    if (!order) { problems.push(`${key}: 해당 주문을 찾지 못했습니다`); continue; }
    if (matched[order.productOrderNo] && matched[order.productOrderNo] !== tracking) {
      problems.push(`${order.productOrderNo}: 송장번호가 두 개 들어왔습니다(${matched[order.productOrderNo]}, ${tracking})`);
      continue;
    }
    matched[order.productOrderNo] = tracking;
  }
  return { matched, problems };
}

/** 택배사 이름(스마트스토어 발송처리 엑셀에 쓰는 이름) */
export const COURIERS = Object.freeze(['CJ대한통운', '우체국택배', '한진택배', '롯데택배', '로젠택배', '경동택배', '대신택배', '일양로지스', '합동택배', 'CU 편의점택배', 'GS Postbox 택배']);

/**
 * 스마트스토어 일괄 발송처리 엑셀 행과 판정 결과.
 * @param {object[]} orders 발송할 주문
 * @param {Record<string, string>} tracking 상품주문번호 → 송장번호
 * @param {(order: object) => string} courierOf 주문의 택배사
 */
export function buildShipmentRows(orders, tracking, courierOf) {
  const rows = [['상품주문번호', '배송방법', '택배사', '송장번호']];
  const missing = [];
  for (const order of orders) {
    const number = tracking[order.productOrderNo];
    const courier = courierOf(order);
    if (!number || !courier) { missing.push(order); continue; }
    rows.push([order.productOrderNo, '택배,등기,소포', courier, number]);
  }
  const ready = rows.length - 1;
  return {
    rows,
    ready,
    missing,
    complete: missing.length === 0 && ready > 0,
    summary: missing.length === 0
      ? `송장 ${ready}건 모두 준비됨`
      : `송장 ${ready}건 준비, ${missing.length}건 빠짐 — 완료 아님`,
  };
}
