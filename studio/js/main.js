// 요셉의 사무실: 상세페이지(근거 → 콘티 → 시안 → 이미지), 발주, 견적서·거래명세표를 묶는다.

import {
  buildEvidencePrompt, buildContiPrompt, buildMockupPrompt, buildRevisionPrompt,
  buildReferenceImagePrompt, buildCustomerEyePrompt, findVagueWords,
} from './prompts.js';
import { parseMockupResponse, listShots, buildShotCss, estimateCost } from './parse.js';
import { runTurn, toUserContent, describeError } from './claude.js';
import { createSampleBackend } from './sample-backend.js';
import { createChatResearch } from './chat-research.js';
import { createAutorun } from './autorun/ui.js';
import { createOrdersPanel } from './orders/ui.js';
import { createDocsPanel } from './docs/ui.js';
import { createMarginPanel } from './margin/ui.js';
import { createKeywordPanel } from './keyword/ui.js';
import { createThumbPanel } from './thumb/ui.js';
import { getLine, setLine } from './line.js';
import { MODEL_SETTINGS, DEFAULT_MODEL_SETTING, modelForStep, modelLabel, SONNET } from './models.js';
import { EMPTY_PROJECT, update, loadProject, saveProject, loadApiKey, saveApiKey, parseProjectFile } from './store.js';
import { buildFrameDoc, buildCaptureDoc } from './frame.js';
import { captureDocument } from './capture.js';
import { $, renderMarkdown, setStatus, mountRevisionForms, resizeImage, readFileAsDataUrl, downloadBlob, setSaver, confirmDialog, copyText } from './ui.js';
import { videoToGif, isVideoFile } from './video-gif.js';
import { createReviewPanel } from './review.js';
import { createHomePanel } from './home.js';

const STAGES = ['product', 'evidence', 'conti', 'mockup', 'export'];
const MAX_PHOTOS = 5;
const MAX_GIF_BYTES = 10 * 1024 * 1024;
const PRODUCT_FIELDS = ['category', 'name', 'volume', 'price', 'target', 'claim1', 'claim2', 'claim3', 'attachments'];
const CONTI_FIELDS = ['strength1', 'strength2', 'strength3', 'coreMessage', 'banned', 'mainColor', 'subColor', 'pointColor'];

let project = loadProject();
let busy = false;
let abortController = null;
let reviewPanel = null;
let chatResearch = null;

/** API 키로 직접 부르는 기본 방식(GitHub Pages 등). 아티팩트 안이면 detectBackend가 Claude 계정 방식으로 바꾼다. */
const apiBackend = {
  mode: 'api',
  run: ({ model, messages, userText, images, webSearch, onText, onStatus, signal }) => runTurn({
    apiKey: loadApiKey(), model, messages, userContent: toUserContent(userText, images), webSearch, onText, onStatus, signal,
  }),
};
let backend = apiBackend;
let lastSlices = [];

function commit(patch) {
  project = update(project, patch);
  const result = saveProject(project);
  if (result === 'partial') {
    setStatus('사진·GIF가 커서 브라우저 자동 저장에서는 빠졌습니다. 창을 닫기 전에 ⑤에서 "프로젝트 파일 저장"을 해 두세요.', 'error');
  } else if (result === 'failed') {
    setStatus('브라우저 저장 공간이 부족해 자동 저장하지 못했습니다. ⑤에서 프로젝트 파일로 저장해 두세요.', 'error');
  }
}

/* ---------- 단계 이동 ---------- */

function unlockedStages() {
  return {
    product: true,
    evidence: Boolean(project.evidence),
    conti: Boolean(project.conti),
    mockup: Boolean(project.mockup),
    export: Boolean(project.mockup),
  };
}

