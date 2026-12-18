// 화면 도우미: 마크다운 렌더링(DOMPurify로 정제), 상태 표시, 수정 요청 폼, 이미지 축소.

const $ = (selector, root = document) => root.querySelector(selector);

export { $ };

/** AI가 쓴 마크다운을 정제한 HTML로 넣는다. 링크는 새 탭으로 연다. */
export function renderMarkdown(element, markdown) {
  const text = String(markdown ?? '');
  if (!text.trim()) {
    element.replaceChildren();
    return;
  }
  const html = globalThis.marked?.parse(text) ?? '';
  const clean = globalThis.DOMPurify
    ? globalThis.DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input'], FORBID_ATTR: ['style'] })
    : '';
  if (!clean) {
    const pre = document.createElement('pre');
    pre.textContent = text;
    element.replaceChildren(pre);
    return;
  }
  element.innerHTML = clean;
  element.querySelectorAll('a[href]').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
}

export function setStatus(message, kind = 'info') {
  const el = $('#status');
  el.textContent = message;
  el.hidden = !message;
  el.classList.toggle('is-error', kind === 'error');
  el.classList.toggle('is-ok', kind === 'ok');
}

/** 각 단계의 <details data-revise>에 수정 요청 폼을 붙이고, 제출하면 onSubmit(값)을 부른다. */
export function mountRevisionForms(onSubmit) {
  const template = $('#revise-template');
  document.querySelectorAll('details[data-revise]').forEach((details) => {
    const form = template.content.firstElementChild.cloneNode(true);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const value = (name) => String(data.get(name) ?? '');
      onSubmit(details.dataset.revise, {
        keep: [value('keep1'), value('keep2')],
        fixes: [1, 2, 3].map((n) => ({ where: value(`where${n}`), problem: value(`problem${n}`), change: value(`change${n}`) })),
      }, form);
    });
    details.append(form);
  });
}

const MAX_IMAGE_SIDE = 1568;

/** 사진을 최대 1568px로 줄인 JPEG data URL로 바꾼다(API 권장 크기, 저장 용량 절약). */
export function resizeImage(file, maxSide = MAX_IMAGE_SIDE) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error(`${file.name}: 이미지 파일이 아닙니다.`));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; // JPEG는 투명을 못 담아 배경을 뺀 사진이 검게 나오므로 흰 바탕을 깐다
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name}: 이미지를 읽을 수 없습니다.`));
    };
    img.src = url;
  });
}

/** 파일을 그대로 data URL로 읽는다(GIF 애니메이션 보존용). */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`${file.name}: 파일을 읽을 수 없습니다.`));
    reader.readAsDataURL(file);
  });
}

function browserSave(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

let saver = browserSave;

/** 아티팩트처럼 직접 다운로드가 막힌 곳에서는 저장 방법을 바꿔 끼운다. */
export function setSaver(fn) {
  saver = fn;
}

/** @returns {Promise<boolean>} 저장했으면 true */
export async function downloadBlob(blob, filename) {
  return saver(blob, filename);
}

/** 페이지 안 확인 창(아티팩트에서는 window.confirm이 뜨지 않는다). */
export function confirmDialog(message) {
  const dialog = $('#confirm');
  $('#confirm-message').textContent = message;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
