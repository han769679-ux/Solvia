import { TYPES } from './types.js';
import { blanks, breakPages, checkAll, fitPhotos, forKordoc, fromEdit, photoSheet, strayNumbers, tidy, toEdit, worklogPages } from './text.js';
import { layout, toPptx, toPreview } from './slides.js';
import { fillTemplate, readChanges, readTemplate } from './clone.js';
import { clonePrompt, fixPrompt, writePrompt } from './prompt.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const KEY = 'report-master';
const PAPER_HELP = '줄 앞 표시가 모양을 정합니다. ■ 장, □ 항목, ○ 내용, - 세부, ※ 참고. 고치면 문서가 바로 바뀝니다.';
const SLIDE_HELP = '■가 슬라이드 한 장입니다. [요지] 그 장의 결론, □ 카드 제목, ○ 내용, ※ 강조 한 줄. 표 첫 칸이 "숫자"면 큰 숫자, "단계"면 절차 그림이 됩니다.';
const PHOTO_W = 1000;
const PHOTO_H = 750;
const SECTION = 'Contents/section0.xml';

let state = { type: 'result', src: '', req: '', fields: {}, docs: {}, editing: false };
try { state = { ...state, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { /* 저장 칸이 막힌 화면에서는 이번 창에서만 기억한다 */ }
const photos = [];
let busy = null;
let current = null;
let desktop = null;

const type = () => TYPES.find(t => t.id === state.type) || TYPES[0];
const MAIN = TYPES.filter(t => !t.sub);
const tabOf = t => t.sub || t.id;
const fields = (t = type()) => ({ ...Object.fromEntries(t.fields.filter(f => f.init).map(f => [f.k, f.init])), ...(state.fields[t.id] || {}) });
const body = (t = type()) => state.docs[t.id] ?? t.blank(fields(t));
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 위와 같음 */ } };
const setState = patch => { state = { ...state, ...patch }; keep(); };
const say = (id, text, kind = '') => { const n = $(id); n.hidden = !text; n.textContent = text; n.className = `status ${kind}`; };