function showStage(stage) {
  const unlocked = unlockedStages();
  const target = unlocked[stage] ? stage : 'product';
  document.querySelectorAll('[data-panel]').forEach((panel) => { panel.hidden = panel.dataset.panel !== target; });
  document.querySelectorAll('.steps button').forEach((button) => {
    button.disabled = !unlocked[button.dataset.stage];
    if (button.dataset.stage === target) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  if (project.stage !== target) commit({ stage: target });
  window.scrollTo({ top: 0 });
}

/* ---------- 렌더링 ---------- */

function fillForm(form, values, names) {
  names.forEach((name) => {
    const input = form.elements.namedItem(name);
    if (input && values[name] != null) input.value = values[name];
  });
}

function readForm(form, names) {
  const data = new FormData(form);
  return Object.fromEntries(names.map((name) => [name, String(data.get(name) ?? '').trim()]));
}

function productForPrompt() {
  const p = project.product;
  return {
    ...p,
    claims: [p.claim1, p.claim2, p.claim3],
    strengths: [p.strength1, p.strength2, p.strength3],
  };
}

function renderPhotos() {
  const box = $('#photo-thumbs');
  box.replaceChildren(...project.photos.map((src, i) => {
    const img = document.createElement('img');
    img.src = src;
    img.alt = `제품 사진 ${i + 1}`;
    return img;
  }));
}

function renderMockup() {
  const { html, copy, cuts } = parseMockupResponse(project.mockup);
  renderMarkdown($('#copy-output'), copy);
  renderMarkdown($('#cuts-output'), cuts);
  const frame = $('#preview');
  frame.srcdoc = html
    ? buildFrameDoc(html, { shotCss: buildShotCss(project.shotPhotos) })
    : '<p style="font-family:sans-serif;padding:16px">시안 HTML을 찾지 못했습니다. "시안 고치기"로 HTML을 다시 요청해 주세요.</p>';
  renderShots(listShots(html));
  reviewPanel?.render();
}

function renderShots(shots) {
  const box = $('#shots');
  if (shots.length === 0) {
    box.textContent = '시안에서 촬영 컷 자리(P01, G01…)를 찾지 못했습니다.';
    return;
  }
  box.replaceChildren(...shots.map((shot) => shotRow(shot)));
}

function shotRow(shot) {
  const row = document.createElement('div');
  row.className = 'shot-row';
  const thumb = document.createElement('div');
  thumb.className = 'shot-row__img';
  const photo = project.shotPhotos[shot.id];
  if (photo) thumb.style.backgroundImage = `url("${photo}")`;
  else thumb.textContent = shot.kind === 'gif' ? '🎬' : '📷';

  const body = document.createElement('div');
  const label = document.createElement('div');
  label.className = 'small';
  label.textContent = shot.label || shot.id;
  const actions = document.createElement('div');
  actions.className = 'shot-row__actions';

  const upload = document.createElement('label');
  upload.className = 'btn btn--ghost';
  upload.textContent = shot.kind === 'gif' ? (photo ? 'GIF·영상 바꾸기' : 'GIF·영상 넣기') : photo ? '사진 바꾸기' : '사진 넣기';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = shot.kind === 'gif' ? 'image/gif,image/*,video/*' : 'image/*';
  input.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (shot.kind === 'gif' && isVideoFile(file)) {
        input.disabled = true;
        const { blob } = await videoToGif(file, { onProgress: (n) => setStatus(`영상을 3초 GIF로 바꾸는 중 ${n}%`) });
        const gifUrl = await readFileAsDataUrl(blob);
        setStatus(`영상 가운데 3초를 GIF로 바꿔 넣었습니다(${(blob.size / 1024 / 1024).toFixed(1)}MB).`, 'ok');
        commit({ shotPhotos: { ...project.shotPhotos, [shot.id]: gifUrl } }); // 저장 공간이 모자라면 여기서 안내가 바뀐다
        renderMockup();
        return;
      }
      const isGif = shot.kind === 'gif' && file.type === 'image/gif';
      if (isGif && file.size > MAX_GIF_BYTES) throw new Error('GIF가 10MB를 넘습니다. 스마트스토어에 올리기 전에 용량을 줄여 주세요.');
      const dataUrl = isGif ? await readFileAsDataUrl(file) : await resizeImage(file, 1200);
      commit({ shotPhotos: { ...project.shotPhotos, [shot.id]: dataUrl } });
      renderMockup();
    } catch (error) {
      input.disabled = false;
      input.value = '';
      setStatus(describeError(error), 'error');
    }
  });
  upload.append(input);

  const copyRef = document.createElement('button');
  copyRef.type = 'button';
  copyRef.className = 'btn btn--ghost';
  copyRef.textContent = '레퍼런스 명령문 복사';
  copyRef.addEventListener('click', async () => {
    const text = buildReferenceImagePrompt({
      mainColor: project.product.mainColor,
      subColor: project.product.subColor,
      scenes: [shot.label.replace(/^[📷🎬]?\s*[PG]\d+\s*·?\s*/u, '') || shot.id],
      gif: shot.kind === 'gif',
    });
    const ok = await copyText(text);
    setStatus(ok ? `${shot.id} 레퍼런스 명령문을 복사했습니다. [Scene] 줄은 영어로 바꿔 넣으면 더 정확합니다.` : text, ok ? 'ok' : 'info');
  });

  actions.append(upload, copyRef);
  if (photo) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn--ghost';
    remove.textContent = '지우기';
    remove.addEventListener('click', () => {
      const { [shot.id]: _removed, ...rest } = project.shotPhotos;
      commit({ shotPhotos: rest });
      renderMockup();
    });
    actions.append(remove);
  }
  body.append(label, actions);
  row.append(thumb, body);
  return row;
}

