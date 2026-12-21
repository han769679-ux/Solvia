// 홈: 매일 여는 첫 화면. 발주 도우미가 이 기기에 저장한 주문 묶음으로 오늘 할 일을 세고, 세 업무로 바로 보낸다.

import { loadOrdersState, formatTime } from './orders/store.js';
import { planDispatch } from './orders/core.js';
import { $ } from './ui.js';

const RECENT_COUNT = 4;
// 색만으로 뜻을 전하지 않도록 경고·오류는 글로도 표시한다.
const LEVEL_LABEL = { warn: '[경고] ', error: '[오류] ' };

/**
 * 오늘 할 일 숫자와 최근 기록. 화면과 분리해 테스트한다.
 * @param {object} state 발주 도우미 저장 상태
 * @returns {{ orders: number, toDispatch: number, toTrack: number, recent: Array<{at:number,text:string,level:string}> }}
 */
export function homeSummary(state) {
  const orders = state.batch?.orders ?? [];
  const tracking = state.batch?.tracking ?? {};
  const plan = planDispatch(orders, {
    rules: state.rules,
    suppliers: state.suppliers,
    sentOrderNos: (state.sent ?? []).map((s) => s.no),
  });
  const shippable = [...plan.groups.flatMap((g) => g.orders), ...plan.self];
  return {
    orders: orders.length,
    toDispatch: plan.groups.flatMap((g) => g.orders).filter((o) => !o.alreadySent).length + plan.unmatched.length,
    toTrack: shippable.filter((o) => !tracking[o.productOrderNo]).length,
    recent: [...(state.log ?? [])].reverse().slice(0, RECENT_COUNT),
  };
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

function todayLine(date = new Date()) {
  return date.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
}

/** @param {{ go: (app: string) => void }} deps */
export function createHomePanel({ go }) {
  $('#home').addEventListener('click', (e) => {
    const target = e.target.closest('[data-go]');
    if (target) go(target.dataset.go);
  });

  function render() {
    const s = homeSummary(loadOrdersState());
    $('#home-date').textContent = todayLine();
    const tasks = [
      ['읽은 주문', s.orders, '발주 도우미에 불러온 주문'],
      ['발주 대기', s.toDispatch, '공급처에 아직 보내지 않은 주문'],
      ['송장 입력 대기', s.toTrack, '송장번호가 아직 없는 주문'],
    ];
    $('#home-tasks').replaceChildren(...tasks.map(([label, n, hint], i) => el('li', {},
      el('button', { type: 'button', className: `home-task${i === 1 && n ? ' is-hot' : ''}` },
        el('span', { className: 'home-task__text' },
          el('span', { className: 'home-task__label', textContent: label }),
          el('span', { className: 'home-task__hint', textContent: hint })),
        el('strong', { className: 'home-task__count', textContent: `${n}건` }),
      ))));
    $('#home-tasks').querySelectorAll('button').forEach((b) => { b.dataset.go = 'orders'; });
    $('#home-recent').replaceChildren(...(s.recent.length
      ? s.recent.map((r) => el('li', { className: `home-recent--${r.level ?? 'info'}` },
        el('span', { textContent: `${LEVEL_LABEL[r.level] ?? ''}${r.text}` }),
        el('time', { className: 'home-muted', textContent: formatTime(r.at) })))
      : [el('li', { className: 'home-muted', textContent: '아직 기록이 없습니다. 발주 도우미에서 주문을 불러오면 여기에 쌓입니다.' })]));
  }

  return { render };
}
