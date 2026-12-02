// 발주 도우미 저장: 이 기기 브라우저에만 저장한다(고객 이름·주소가 들어 있어 서버나 저장소로 보내지 않음).

const KEY = 'studio.orders.v1';
const MAX_LOG = 300;
const SENT_KEEP_DAYS = 60;
const BATCH_KEEP_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export const EMPTY_ORDERS_STATE = Object.freeze({
  shopName: '쏠비아',
  selfCourier: '우체국택배',
  suppliers: [],
  rules: [],
  sent: [], // [{ no, at }]
  log: [], // [{ at, text, level }]
  batch: null, // { at, orders, tracking }
});

export function loadOrdersState(storage = globalThis.localStorage, now = Date.now()) {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...EMPTY_ORDERS_STATE };
    return prune({ ...EMPTY_ORDERS_STATE, ...parsed }, now);
  } catch {
    return { ...EMPTY_ORDERS_STATE };
  }
}

export function saveOrdersState(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** 오래된 발주 기록과 주문 묶음(개인정보)을 지운다. */
export function prune(state, now = Date.now()) {
  const sent = (state.sent ?? []).filter((s) => now - s.at < SENT_KEEP_DAYS * DAY_MS);
  const batch = state.batch && now - state.batch.at < BATCH_KEEP_DAYS * DAY_MS ? state.batch : null;
  return { ...state, sent, batch, log: (state.log ?? []).slice(-MAX_LOG) };
}

export function addLog(state, text, level = 'info', now = Date.now()) {
  return { ...state, log: [...state.log, { at: now, text, level }].slice(-MAX_LOG) };
}

export function markSent(state, orderNos, now = Date.now()) {
  const known = new Set(state.sent.map((s) => s.no));
  const added = orderNos.filter((no) => !known.has(no)).map((no) => ({ no, at: now }));
  return { ...state, sent: [...state.sent, ...added] };
}

export function newId() {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function formatTime(at) {
  const d = new Date(at);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