function renderAll() {
  fillForm($('#product-form'), project.product, PRODUCT_FIELDS);
  fillForm($('#conti-form'), project.product, CONTI_FIELDS);
  renderPhotos();
  renderMarkdown($('#evidence-output'), project.evidence);
  $('#chosen-evidence').value = project.chosenEvidence;
  renderMarkdown($('#conti-output'), project.conti);
  if (project.mockup) renderMockup();
  $('#slices').replaceChildren();
  $('#download-all').hidden = true;
  lastSlices = [];
  reviewPanel?.render();
  $('#cost').textContent = `$${project.costUsd.toFixed(2)}`;
  showStage(project.stage);
}

function gifShotPhotos() {
  return Object.fromEntries(Object.entries(project.shotPhotos)
    .filter(([id, url]) => /^G\d{2,3}$/.test(id) && url.startsWith('data:image/gif;base64,')));
}

function emptyPhotoShots() {
  const { html } = parseMockupResponse(project.mockup);
  return listShots(html).filter((shot) => !project.shotPhotos[shot.id]).map((shot) => shot.id);
}

/* ---------- Claude 호출 ---------- */

const STEP_FIELD = { evidence: 'evidence', conti: 'conti', mockup: 'mockup' };
const LATER_FIELDS = { evidence: ['conti', 'mockup'], conti: ['mockup'], mockup: [] };

async function runStep(step, text, { images = [], webSearch = false } = {}) {
  if (busy) return;
  busy = true;
  abortController = new AbortController();
  document.querySelectorAll('main button[type="submit"], #make-mockup, #customer-eye').forEach((b) => { b.disabled = true; });
  const live = $('#live');
  live.hidden = false;
  $('#live-text').textContent = '';
  setStatus('');
  const model = modelForStep(project.model, step);
  const stepName = { evidence: '근거', conti: '콘티', mockup: '시안' }[step];
  $('#live-status').textContent = `${stepName} · ${modelLabel(model)} — 요청을 보내는 중…`;

  try {
    const result = await backend.run({
      model,
      messages: project.messages,
      userText: text,
      images,
      webSearch,
      signal: abortController.signal,
      onStatus: (s) => { $('#live-status').textContent = `${stepName} · ${modelLabel(model)} — ${s}`; },
      onText: (t) => {
        const pre = $('#live-text');
        pre.textContent = t.length > 4000 ? `…${t.slice(-4000)}` : t;
        pre.scrollTop = pre.scrollHeight;
      },
    });
    const cleared = Object.fromEntries(LATER_FIELDS[step].map((f) => [f, '']));
    commit({
      ...cleared,
      messages: result.messages,
      [STEP_FIELD[step]]: result.text,
      ...(step === 'evidence' ? { chosenEvidence: result.text } : {}),
      reviewChecks: {},
      costUsd: project.costUsd + (result.usage ? estimateCost(model, result.usage) : 0),
      stage: step,
    });
    renderAll();
    setStatus(
      result.truncated ? '답이 길어 중간에 끊겼습니다. 수정 요청으로 "이어서 끝까지 써줘"라고 보내 주세요.' : '완료했습니다.',
      result.truncated ? 'error' : 'ok',
    );
  } catch (error) {
    setStatus(describeError(error), 'error');
  } finally {
    busy = false;
    abortController = null;
    live.hidden = true;
    document.querySelectorAll('main button[type="submit"], #make-mockup, #customer-eye').forEach((b) => { b.disabled = false; });
  }
}

/* ---------- 이벤트 ---------- */

