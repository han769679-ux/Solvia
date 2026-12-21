// 자동 진행: 사진·옵션·키워드 표만 받아 ⓪ 키워드 → ① 마진 → ② 썸네일 → ③ 고속 상세 → 정밀 ① 제품 정보까지
// 대표님 화면에서 칸을 하나씩 채운다. 실제 칸에 값을 넣고 버튼을 누르는 방식이라 채워지는 모습이 그대로 보인다.
// 키워드 표가 비면 키워드 단계는 건너뛴다. 정밀은 Claude 비용이 들고 주장 판단이 필요해 제품 정보까지만 채운다.

import { parseOptionLines, autorunErrors, priceSummary, detectOrigin, MAX_AUTORUN_PHOTOS } from './plan.js';
import { $, setStatus, confirmDialog } from '../ui.js';
import { getLine } from '../line.js';

const STEP_MS = 450;
const CHANNELS = { fruit: ['쿠팡', '토스쇼핑'], drone: ['스마트스토어'] };
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

class Stopped extends Error {}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

/** 라벨 글자로 칸 찾기: <label>상품명<input></label> 모양 */
function byLabel(root, ...texts) {
  const label = [...root.querySelectorAll('label')].find((l) => texts.some((t) => l.firstChild?.textContent?.trim().startsWith(t)));
  return label?.querySelector('input, textarea, select') ?? null;
}

const need = (node, what) => {
  if (!node) throw new Error(`"${what}" 칸을 찾지 못했습니다. 화면이 바뀌었을 수 있습니다.`);
  return node;
};