/* 문서 만들기 */
async function makeSlides(t) {
  const pages = layout(body(t), fields(t), photos);
  return { view: toPreview(pages), file: { ext: 'pptx', bytes: await toPptx(PptxGenJS, pages, t.name) } };
}
async function makePaper(t) {
  const hwpx = await makeHwpx();
  const { svg, pageCount } = await Kordoc.renderHwpxToSvg(hwpx.slice(0), { reflow: true, highlights: ['○○'] });
  return { view: [el('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt: `${t.name} 미리보기 ${pageCount}쪽` })], file: { ext: 'hwpx', bytes: hwpx } };
}
async function makeHwpx() {
  const t = type();
  const pics = t.photos ? photos : [];
  const md = t.worklog ? worklogPages(body(t), pics, fields(t)) : forKordoc(body(t)) + photoSheet(pics, /^## /m.test(body(t)));
  const hwpx = await Kordoc.markdownToHwpx(md, { gongmun: t.options(fields(t)) });
  if (!pics.length && !t.worklog) return hwpx;
  const zip = await Kordoc.JSZip.loadAsync(hwpx);
  const section = fitPhotos(await zip.file(SECTION).async('string'));
  zip.file(SECTION, t.worklog ? breakPages(section) : section);
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

/* 견본 그대로: 파일은 이 창에만 두고 저장하지 않는다 */
let tpl = null;
let changes = new Map();
async function makeClone() {
  if (!tpl) return { view: [el('p', { className: 'muted', textContent: '[지난번 파일 고르기]로 견본을 넣고, 이번 내용을 붙여넣은 뒤 [자동 작성]을 누르세요.' })], file: null };
  if (!changes.size) return { view: [el('p', { className: 'muted', textContent: `견본 "${tpl.name}"을 읽었습니다. 글 칸 ${tpl.texts.size}곳, 사진 자리 ${tpl.pictures.length}곳입니다.` })], file: null };
  const rows = [...changes].map(([i, value]) => {
    const input = el('input', { value, ariaLabel: `바꾼 글: ${tpl.texts.get(i) || '빈칸'}` });
    input.oninput = () => { changes.set(i, input.value); clearTimeout(timer); timer = setTimeout(async () => { current = { ext: tpl.kind, bytes: await fillTemplate(tpl, changes, photos) }; showChecks(); }, 350); };
    return el('li', {}, el('span', { className: 'small muted', textContent: `지난번: ${tpl.texts.get(i) || '(빈칸)'}` }), input);
  });
  return { view: [el('p', { textContent: `${changes.size}곳을 바꿨습니다. 틀린 곳은 여기서 고치세요.` }), el('ul', { className: 'changes' }, ...rows)], file: { ext: tpl.kind, bytes: await fillTemplate(tpl, changes, photos) } };
}
function cloneChecks() {
  if (!changes.size) return [];
  const values = [...changes.values()].join('\n');
  const stray = strayNumbers(values, `${state.src}\n${state.req}`);
  const old = tpl.pictures.length - Math.min(photos.length, tpl.pictures.length);
  return [
    old ? el('p', { className: 'status bad', textContent: `그림 ${tpl.pictures.length}곳 중 ${old}곳은 지난번 사진·그래프가 그대로 남아 있습니다. 사진을 순서대로 더 넣거나 파일에서 바꿔 주세요.` }) : '',
    el('p', { textContent: `빈칸(○○) ${blanks(values)}곳.` }),
    stray.length ? el('p', { textContent: `자료에 그대로 없는 숫자: ${stray.join(', ')}. 합계라면 맞게 더했는지 확인하세요.` }) : '',
  ];
}
$('tpl').onchange = async e => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  try {
    tpl = await readTemplate(file);
    changes = new Map();
    $('tpl-name').textContent = file.name;
    say('status', '');
  } catch (err) {
    console.error(err);
    say('status', '견본을 열지 못했습니다. 한글(.hwpx)이나 워드(.docx) 파일인지 확인해 주세요. 옛 .hwp는 한글에서 .hwpx로 저장해 넣어 주세요.', 'bad');
  }
  draw();
};

let drawing = 0;
let timer = 0;
const drawSoon = () => { clearTimeout(timer); timer = setTimeout(draw, 350); };
async function draw() {
  const turn = ++drawing;
  try {
    const { view, file } = await (type().clone ? makeClone : type().slides ? makeSlides : makePaper)(type());
    if (turn !== drawing) return;
    current = file;
    labelSave();
    $('desk').replaceChildren(...view);
    showChecks();
  } catch (e) {
    if (turn !== drawing) return;
    console.error(e);
    current = null;
    $('desk').replaceChildren(el('p', { className: 'muted', textContent: '문서를 만들지 못했습니다. [글 고치기]에서 표의 | 표시가 빠지지 않았는지 확인해 주세요.' }));
  }
}

const issuesOf = (md, t = type()) => checkAll(md, t, t.options(fields(t)).preset, state.docs[t.id] === undefined ? '' : `${state.src}\n${state.req}\n${Object.values(fields(t)).join('\n')}`, Kordoc.gongmunGate);

function showChecks() {
  const box = $('checks');
  if (type().clone) return box.replaceChildren(...cloneChecks());
  const n = blanks(body());
  const empty = n ? el('p', { textContent: `노랗게 표시한 빈칸(○○)이 ${n}곳 있습니다. 아는 내용으로 채워 주세요.` }) : '';
  if (state.docs[type().id] === undefined) return box.replaceChildren(el('p', { className: 'muted', textContent: '글을 넣고 [자동 작성]을 누르면 점검 결과가 나옵니다.' }));
  const list = issuesOf(body());
  const row = i => el('li', { className: i.must ? 'must' : '' }, el('b', { textContent: `${i.must ? '고칠 것' : '살펴볼 것'}: “${i.match}” ` }), `${i.message}${i.suggest ? `. ${i.suggest}` : ''} `, el('span', { className: 'small muted', textContent: `(${i.by})` }));
  return box.replaceChildren(empty, list.length ? el('ul', { className: 'checks' }, ...list.map(row)) : el('p', { textContent: '걸린 표현이 없습니다.' }));
}

/* 화면 */
function showType() {
  const t = type();
  for (const b of $('tabs').children) { const on = b.dataset.id === tabOf(t); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
  const kinds = TYPES.filter(k => tabOf(k) === tabOf(t));
  $('kinds').hidden = kinds.length < 2;
  $('kinds').replaceChildren(...(kinds.length < 2 ? [] : kinds.map(k => {
    const b = el('button', { type: 'button', textContent: k.choice, onclick: () => { setState({ type: k.id }); showType(); } });
    b.setAttribute('aria-pressed', k.id === t.id);
    return b;
  })));
  $('h-write').textContent = t.name;
  $('hint').textContent = t.hint;
  $('photobox').hidden = !t.photos;
  $('clonebox').hidden = !t.clone;
  $('edit').hidden = !!t.clone;
  $('more').querySelector('#fields').hidden = !!t.clone;
  $('fields').replaceChildren(...t.fields.map(f => {
    const input = el('input', { id: `f-${f.k}`, value: fields()[f.k] || '', placeholder: f.ph });
    input.oninput = () => { setState({ fields: { ...state.fields, [t.id]: { ...fields(t), [f.k]: input.value } } }); syncEditor(); drawSoon(); };
    return el('div', {}, el('label', { htmlFor: input.id, textContent: f.label }), input);
  }));
  say('saved', '');
  labelSave();
  $('edit-help').textContent = t.slides ? SLIDE_HELP : PAPER_HELP;
  $('photo-title').textContent = t.clone ? '새 사진(견본의 그림 자리에 차례대로)' : t.worklog ? '사진(농장마다 4장: 농가, 비행 로그, 방역, 방역 차례)' : t.slides ? '현장 사진' : '사진대지';
  syncEditor();
  draw();
}
function labelSave() {
  const app = type().slides ? '파워포인트' : type().clone && tpl?.kind === 'docx' ? '워드' : '한글';
  $('save').textContent = desktop?.fs ? `${app}로 저장하고 열기` : `${app} 파일 저장`;
}
function syncEditor() {
  $('editor').hidden = !state.editing || !!type().clone;
  $('edit').setAttribute('aria-pressed', state.editing);
  $('edit').textContent = state.editing ? '고치기 닫기' : '글 고치기';
  if (document.activeElement !== $('md')) $('md').value = toEdit(body());
}
function showPhotos() {
  $('photos').replaceChildren(...photos.map((p, i) => {
    const cap = el('input', { value: p.caption, placeholder: '일시·장소·내용', ariaLabel: `사진 ${i + 1} 설명` });
    cap.oninput = () => { p.caption = cap.value; drawSoon(); };
    return el('div', {}, el('img', { src: p.url, alt: `사진 ${i + 1}` }), cap, el('button', { className: 'btn btn--ghost', textContent: '빼기', onclick: () => { photos.splice(i, 1); showPhotos(); draw(); } }));
  }));
}

/* 파일 읽기 */
async function readDoc(file) {
  if (/\.(txt|md)$/i.test(file.name)) return file.text();
  const parse = { hwpx: Kordoc.parseHwpx, hwp: Kordoc.parseHwp, docx: Kordoc.parseDocx }[file.name.split('.').pop().toLowerCase()];
  if (!parse) throw new Error('한글, 워드, 텍스트 파일만 읽을 수 있습니다.');
  const r = await parse(await file.arrayBuffer());
  if (!r.success || !r.markdown?.trim()) throw new Error('글을 찾지 못했습니다. 암호가 걸렸거나 그림으로만 된 문서일 수 있습니다.');
  return toEdit(r.markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim());
}
async function readPhoto(file) {
  const bmp = await createImageBitmap(file);
  const c = el('canvas', { width: PHOTO_W, height: PHOTO_H });
  const k = Math.min(PHOTO_W / bmp.width, PHOTO_H / bmp.height);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, PHOTO_W, PHOTO_H);
  g.drawImage(bmp, (PHOTO_W - bmp.width * k) / 2, (PHOTO_H - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
  const cover = el('canvas', { width: 1280, height: 720 });
  const fill = Math.max(1280 / bmp.width, 720 / bmp.height);
  cover.getContext('2d').drawImage(bmp, (1280 - bmp.width * fill) / 2, (720 - bmp.height * fill) / 2, bmp.width * fill, bmp.height * fill);
  return { url: c.toDataURL('image/jpeg', 0.85), wide: cover.toDataURL('image/jpeg', 0.8), caption: '' };
}

/* 자동 작성: 쓰기 → 점검 → 걸린 곳만 한 번 다듬기 */
const ERRORS = { not_granted: 'Claude 사용을 허용해야 자동으로 쓸 수 있습니다. 다시 눌러 허용해 주세요.', rate_limited: '지금은 사용량이 많습니다. 잠시 뒤 다시 눌러 주세요.' };
const ask = text => new Promise(done => {
  const d = $('ask');
  d.querySelector('p').textContent = text;
  d.onclose = () => done(d.returnValue === 'yes');
  for (const b of d.querySelectorAll('button')) b.onclick = () => d.close(b.value);
  d.returnValue = '';
  d.showModal();
});

async function autoWrite() {
  const t = type();
  const { src, req } = state;
  if (!src.trim()) { say('status', '먼저 글을 붙여넣어 주세요.', 'bad'); $('src').focus(); return; }
  if (t.clone && !tpl) { say('status', '먼저 [지난번 파일 고르기]로 견본을 넣어 주세요.', 'bad'); return; }
  if ((t.clone ? changes.size : state.docs[t.id] !== undefined) && !(await ask(`이미 쓴 ${t.name}가 있습니다. 새로 쓰면 고친 내용이 사라집니다.`))) return;
  busy = new AbortController();
  $('write').disabled = true;
  $('stop').hidden = false;
  say('status', 'Claude에 연결하고 있습니다.');
  const call = async (prompt, label) => {
    const r = await sample(prompt, { signal: busy.signal, onText: ({ text }) => say('status', `${label} ${text.length.toLocaleString()}자`) });
    if (r.truncated) throw Object.assign(new Error('truncated'), { code: 'truncated' });
    const md = tidy(r.text);
    if (!md.startsWith('# ')) throw Object.assign(new Error('format'), { code: 'format' });
    return md;
  };
  let sample;
  let md;
  try {
    sample = await window.claude?.use?.('sample');
    if (!sample) throw Object.assign(new Error('no sample'), { code: 'none' });
    if (t.clone) {
      const r = await sample(clonePrompt(tpl.outline, src, req), { signal: busy.signal, onText: ({ text }) => say('status', `바꿀 칸을 고르고 있습니다. ${text.length.toLocaleString()}자`) });
      if (r.truncated) throw Object.assign(new Error('truncated'), { code: 'truncated' });
      const next = readChanges(r.text, tpl.texts);
      if (!next.size) throw Object.assign(new Error('format'), { code: 'format' });
      changes = next;
      say('status', `${changes.size}곳을 바꿨습니다. 숫자와 ○○를 확인한 뒤 저장하세요.`, 'good');
      return;
    }
    md = await call(writePrompt(t, fields(t), src, req), `${t.name}를 쓰고 있습니다.`);
    setState({ docs: { ...state.docs, [t.id]: md } });
    if (type() === t) { syncEditor(); draw(); }
    const must = issuesOf(md, t).filter(i => i.must);
    if (must.length) {
      const fixed = await call(fixPrompt(t, fields(t), src, req, md, must), `점검에서 걸린 ${must.length}곳을 다듬고 있습니다.`);
      if (issuesOf(fixed, t).filter(i => i.must).length < must.length) setState({ docs: { ...state.docs, [t.id]: fixed } });
    }
    say('status', `${t.name}를 완성했습니다. 빈칸(○○)과 숫자를 확인한 뒤 저장하세요.`, 'good');
  } catch (e) {
    console.error(e);
    const why = busy.signal.aborted ? '멈췄습니다.' : ERRORS[e?.code] || { none: '이 화면에서는 자동 작성을 쓸 수 없습니다. Claude에 로그인한 화면에서 열어 주세요. [글 고치기]로 직접 쓰고 저장할 수는 있습니다.', truncated: '글이 너무 길어 중간에 끊겼습니다. 글을 나누어 넣어 주세요.', format: '문서 모양으로 쓰지 못했습니다. 다시 눌러 주세요.' }[e?.code] || '쓰는 중에 연결이 끊겼습니다. 다시 눌러 주세요.';
    say('status', md ? `${why}\n처음 쓴 글은 그대로 남아 있습니다.` : why, 'bad');
  } finally {
    busy = null;
    $('write').disabled = false;
    $('stop').hidden = true;
    if (type() === t) { syncEditor(); draw(); }
  }
}

/* 저장: 설치한 앱은 한글 파일을 바로 쓰고 연다. 웹 화면은 저장 창이 .hwpx를 받지 않아 압축 파일에 담는다 */
const FOLDER = '~/Downloads';

async function saveToDisk(title) {
  const { ext, bytes } = current;
  const { fs, shell, permissions } = desktop;
  if ((await permissions.state('full-access')) === 'denied') await permissions.manage();
  if (!(await fs.exists(FOLDER))) await fs.mkdir(FOLDER, { recursive: true });
  let name = `${title}.${ext}`;
  for (let n = 2; await fs.exists(`${FOLDER}/${name}`); n += 1) name = `${title} (${n}).${ext}`;
  await fs.writeFile(`${FOLDER}/${name}`, new Uint8Array(bytes));
  try {
    await shell.openPath(`${FOLDER}/${name}`);
    say('saved', `다운로드 폴더에 저장하고 열었습니다.\n${name}`, 'good');
  } catch (e) {
    console.error(e);
    say('saved', `다운로드 폴더에 저장했습니다. 자동으로 열리지 않으니 폴더에서 열어 주세요.\n${name}`, 'good');
  }
}

async function saveFromWeb(title, note) {
  const downloads = await window.claude?.use?.('downloads');
  if (!downloads) throw new Error('이 화면에서는 파일을 저장할 수 없습니다. Claude에 로그인한 화면에서 열어 주세요.');
  const { ext, bytes } = current;
  if (ext !== 'hwpx') {
    await downloads.save({ filename: `${title}.${ext}`, data: new Blob([bytes]) });
    say('saved', `저장했습니다. ${title}.${ext}`, 'good');
    return;
  }
  const zip = new Kordoc.JSZip();
  zip.file(`${title}.hwpx`, bytes);
  await downloads.save({ filename: `${title}.zip`, data: await zip.generateAsync({ type: 'blob' }) });
  say('saved', `${title}.zip으로 저장했습니다. 열면 한글 파일이 들어 있습니다.\n${note}`, 'good');
}

async function save() {
  $('save').disabled = true;
  try {
    clearTimeout(timer);
    await draw();
    if (!current) throw new Error('문서를 만들지 못했습니다. 글을 확인해 주세요.');
    const title = type().clone ? `${tpl.name}_새로 작성` : (body().match(/^# (.+)/m)?.[1] || '').replace(/[\\/:*?"<>|○]/g, '').trim().slice(0, 80).replace(/[. ]+$/, '') || type().name;
    if (!desktop?.fs) { await saveFromWeb(title, 'zip 없이 바로 저장하려면 바탕화면 앱으로 설치해 쓰세요.'); return; }
    try {
      await saveToDisk(title);
    } catch (e) {
      console.error(e);
      if (!/^(EPERM|ENOSYS)/.test(e?.message || '')) throw new Error('다운로드 폴더에 저장하지 못했습니다. 디스크 공간을 확인한 뒤 다시 눌러 주세요.');
      await saveFromWeb(title, '컴퓨터 파일 권한을 허용하면 한글 파일로 바로 저장됩니다.');
    }
  } catch (e) {
    console.error(e);
    say('saved', /[가-힣]/.test(e?.message || '') ? e.message : '저장하지 않았습니다. 저장 창에서 허용을 눌러 주세요.', 'bad');
  } finally {
    $('save').disabled = false;
  }
}

/* 연결 */
$('tabs').append(...MAIN.map(t => {
  const b = el('button', { textContent: t.tab || t.name, title: t.hint, onclick: () => { setState({ type: t.id }); showType(); } });
  b.dataset.id = t.id;
  b.setAttribute('role', 'tab');
  return b;
}));
$('tabs').onkeydown = e => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const i = (MAIN.findIndex(t => t.id === tabOf(type())) + step + MAIN.length) % MAIN.length;
  $('tabs').children[i].click();
  $('tabs').children[i].focus();
};
$('src').oninput = () => setState({ src: $('src').value });
$('req').oninput = () => setState({ req: $('req').value });
$('md').oninput = () => { setState({ docs: { ...state.docs, [type().id]: fromEdit($('md').value) } }); drawSoon(); };
$('edit').onclick = () => { setState({ editing: !state.editing }); syncEditor(); if (state.editing) $('md').focus(); };
$('write').onclick = autoWrite;
$('stop').onclick = () => busy?.abort();
$('save').onclick = save;
$('doc').onchange = async e => {
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  say('status', `${file.name}을 읽고 있습니다.`);
  try {
    const text = await readDoc(file);
    setState({ src: [state.src.trim(), text].filter(Boolean).join('\n\n') });
    $('src').value = state.src;
    say('status', `${file.name}의 글을 넣었습니다.`, 'good');
  } catch (err) {
    console.error(err);
    say('status', /[가-힣]/.test(err?.message || '') ? err.message : '파일을 읽지 못했습니다.', 'bad');
  }
};
$('pics').onchange = async e => {
  const files = [...e.target.files];
  e.target.value = '';
  const bad = [];
  for (const f of files) {
    try { photos.push(await readPhoto(f)); } catch (err) { console.error(err); bad.push(f.name); }
  }
  if (bad.length) say('status', `열 수 없는 사진입니다: ${bad.join(', ')}`, 'bad');
  showPhotos();
  draw();
};
function start() {
  $('src').value = state.src;
  $('req').value = state.req;
  showType();
  showPhotos();
}
if (window.Kordoc && window.PptxGenJS) start();
else $('desk').textContent = '문서 도구를 불러오지 못했습니다. 화면을 새로 열어 주세요.';

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ state, photos }));
hot?.ready?.(saved => { if (!saved?.state) return; state = saved.state; photos.splice(0, photos.length, ...(saved.photos || [])); start(); });

/* 바탕화면 앱 */
function drawIcon() {
  const c = el('canvas', { width: 256, height: 256 });
  const g = c.getContext('2d');
  g.fillStyle = '#1b2a41'; g.beginPath(); g.roundRect(8, 8, 240, 240, 52); g.fill();
  g.strokeStyle = '#d4b46a'; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#fff'; g.fillRect(68, 44, 120, 168);
  g.fillStyle = '#1b2a41'; g.fillRect(84, 64, 88, 14);
  g.lineWidth = 6; g.strokeStyle = '#1b2a41'; g.strokeRect(87, 101, 18, 18);
  g.beginPath(); g.arc(96, 146, 10, 0, 7); g.stroke();
  g.fillRect(86, 176, 20, 6);
  for (const y of [107, 143, 176]) g.fillRect(118, y, 54, 6);
  return c.toDataURL('image/png');
}
async function setUpApp() {
  desktop = await window.claude?.use?.('desktop');
  labelSave();
  if (desktop?.app) { await desktop.app.dock.setIcon(drawIcon()); return; }
  if (!desktop?.install) return;
  const btn = $('app');
  const offer = s => {
    if (s === 'opened' || s === 'cancelled') return;
    if (s === 'failed') { btn.textContent = '설치하지 못했습니다. 다시 누르기'; return; }
    const open = s === 'installed' && desktop.install.open;
    btn.hidden = !(open || s === 'available');
    btn.textContent = open ? '설치된 앱 열기' : '바탕화면 앱으로 설치';
    btn.onclick = () => desktop.install[open ? 'open' : 'request']().then(offer, () => offer('failed'));
  };
  offer(await desktop.install.state());
}
setUpApp().catch(console.error);