function bindSettings() {
  const dialog = $('#settings');
  const select = $('#model');
  select.replaceChildren(...MODEL_SETTINGS.map((m) => new Option(m.label, m.id)));
  $('#open-settings').addEventListener('click', () => {
    $('#api-key').value = loadApiKey();
    select.value = MODEL_SETTINGS.some((m) => m.id === project.model) ? project.model : DEFAULT_MODEL_SETTING;
    dialog.showModal();
  });
  $('#save-settings').addEventListener('click', () => {
    const key = $('#api-key').value.trim();
    if (key && !key.startsWith('sk-ant-')) {
      setStatus('Claude API 키는 sk-ant- 로 시작합니다. 다시 확인해 주세요.', 'error');
      return;
    }
    const saved = saveApiKey(key);
    commit({ model: select.value });
    dialog.close();
    setStatus(saved ? '설정을 저장했습니다.' : '이 브라우저는 저장소를 막고 있어 키를 저장하지 못했습니다.', saved ? 'ok' : 'error');
  });
  $('#clear-key').addEventListener('click', () => {
    saveApiKey('');
    $('#api-key').value = '';
    setStatus('API 키를 지웠습니다.', 'ok');
  });
}

function bindProduct() {
  const form = $('#product-form');
  form.addEventListener('input', () => commit({ product: { ...project.product, ...readForm(form, PRODUCT_FIELDS) } }));
  $('#photos').addEventListener('change', async (event) => {
    const files = [...event.target.files].slice(0, MAX_PHOTOS);
    try {
      const photos = await Promise.all(files.map((f) => resizeImage(f)));
      commit({ photos });
      renderPhotos();
    } catch (error) {
      setStatus(describeError(error), 'error');
    }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const product = { ...project.product, ...readForm(form, PRODUCT_FIELDS) };
    if (!product.name || !product.claim1) {
      setStatus('제품명과 주장 1개 이상은 꼭 적어 주세요.', 'error');
      return;
    }
    if (project.messages.length && !(await confirmDialog('새로 근거를 찾으면 지금까지의 대화(근거·콘티·시안)를 지우고 처음부터 시작합니다. 계속할까요?'))) return;
    commit({ product, messages: [], evidence: '', chosenEvidence: '', conti: '', mockup: '', shotPhotos: {}, reviewChecks: {} });
    if (backend.mode === 'claude' && new FormData(form).get('researchMode') !== 'quick') {
      renderAll();
      chatResearch.open();
      return;
    }
    const webSearch = backend.mode === 'api';
    runStep('evidence', buildEvidencePrompt(productForPrompt(), { webSearch, fruit: getLine() === 'fruit' }), { images: project.photos, webSearch });
  });
}

function bindConti() {
  const form = $('#conti-form');
  form.addEventListener('input', () => commit({ product: { ...project.product, ...readForm(form, CONTI_FIELDS) } }));
  $('#chosen-evidence').addEventListener('input', (e) => commit({ chosenEvidence: e.target.value }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    commit({ product: { ...project.product, ...readForm(form, CONTI_FIELDS) } });
    if (!project.product.coreMessage) {
      setStatus('핵심 소구 1문장을 적어 주세요. 모든 섹션이 이 문장의 근거가 됩니다.', 'error');
      return;
    }
    runStep('conti', buildContiPrompt(productForPrompt(), project.chosenEvidence, { fruit: getLine() === 'fruit' }));
  });
  $('#make-mockup').addEventListener('click', () => runStep('mockup', buildMockupPrompt({ fruit: getLine() === 'fruit', name: project.product.name, photoCount: project.photos.length })));
  $('#customer-eye').addEventListener('click', () => runStep('mockup', buildCustomerEyePrompt({ fruit: getLine() === 'fruit', name: project.product.name })));
}