export function createAutorun({ go }) {
  let stopped = false;
  const bar = el('div', { className: 'autorun-bar', hidden: true, role: 'status' });
  const barText = el('span');
  bar.append(barText, el('button', { type: 'button', className: 'btn btn--danger', textContent: '멈추기', onclick: () => { stopped = true; } }));
  document.body.append(bar);

  const say = (text) => { barText.textContent = text; setStatus(`자동 진행 — ${text}`); };
  const check = () => { if (stopped) throw new Stopped(); };

  async function show(node) {
    check();
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    node.classList.add('autorun-focus');
    await sleep(STEP_MS);
    node.classList.remove('autorun-focus');
  }
  async function fill(node, value) {
    check();
    node.value = value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
    await show(node);
  }
  async function press(node) {
    await show(node);
    node.click();
    await sleep(100);
  }
  async function setFiles(input, files) {
    check();
    const transfer = new DataTransfer();
    files.forEach((f) => transfer.items.add(f));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  async function waitFor(fn, what, ms = 120000) {
    const end = Date.now() + ms;
    while (!fn()) {
      check();
      if (Date.now() > end) throw new Error(`${what}을(를) 기다리다 시간이 지났습니다.`);
      await sleep(200);
    }
  }
  const button = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  async function pauseAsk(input, message) {
    if (input.pause && !(await confirmDialog(message))) throw new Stopped();
  }

  async function keywordStage(input) {
    go('keyword');
    say('⓪ 키워드 표를 넣는 중');
    const root = $('#keyword-root');
    await fill(need(root.querySelector('textarea[aria-label="키워드 표 붙여넣기"]'), '키워드 표'), input.keywords);
    const first = root.querySelector('.keyword-title__text');
    if (first) await show(first.closest('.keyword-title'));
    await pauseAsk(input, `⓪ 키워드 끝. 상품명 후보 1: "${first?.textContent ?? '없음'}"\n다음은 ① 마진입니다. 계속할까요?`);
  }

  async function marginStage(input) {
    go('margin');
    say('① 마진 시트를 만드는 중');
    const root = $('#margin-root');
    const channelButton = button(root, input.channel);
    if (channelButton) await press(channelButton);
    if (input.fee) await fill(need(root.querySelector('input[placeholder="예: 10.6"]'), '수수료율'), input.fee);
    await fill(need(root.querySelector('input[aria-label$="이름"]'), '시트 이름'), input.name);
    await press(need(button(root, '생성'), '생성'));
    const rows = () => root.querySelectorAll('tbody tr');
    while (rows().length < input.options.length) await press(need(button(root, '+ 줄 추가'), '줄 추가'));
    while (rows().length > input.options.length) await press(need([...rows()].at(-1).querySelector('button'), '줄 삭제'));
    for (const [i, o] of input.options.entries()) {
      say(`① 마진 — ${o.option} 넣는 중`);
      const cells = rows()[i].querySelectorAll('input');
      await fill(cells[0], `${input.name} ${o.option}`);
      if (o.cost) await fill(cells[1], o.cost);
      if (o.price) await fill(cells[2], o.price);
    }
    await show($('#margin-summary'));
    await pauseAsk(input, `① 마진 끝. ${$('#margin-summary').textContent}\n다음은 ② 썸네일입니다. 계속할까요?`);
  }

  async function thumbStage(input) {
    go('thumb');
    say('② 썸네일에 대표 사진을 넣는 중');
    const root = $('#thumb-root');
    await fill(need(root.querySelector('input[aria-label="상품명(파일 이름에 씀)"]'), '상품명'), input.name);
    await setFiles(need(root.querySelector('input[type=file]'), '사진'), input.photos.slice(0, 1));
    await sleep(800);
    await show(root.querySelector('canvas'));
    await pauseAsk(input, '② 썸네일에 대표 사진을 넣었습니다. 뱃지와 내려받기는 나중에 직접 하세요.\n다음은 ③ 상세페이지(고속)입니다. 계속할까요?');
  }

  async function quickStage(input) {
    document.querySelector('[data-detail-mode="quick"]')?.click();
    say('③ 고속 상세페이지를 채우는 중');
    const root = $('#tmpl-root');
    await fill(need(byLabel(root, '상품명'), '상품명'), input.name);
    if (input.origin) await fill(need(byLabel(root, '산지', '브랜드'), '산지'), input.origin);
    else if (getLine() === 'fruit') say('③ 산지를 상품명에서 찾지 못해 비워 둡니다(원산지는 짐작해서 넣지 않습니다)');
    await fill(need(byLabel(root, '옵션', '구성'), '옵션'), input.options.map((o) => o.option).join(', '));
    while (root.querySelector('.tmpl-photos .btn--danger')) root.querySelector('.tmpl-photos .btn--danger').click();
    say('③ 사진 넣는 중');
    await setFiles(need(root.querySelector('input[type=file][accept="image/*"]'), '사진'), input.photos);
    await waitFor(() => root.querySelectorAll('.tmpl-photos li').length === input.photos.length, '사진');
    await show(root.querySelector('.tmpl-photos'));
    say('③ 상세 이미지 만들기를 누릅니다');
    await press(need(button(root, '상세 이미지 만들기'), '상세 이미지 만들기'));
    await waitFor(() => !$('#status').textContent.includes('이미지를 만드는 중'), '상세 이미지');
    if ($('#status').classList.contains('is-error')) throw new Error($('#status').textContent);
    const made = $('#status').textContent;
    await show(root.querySelector('.slices') ?? root);
    await pauseAsk(input, `③ 고속 끝. ${made}\n다음은 정밀 ① 제품 정보 채우기입니다. 계속할까요?`);
  }

  async function preciseStage(input) {
    document.querySelector('[data-detail-mode="precise"]')?.click();
    document.querySelector('.steps [data-stage="product"]')?.click();
    say('정밀 ① 제품 정보를 채우는 중');
    const form = $('#product-form');
    await fill(form.elements.namedItem('name'), input.name);
    await fill(form.elements.namedItem('volume'), input.options.map((o) => o.option).join(', '));
    const prices = priceSummary(input.options);
    if (prices) await fill(form.elements.namedItem('price'), prices);
    await setFiles($('#photos'), input.photos.slice(0, 5));
    await sleep(800);
    await show(form.elements.namedItem('claim1'));
  }

  async function run(input) {
    stopped = false;
    bar.hidden = false;
    try {
      if (input.keywords.trim()) await keywordStage(input);
      await marginStage(input);
      await thumbStage(input);
      await quickStage(input);
      await preciseStage(input);
      setStatus('자동 진행 끝. 정밀은 제품 정보까지 채웠습니다. 카테고리·주장 3개를 적고 "1단계 근거 찾기"를 누르세요. 고속 상세 이미지는 ③ 고속 화면에서 받을 수 있습니다.', 'ok');
    } catch (error) {
      setStatus(error instanceof Stopped ? '자동 진행을 멈췄습니다. 여기까지 채운 내용은 그대로 남아 있습니다.' : `자동 진행이 멈췄습니다: ${error.message}`, error instanceof Stopped ? 'info' : 'error');
    } finally {
      bar.hidden = true;
    }
  }

  function open() {
    const line = getLine();
    const fruit = line === 'fruit';
    const photos = el('input', { type: 'file', accept: 'image/*', multiple: true });
    const fields = {
      name: el('input', { placeholder: fruit ? '예: 강원 고랭지 사과 선물세트' : '예: FPV 광섬유 키트' }),
      origin: el('input', { placeholder: fruit ? '예: 강원' : '예: 제조사 이름' }),
      options: el('textarea', { rows: 4, placeholder: fruit ? '한 줄에 하나: 옵션 원가 판매가\n12과 27000 42900\n15과 24000 38900' : '한 줄에 하나: 구성 매입가 판매가\n10m 30000 49000' }),
      keywords: el('textarea', { rows: 4, placeholder: '키워드 도구 표를 복사해 붙여 넣기(비우면 키워드 단계는 건너뜀)' }),
      channel: el('select', {}, ...CHANNELS[line].map((c) => el('option', { value: c, textContent: c }))),
      fee: el('input', { inputMode: 'decimal', placeholder: '비우면 마진 화면의 값 그대로' }),
      pause: el('input', { type: 'checkbox', checked: true }),
    };
    const field = (label, node, hint) => el('label', { className: 'field' }, label, node, hint ? el('span', { className: 'small muted', textContent: hint }) : null);
    const errorBox = el('p', { className: 'ord-alert ord-alert--danger', hidden: true });
    const dialog = el('dialog', { className: 'sheet autorun-sheet' });
    const form = el('form', { method: 'dialog', className: 'stack' },
      el('h2', { textContent: '자동 진행' }),
      el('p', { className: 'small muted', textContent: `${fruit ? '과일' : '드론 상품'} 기준으로 ⓪ 키워드 → ① 마진 → ② 썸네일 → ③ 고속 상세 → 정밀 제품 정보까지 화면에서 차례로 채웁니다. 진행 중에도 아래 띠의 [멈추기]로 멈출 수 있습니다.` }),
      field('상품명', fields.name),
      field(fruit ? '산지' : '브랜드·제조사', fields.origin),
      field(fruit ? '옵션·원가·판매가' : '구성·매입가·판매가', fields.options, '엑셀에서 세 칸을 복사해 붙여 넣어도 됩니다. 숫자가 없으면 옵션 이름만 씁니다.'),
      field('키워드 표', fields.keywords),
      el('div', { className: 'grid2' }, field('판매처', fields.channel), field('수수료율(%)', fields.fee)),
      field(`사진 (1~${MAX_AUTORUN_PHOTOS}장, 첫 장이 대표)`, photos),
      el('label', { className: 'check' }, fields.pause, ' 단계마다 멈추고 확인하기'),
      errorBox,
      el('div', { className: 'row' },
        el('button', { type: 'submit', className: 'btn', textContent: '시작' }),
        el('button', { type: 'button', className: 'btn btn--ghost', textContent: '닫기', onclick: () => dialog.close() })));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = {
        name: fields.name.value.trim(), origin: fields.origin.value.trim() || (fruit ? detectOrigin(fields.name.value) : ''), options: parseOptionLines(fields.options.value),
        keywords: fields.keywords.value, channel: fields.channel.value, fee: fields.fee.value.trim(),
        photos: [...photos.files], pause: fields.pause.checked,
      };
      const errors = autorunErrors(input);
      errorBox.hidden = !errors.length;
      errorBox.textContent = errors.join(' ');
      if (errors.length) return;
      dialog.close();
      dialog.remove();
      run(input);
    });
    dialog.addEventListener('close', () => dialog.remove());
    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
  }

  return { open };
}
