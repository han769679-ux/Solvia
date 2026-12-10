// 썸네일 만들기(내 사진으로): 사진을 1000×1000에 맞추고 뱃지를 최대 2개 얹어 PNG로 내려받는다.
// 사진은 이 화면 안에서만 쓰고 저장·전송하지 않는다.

import { SIZE, MAX_BADGES, PRESET_BADGES, DRONE_BADGES, addBadge, customBadgeError, badgeRect, clampCenter, coverRect } from './badges.js';
import { $, setStatus, resizeImage, downloadBlob } from '../ui.js';
import { getLine } from '../line.js';

const FONT_SIZE = 64;
const FONT = `800 ${FONT_SIZE}px Pretendard, 'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif`;
const PHOTO_MAX_SIDE = 2000;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

export function createThumbPanel() {
  const root = $('#thumb-root');
  let photo = null; // HTMLImageElement
  let view = { zoom: 1, ox: 0, oy: 0 };
  let fit = false; // 제품 전체 보이기: 잘라내지 않고 남는 곳은 흰 배경. 드론 상품은 사진을 넣을 때 자동으로 켠다
  const fitBox = el('input', { type: 'checkbox', onchange: (e) => { fit = e.target.checked; draw(); } });
  let badges = [];
  let drag = null;
  let built = false;

  const canvas = el('canvas', { width: SIZE, height: SIZE, className: 'thumb-canvas', ariaLabel: '썸네일 미리보기. 뱃지를 끌어서 옮길 수 있습니다.' });
  canvas.setAttribute('role', 'img');
  const ctx = canvas.getContext('2d');
  const badgeList = el('div', { className: 'row' });
  const presetRow = el('div', { className: 'row thumb-presets', role: 'group', ariaLabel: '뱃지 고르기' });
  const notes = el('ul', { className: 'small thumb-notes' });

  function rectOf(badge) {
    ctx.font = FONT;
    return badgeRect(badge, ctx.measureText(badge.text).width, FONT_SIZE);
  }

  function draw() {
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (photo) {
      const r = coverRect(photo.naturalWidth, photo.naturalHeight, view.zoom, view.ox, view.oy, fit);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(photo, r.x, r.y, r.w, r.h);
    } else {
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = '#5f6573';
      ctx.font = `600 44px Pretendard, 'Noto Sans KR', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('사진을 올리거나 붙여 넣으세요', SIZE / 2, SIZE / 2);
    }
    badges.forEach((b) => {
      const r = rectOf(b);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x, b.y + 4);
      ctx.textBaseline = 'alphabetic';
    });
  }

  function renderBadges() {
    badgeList.replaceChildren(...badges.map((b, i) => el('button', {
      type: 'button', className: 'btn btn--ghost', textContent: `${b.text} 빼기`,
      onclick: () => { badges = badges.filter((_, j) => j !== i); renderBadges(); },
    })));
    presetRow.querySelectorAll('button').forEach((btn) => { btn.disabled = badges.length >= MAX_BADGES; });
    const needs = badges.filter((b) => b.need).map((b) => `"${b.text}": ${b.need}`);
    notes.replaceChildren(...needs.map((t) => el('li', { textContent: t })));
    draw();
  }

  function add(badge) {
    badges = addBadge(badges, badge);
    renderBadges();
  }

  async function loadPhoto(file) {
    try {
      const url = await resizeImage(file, PHOTO_MAX_SIDE);
      const img = new Image();
      img.onload = () => {
        photo = img;
        view = { zoom: 1, ox: 0, oy: 0 };
        fit = getLine() === 'drone';
        fitBox.checked = fit;
        syncSliders();
        draw();
      };
      img.src = url;
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  const point = (e) => {
    const box = canvas.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * SIZE, y: ((e.clientY - box.top) / box.height) * SIZE };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const p = point(e);
    const index = badges.findLastIndex((b) => {
      const r = rectOf(b);
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    });
    if (index === -1) return;
    drag = { index, dx: p.x - badges[index].x, dy: p.y - badges[index].y };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = point(e);
    const b = badges[drag.index];
    const r = rectOf(b);
    const c = clampCenter(p.x - drag.dx, p.y - drag.dy, r.w, r.h);
    badges = badges.map((x, i) => (i === drag.index ? { ...x, ...c } : x));
    draw();
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dragover', (e) => e.preventDefault());
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) loadPhoto(file);
  });
  window.addEventListener('paste', (e) => {
    if (document.body.dataset.app !== 'thumb' || root.hidden) return;
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (file) loadPhoto(file);
  });

  const slider = (label, key, min, max, step) => {
    const input = el('input', {
      type: 'range', min, max, step, value: view[key],
      oninput: (e) => { view = { ...view, [key]: Number(e.target.value) }; draw(); },
    });
    input.dataset.key = key;
    return el('label', { className: 'field' }, label, input);
  };
  const sliders = el('div', { className: 'grid3' }, slider('확대', 'zoom', 1, 3, 0.05), slider('좌우 위치', 'ox', -1, 1, 0.05), slider('위아래 위치', 'oy', -1, 1, 0.05));
  function syncSliders() {
    sliders.querySelectorAll('input').forEach((input) => { input.value = view[input.dataset.key]; });
  }

  const nameInput = el('input', { placeholder: '예: FPV 안테나 / 청송 사과 5kg', ariaLabel: '상품명(파일 이름에 씀)' });
  const customInput = el('input', { placeholder: `직접 입력(${6}자까지)`, ariaLabel: '직접 입력 뱃지', maxLength: 6 });

  function build() {
    root.replaceChildren(
      el('p', { className: 'small muted', textContent: '내 사진에 뱃지를 얹어 1000×1000 썸네일을 만듭니다. 사진은 이 화면에서만 쓰고 어디에도 보내지 않습니다.' }),
      el('p', { className: 'callout small', textContent: '판매처 대표이미지는 글자·뱃지 없는 깨끗한 사진이 검색 노출에 유리할 수 있습니다. 뱃지 넣은 이미지는 추가 이미지로 쓰고, 대표이미지 규정은 각 판매자센터 안내에서 확인하세요.' }),
      el('div', { className: 'thumb-layout' },
        el('div', { className: 'stack' }, canvas, sliders, el('label', { className: 'check' }, fitBox, ' 제품 전체 보이기(잘라내지 않고 남는 곳은 흰 배경) — 드론 상품은 자동으로 켜짐')),
        el('div', { className: 'stack' },
          el('label', { className: 'field' }, '상품명', nameInput),
          el('label', { className: 'btn btn--ghost' }, '사진 고르기', el('input', {
            type: 'file', accept: 'image/*', hidden: true,
            onchange: (e) => { const f = e.target.files?.[0]; if (f) loadPhoto(f); e.target.value = ''; },
          })),
          el('p', { className: 'small muted', textContent: '사진을 미리보기 위로 끌어다 놓거나, 복사해서 Ctrl+V로 붙여 넣어도 됩니다.' }),
          el('h3', { textContent: `뱃지 — 최대 ${MAX_BADGES}개, 미리보기에서 끌어 옮기기` }),
          presetRow,
          el('div', { className: 'row' }, customInput, el('button', {
            type: 'button', className: 'btn btn--ghost', textContent: '넣기',
            onclick: () => {
              const error = customBadgeError(customInput.value);
              if (error) { setStatus(error, 'error'); return; }
              add({ text: customInput.value.trim(), color: '#1b2a41' });
              customInput.value = '';
            },
          })),
          badgeList,
          notes,
          el('button', {
            type: 'button', className: 'btn', textContent: 'PNG 내려받기',
            onclick: () => {
              if (!photo) { setStatus('먼저 사진을 올려 주세요.', 'error'); return; }
              canvas.toBlob((blob) => {
                if (!blob) { setStatus('이미지를 만들지 못했습니다. 다른 사진으로 해 보세요.', 'error'); return; }
                downloadBlob(blob, nameInput.value.trim() ? `${nameInput.value.trim()}_썸네일.png` : '썸네일.png');
              }, 'image/png');
            },
          }))));
    built = true;
  }

  function renderPresets() {
    const presets = getLine() === 'drone' ? DRONE_BADGES : PRESET_BADGES;
    presetRow.replaceChildren(...presets.map((b) => el('button', {
      type: 'button', className: 'chip', textContent: b.text, onclick: () => add(b),
    })));
  }

  function render() {
    if (!built) build();
    renderPresets();
    renderBadges();
  }

  return { render };
}