function bindRevisions() {
  mountRevisionForms(async (step, values, form) => {
    let text;
    try {
      text = buildRevisionPrompt(values);
    } catch (error) {
      setStatus(describeError(error), 'error');
      return;
    }
    const vague = findVagueWords(text);
    if (vague.length && !(await confirmDialog(`"${vague.join('", "')}" 같은 말은 AI가 무엇인지 모릅니다. 구체적으로(크기·위치·색) 바꾸는 걸 권합니다. 그대로 보낼까요?`))) return;
    const later = LATER_FIELDS[step].filter((f) => project[f]);
    if (later.length && !(await confirmDialog('이 단계를 고치면 뒤 단계 결과는 지워지고 다시 만들어야 합니다. 계속할까요?'))) return;
    form.reset();
    runStep(step, `[${step === 'evidence' ? '근거자료' : step === 'conti' ? '콘티' : '시안'} 수정]\n${text}${step === 'mockup' ? '\n결과는 처음과 같은 형식(## 시안 / ```html / ## 카피 원문 / ## 컷리스트)으로 전체를 다시 줘.' : ''}`);
  });
}

function bindMockupAndExport() {
  document.querySelectorAll('[data-width]').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('#preview').style.width = `${chip.dataset.width}px`;
      document.querySelectorAll('[data-width]').forEach((c) => c.classList.toggle('is-on', c === chip));
    });
  });

  $('#capture').addEventListener('click', async () => {
    const { html } = parseMockupResponse(project.mockup);
    if (!html) {
      setStatus('이미지로 만들 시안 HTML이 없습니다.', 'error');
      return;
    }
    const box = $('#slices');
    box.replaceChildren();
    $('#download-all').hidden = true;
    const button = $('#capture');
    button.disabled = true;
    setStatus('이미지를 만드는 중…');
    try {
      const srcdoc = buildCaptureDoc(html, { shotCss: buildShotCss(project.shotPhotos) });
      const images = await captureDocument(srcdoc, {
        gifShots: gifShotPhotos(),
        onProgress: (done, total) => setStatus(`이미지를 만드는 중… ${done}/${total}`),
      });
      lastSlices = images.map((image, i) => ({ ...image, name: `상세_${String(i + 1).padStart(2, '0')}.${image.kind}` }));
      box.replaceChildren(...lastSlices.map((slice, i) => {
        const a = document.createElement('a');
        a.href = slice.dataUrl;
        a.download = slice.name;
        a.addEventListener('click', async (event) => {
          event.preventDefault();
          const blob = await (await fetch(slice.dataUrl)).blob();
          await downloadBlob(blob, slice.name);
        });
        const img = document.createElement('img');
        img.src = slice.dataUrl;
        img.alt = `상세 이미지 ${i + 1}`;
        a.append(img, document.createTextNode(`${slice.name} 받기`));
        return a;
      }));
      $('#download-all').hidden = false;
      setStatus(`${images.length}장을 만들었습니다. 파일 이름 순서대로 스마트스토어 상세설명에 올리세요.`, 'ok');
    } catch (error) {
      setStatus(describeError(error), 'error');
    } finally {
      reviewPanel?.render();
    }
  });

  $('#download-all').addEventListener('click', async () => {
    for (const slice of lastSlices) {
      const blob = await (await fetch(slice.dataUrl)).blob();
      if (!(await downloadBlob(blob, slice.name))) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  });

  $('#download-html').addEventListener('click', () => {
    const { html } = parseMockupResponse(project.mockup);
    if (!html) {
      setStatus('저장할 시안 HTML이 없습니다.', 'error');
      return;
    }
    downloadBlob(new Blob([buildFrameDoc(html, { shotCss: buildShotCss(project.shotPhotos) })], { type: 'text/html' }), `${project.product.name || '상세페이지'}_시안.html`);
  });

  $('#export-project').addEventListener('click', () => {
    downloadBlob(new Blob([JSON.stringify(project)], { type: 'application/json' }), `${project.product.name || '프로젝트'}.studio.json`);
  });

  $('#import-project').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      project = parseProjectFile(await file.text());
      saveProject(project);
      renderAll();
      setStatus('프로젝트를 불러왔습니다.', 'ok');
    } catch (error) {
      setStatus(describeError(error), 'error');
    } finally {
      event.target.value = '';
    }
  });

  $('#new-project').addEventListener('click', async () => {
    if (!(await confirmDialog('지금 프로젝트를 지우고 새로 시작할까요? 필요하면 먼저 프로젝트 파일로 저장하세요.'))) return;
    project = { ...EMPTY_PROJECT, model: project.model };
    saveProject(project);
    $('#product-form').reset();
    $('#conti-form').reset();
    renderAll();
  });
}

/** 아티팩트(claude.ai) 안이면 Claude 계정(sample)과 저장(downloads) 기능으로 바꾼다. */
async function detectBackend() {
  if (typeof window.claude?.use !== 'function') return backend.mode;
  const [sample, downloads] = await Promise.all([
    window.claude.use('sample').catch(() => null),
    window.claude.use('downloads').catch(() => null),
  ]);
  if (downloads) {
    setSaver(async (blob, filename) => {
      try {
        await downloads.save({ filename, data: blob });
        return true;
      } catch (error) {
        if (error?.code !== 'declined') setStatus(`파일을 저장하지 못했습니다(${error?.code ?? '알 수 없음'}).`, 'error');
        return false;
      }
    });
  }
  if (sample) {
    backend = createSampleBackend(sample);
    document.body.classList.add('mode-claude');
    setStatus('Claude 계정으로 실행됩니다. API 키가 필요 없습니다. 처음 실행할 때 Claude 사용 허용 창이 뜹니다.', 'ok');
  }
  return backend.mode;
}

