// 상세페이지 만들기(내 사진 + 템플릿): 입력 → 미리보기 → 860px JPEG 조각 내려받기.
// 사진은 이 화면에서만 쓰고 저장·전송하지 않는다. 글자 입력값만 이 기기 브라우저에 저장한다.

import {
  BASE_COLORS, TEMPLATES, pointsFor, needsFor, MAX_PHOTOS, MAX_SPECS, MAX_NOTICE, MAX_CUSTOM_POINTS, MAX_POINT_LENGTH,
  buildDetailHtml, templateErrors, templateWarnings,
} from './template.js';
import { captureDocument } from '../capture.js';
import { buildCaptureDoc } from '../frame.js';
import { $, setStatus, resizeImage, downloadBlob } from '../ui.js';
import { getLine } from '../line.js';

const STORE_KEY = 'studio.tmpl.v1';
const PHOTO_MAX_SIDE = 1600;
const DEFAULT_FORM = {
  name: '', origin: '', options: '', color: BASE_COLORS[1], template: 'band',
  points: [], customPoints: [], reviewEvent: false, notice: '', cs: '', kc: '', specs: '',
};

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

function loadForm() {
  try {
    return { ...DEFAULT_FORM, ...JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_FORM };
  }
}

export function createTemplatePanel() {
  const root = $('#tmpl-root');
  let form = loadForm();
  let photos = [];
  let builtLine = '';
  let timer = 0;

  const preview = el('iframe', { className: 'tmpl-preview', title: '상세페이지 미리보기' });
  preview.setAttribute('sandbox', ''); // 미리보기 안에서는 아무 스크립트도 실행하지 않는다
  const photoList = el('ol', { className: 'tmpl-photos' });
  const colorRow = el('div', { className: 'row tmpl-colors', role: 'group', ariaLabel: '베이스 컬러' });
  const templateRow = el('div', { className: 'row margin-sheets', role: 'group', ariaLabel: '템플릿' });
  const pointRow = el('div', { className: 'row margin-sheets', role: 'group', ariaLabel: '강조 포인트' });
  const customRow = el('div', { className: 'row' });
  const warnBox = el('div', { className: 'stack' });
  const slices = el('div', { className: 'slices' });

  // 강조 포인트는 지금 상품 종류에 있는 것만 쓴다(과일↔드론을 오가도 섞이지 않게)
  const input = () => ({ ...form, photos, line: getLine(), reviewEvent: getLine() === 'fruit' && form.reviewEvent, points: form.points.filter((p) => pointsFor(getLine()).includes(p)) });

  function update(patch) {
    form = { ...form, ...patch };
    localStorage.setItem(STORE_KEY, JSON.stringify(form));
    renderControls();
    clearTimeout(timer);
    timer = setTimeout(renderPreview, 250);
  }

  function renderPreview() {
    preview.srcdoc = buildDetailHtml(input());
    const needMap = needsFor(getLine());
    const needs = input().points.filter((p) => needMap[p]).map((p) => `"${p}"는 ${needMap[p]} 쓰세요.`);
    const risky = templateWarnings(input()).map((w) => `"${w.word}" — ${w.reason}`);
    warnBox.replaceChildren(
      ...(risky.length ? [el('div', { className: 'ord-alert ord-alert--danger' }, el('strong', { textContent: '광고 규정 위험 표현' }), el('ul', {}, ...risky.map((t) => el('li', { textContent: t }))))] : []),
      ...(needs.length ? [el('div', { className: 'ord-alert ord-alert--warn' }, el('ul', {}, ...needs.map((t) => el('li', { textContent: t }))))] : []),
    );
  }

  const chip = (label, on, onclick, extra = {}) => el('button', {
    type: 'button', className: `chip${on ? ' is-on' : ''}`, textContent: label, onclick, ...extra,
  });

  function renderControls() {
    colorRow.replaceChildren(
      ...BASE_COLORS.map((c) => {
        const b = chip('', form.color === c, () => update({ color: c }), { ariaLabel: `색 ${c}` });
        b.style.background = c;
        b.setAttribute('aria-pressed', String(form.color === c));
        return b;
      }),
      el('label', { className: 'small' }, '직접 고르기 ', el('input', {
        type: 'color', value: form.color, onchange: (e) => update({ color: e.target.value }),
      })),
    );
    templateRow.replaceChildren(...TEMPLATES.map((t) => chip(t.label, form.template === t.id, () => update({ template: t.id }))));
    pointRow.replaceChildren(...pointsFor(getLine()).map((p) => chip(p, form.points.includes(p), () => update({
      points: form.points.includes(p) ? form.points.filter((x) => x !== p) : [...form.points, p],
    }))));
    customRow.replaceChildren(...form.customPoints.map((p, i) => chip(`${p} ✕`, true, () => update({
      customPoints: form.customPoints.filter((_, j) => j !== i),
    }), { ariaLabel: `${p} 빼기` })));
    renderPhotos();
  }

  function movePhoto(i, d) {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const next = [...photos];
    [next[i], next[j]] = [next[j], next[i]];
    photos = next;
    update({});
  }

  function renderPhotos() {
    photoList.replaceChildren(...photos.map((src, i) => el('li', {},
      el('img', { src, alt: i === 0 ? '대표 사진' : `사진 ${i + 1}` }),
      el('span', { className: 'small', textContent: i === 0 ? '대표' : String(i + 1) }),
      el('button', { type: 'button', className: 'btn btn--ghost', textContent: '↑', ariaLabel: `사진 ${i + 1} 앞으로`, disabled: i === 0, onclick: () => movePhoto(i, -1) }),
      el('button', { type: 'button', className: 'btn btn--ghost', textContent: '↓', ariaLabel: `사진 ${i + 1} 뒤로`, disabled: i === photos.length - 1, onclick: () => movePhoto(i, 1) }),
      el('button', { type: 'button', className: 'btn btn--danger', textContent: '빼기', ariaLabel: `사진 ${i + 1} 빼기`, onclick: () => { photos = photos.filter((_, j) => j !== i); update({}); } }),
    )));
  }

  async function addFiles(files) {
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    const room = MAX_PHOTOS - photos.length;
    if (!images.length) return;
    if (room <= 0) { setStatus(`사진은 ${MAX_PHOTOS}장까지입니다.`, 'error'); return; }
    try {
      const added = await Promise.all(images.slice(0, room).map((f) => resizeImage(f, PHOTO_MAX_SIDE)));
      photos = [...photos, ...added];
      update({});
      if (images.length > room) setStatus(`사진은 ${MAX_PHOTOS}장까지라 앞의 ${room}장만 넣었습니다.`, 'error');
    } catch {
      setStatus('사진을 읽지 못했습니다. 다른 사진으로 해 보세요.', 'error');
    }
  }

  async function exportImages() {
    const errors = templateErrors(input());
    if (errors.length) { setStatus(errors.join(' '), 'error'); return; }
    setStatus('이미지를 만드는 중…');
    try {
      const images = await captureDocument(buildCaptureDoc(buildDetailHtml(input())), {
        onProgress: (done, total) => setStatus(`이미지를 만드는 중… ${done}/${total}`),
      });
      const prefix = form.name.trim() ? `${form.name.trim()}_상세` : '상세';
      slices.replaceChildren(...images.map((image, i) => {
        const name = `${prefix}_${String(i + 1).padStart(2, '0')}.${image.kind}`;
        return el('a', {
          href: image.dataUrl, download: name,
          onclick: async (event) => {
            event.preventDefault();
            await downloadBlob(await (await fetch(image.dataUrl)).blob(), name);
          },
        }, el('img', { src: image.dataUrl, alt: `상세 이미지 ${i + 1}` }), `${name} 받기`);
      }));
      setStatus(`${images.length}장을 만들었습니다. 파일 이름 순서대로 상세설명에 올리세요.`, 'ok');
    } catch (error) {
      setStatus(error?.message || '이미지를 만들지 못했습니다.', 'error');
    }
  }

  const text = (label, key, props = {}) => el('label', { className: 'field' }, label, el('input', {
    value: form[key], oninput: (e) => update({ [key]: e.target.value }), ...props,
  }));

  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { e.preventDefault(); addFiles(e.dataTransfer?.files ?? []); });
  document.addEventListener('paste', (e) => {
    if (document.body.dataset.app !== 'thumb' || root.hidden) return;
    const files = [...(e.clipboardData?.files ?? [])];
    if (files.length) { e.preventDefault(); addFiles(files); }
  });

  function build() {
    const drone = getLine() === 'drone';
    const customInput = el('input', { placeholder: `직접 입력(${MAX_POINT_LENGTH}자까지)`, ariaLabel: '직접 입력 강조 포인트', maxLength: MAX_POINT_LENGTH });
    const fileInput = el('input', {
      type: 'file', accept: 'image/*', multiple: true, hidden: true,
      onchange: (e) => { addFiles(e.target.files ?? []); e.target.value = ''; },
    });
    const dropZone = el('label', { className: 'btn btn--ghost' }, `사진 고르기 (1~${MAX_PHOTOS}장, 첫 장이 대표)`, fileInput);

    root.replaceChildren(
      el('p', { className: 'small muted', textContent: '내 사진을 템플릿에 넣어 상세페이지 이미지(가로 860px)를 만듭니다. 사진은 이 화면에서만 쓰고 어디에도 보내지 않습니다.' }),
      el('div', { className: 'thumb-layout' },
        el('div', { className: 'stack' },
          text('상품명', 'name', { placeholder: drone ? '예: FPV 광섬유 키트' : '예: 청송 꿀사과 5kg' }),
          text(drone ? '브랜드·제조사' : '산지', 'origin', { placeholder: drone ? '예: 제조사 이름' : '예: 경북 청송' }),
          text(drone ? '구성(쉼표로 나누기)' : '옵션(쉼표로 나누기)', 'options', { placeholder: drone ? '예: 10m, 50m, 100m' : '예: 3kg, 5kg, 10과' }),
          drone ? text('KC 인증번호(있으면)', 'kc', { placeholder: '예: R-R-xxx-xxxx' }) : null,
          drone ? el('label', { className: 'field' }, `제품 사양 — 엑셀·카탈로그 표를 복사해 그대로 붙여 넣으면 표로 바뀝니다(${MAX_SPECS}줄까지)`, el('textarea', {
            value: form.specs, rows: 6, placeholder: '예:\n주파수: 5.8GHz\n길이: 10m\n커넥터: SMA',
            oninput: (e) => update({ specs: e.target.value }),
          })) : null,
          el('h3', { textContent: '사진' }),
          dropZone,
          el('p', { className: 'small muted', textContent: '이 영역에 끌어다 놓거나 Ctrl+V로 붙여 넣어도 됩니다. 화살표로 순서를 바꿉니다.' }),
          photoList,
          el('h3', { textContent: '베이스 컬러' }), colorRow,
          el('h3', { textContent: '템플릿' }), templateRow,
          el('h3', { textContent: '강조 포인트' }), pointRow,
          el('div', { className: 'row' }, customInput, el('button', {
            type: 'button', className: 'btn btn--ghost', textContent: '추가',
            onclick: () => {
              const value = customInput.value.trim();
              if (!value) return;
              if (form.customPoints.length >= MAX_CUSTOM_POINTS) { setStatus(`직접 입력은 ${MAX_CUSTOM_POINTS}개까지입니다.`, 'error'); return; }
              update({ customPoints: [...form.customPoints, value.slice(0, MAX_POINT_LENGTH)] });
              customInput.value = '';
            },
          })),
          customRow,
          drone ? null : el('label', { className: 'check' }, el('input', {
            type: 'checkbox', checked: form.reviewEvent, onchange: (e) => update({ reviewEvent: e.target.checked }),
          }), ' 리뷰 이벤트 넣기(제목 아래)'),
          text(`안내 메시지(${MAX_NOTICE}자까지)`, 'notice', { maxLength: MAX_NOTICE, placeholder: drone ? '예: 조종기와 함께 쓰는 방법은 설명서를 봐 주세요' : '예: 크기는 조금씩 달라도 맛은 같습니다' }),
          text('CS 연락처(교환·반품 안내에 씀, 이 기기에만 저장)', 'cs', { placeholder: '예: 톡톡 문의' }),
          el('p', { className: 'callout small', textContent: drone
            ? '상품정보제공고시(품명·모델명·KC 인증·제조자·A/S 책임자 등)는 이미지가 아니라 스마트스토어 고시 입력칸에 따로 넣으세요. 조종기·송수신기처럼 전파를 쓰는 기기는 KC 전파인증이 없으면 팔 수 없습니다.'
            : '상품정보제공고시(품목·생산자·원산지 등)는 이미지가 아니라 토스쇼핑·쿠팡의 고시 입력칸에 따로 넣으세요.' }),
          warnBox,
          el('button', { type: 'button', className: 'btn', textContent: '상세 이미지 만들기', onclick: exportImages }),
          slices,
        ),
        el('div', { className: 'stack' }, el('h3', { textContent: '미리보기' }), preview),
      ),
    );
    builtLine = getLine();
  }

  function render() {
    if (builtLine !== getLine()) { build(); renderControls(); renderPreview(); slices.replaceChildren(); }
  }

  return { render };
}