/** 키워드 탭의 후보 만들기: 상세페이지와 같은 연결(계정 또는 API 키)로 묻고, 키를 쓰면 비용을 더한다. */
async function suggestKeywords(userText) {
  const model = SONNET;
  try {
    const result = await backend.run({ model, messages: [], userText, images: [], webSearch: false });
    if (result.usage) commit({ costUsd: project.costUsd + estimateCost(model, result.usage) });
    return result.text;
  } catch (error) {
    throw new Error(describeError(error));
  }
}

const APP_KEY = 'studio.app';
const APPS = ['home', 'keyword', 'margin', 'thumb', 'detail', 'orders', 'docs'];
const appPanels = {};

function showApp(app) {
  const target = APPS.includes(app) ? app : 'home';
  document.body.dataset.app = target;
  document.querySelectorAll('.apps button').forEach((b) => {
    if (b.dataset.app === target) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  try { localStorage.setItem(APP_KEY, target); } catch { /* 저장 못 해도 동작 */ }
  if (target === 'home') {
    appPanels.home ??= createHomePanel({ go: (next) => { showApp(next); window.scrollTo({ top: 0 }); } });
    appPanels.home.render();
  }
  if (target === 'orders') {
    appPanels.orders ??= createOrdersPanel();
    appPanels.orders.render();
  }
  if (target === 'keyword') {
    appPanels.keyword ??= createKeywordPanel({ suggest: suggestKeywords });
    appPanels.keyword.render();
  }
  if (target === 'margin') {
    appPanels.margin ??= createMarginPanel();
    appPanels.margin.render();
  }
  if (target === 'thumb') {
    appPanels.thumb ??= createThumbPanel();
    appPanels.thumb.render();
  }
  if (target === 'docs') {
    appPanels.docs ??= createDocsPanel();
    appPanels.docs.render();
  }
}

function init() {
  bindSettings();
  bindProduct();
  bindConti();
  bindRevisions();
  bindMockupAndExport();
  chatResearch = createChatResearch({
    getProject: () => project,
    productForPrompt,
    onSaved: (prompt, answer) => {
      commit({
        messages: [{ role: 'user', content: prompt }, { role: 'assistant', content: answer }],
        evidence: answer,
        chosenEvidence: answer,
        conti: '',
        mockup: '',
        reviewChecks: {},
        stage: 'evidence',
      });
      renderAll();
      setStatus('근거를 저장했습니다. 약한 주장은 빼고 확정본을 다듬은 뒤 콘티를 만드세요.', 'ok');
    },
  });
  reviewPanel = createReviewPanel({
    getProject: () => project,
    commit,
    getMockupHtml: () => parseMockupResponse(project.mockup).html,
    getEmptyPhotoShots: emptyPhotoShots,
  });
  document.querySelectorAll('.steps button').forEach((b) => b.addEventListener('click', () => showStage(b.dataset.stage)));
  $('#stop').addEventListener('click', () => abortController?.abort());
  window.addEventListener('beforeunload', (event) => { if (busy) event.preventDefault(); });
  renderAll();
  document.querySelectorAll('.apps button').forEach((b) => b.addEventListener('click', () => { showApp(b.dataset.app); window.scrollTo({ top: 0 }); }));
  const showLine = () => {
    document.body.dataset.line = getLine();
    document.querySelectorAll('.line-switch [data-line]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.line === getLine())));
  };
  showLine();
  document.querySelectorAll('.line-switch [data-line]').forEach((b) => b.addEventListener('click', () => {
    setLine(b.dataset.line);
    showLine();
    showApp(document.body.dataset.app);
    reviewPanel?.render();
  }));
  let savedApp = 'home';
  try { savedApp = localStorage.getItem(APP_KEY) ?? 'home'; } catch { /* 기본값 */ }
  showApp(savedApp);
  const autorun = createAutorun({ go: (app) => { showApp(app); window.scrollTo({ top: 0 }); } });
  $('#autorun-open').addEventListener('click', () => autorun.open());
  detectBackend().then((mode) => {
    if (mode === 'api' && !loadApiKey()) setStatus('처음이라면 오른쪽 위 "설정"에서 Claude API 키를 넣어 주세요.');
    if (mode === 'api' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
