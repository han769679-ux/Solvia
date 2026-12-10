// ⑤ 검수 패널 화면: 위험 표현 목록, 검수 체크리스트, 상품정보제공고시 입력.

import {
  textFromHtml, parseBannedList, findRiskyPhrases, REVIEW_CHECKS, allChecked,
  noticeFieldsFor, buildNoticeText, missingNoticeFields,
} from './compliance.js';
import { getLine } from './line.js';
import { $, copyText, setStatus } from './ui.js';

/**
 * @param {object} deps
 * @param {() => object} deps.getProject
 * @param {(patch: object) => void} deps.commit
 * @param {() => string} deps.getMockupHtml
 * @param {() => string[]} deps.getEmptyPhotoShots 실제 사진이 아직 없는 📷 컷 번호
 */
export function createReviewPanel({ getProject, commit, getMockupHtml, getEmptyPhotoShots }) {
  const checksBox = $('#checks');
  const noticeForm = $('#notice-form');

  checksBox.replaceChildren(...REVIEW_CHECKS.map(({ id, label }) => {
    const row = document.createElement('label');
    row.className = 'check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = id;
    input.addEventListener('change', () => {
      commit({ reviewChecks: { ...getProject().reviewChecks, [id]: input.checked } });
      refreshGate();
    });
    row.append(input, document.createTextNode(label));
    return row;
  }));

  let noticeLine = '';
  // 고시 항목은 상품 종류(과일=농수산물, 드론=소형전자)에 따라 다시 그린다
  const buildNoticeForm = () => noticeForm.replaceChildren(...noticeFieldsFor(getLine()).map(({ id, label, placeholder }) => {
    const field = document.createElement('label');
    field.className = 'field';
    const input = document.createElement('input');
    input.name = id;
    input.placeholder = placeholder;
    input.addEventListener('input', () => {
      commit({ notice: { ...getProject().notice, [id]: input.value } });
      refreshNoticeMissing();
    });
    field.append(document.createTextNode(label), input);
    return field;
  }));

  $('#copy-notice').addEventListener('click', async () => {
    const text = buildNoticeText(getProject().notice, getLine());
    const ok = await copyText(text);
    setStatus(ok ? '고시 내용을 복사했습니다. 스마트스토어 등록 화면에 붙여 넣으세요.' : text, ok ? 'ok' : 'info');
  });

  function refreshNoticeMissing() {
    const missing = missingNoticeFields(getProject().notice, getLine()).length;
    $('#notice-missing').textContent = missing ? `빈 항목 ${missing}개` : '모든 항목을 채웠습니다.';
  }

  function refreshGate() {
    $('#capture').disabled = !allChecked(getProject().reviewChecks);
  }

  function renderRisky() {
    const project = getProject();
    const found = findRiskyPhrases(textFromHtml(getMockupHtml()), parseBannedList(project.product.banned));
    const list = $('#risky');
    if (found.length === 0) {
      const li = document.createElement('li');
      li.className = 'risky__ok';
      li.textContent = '자동 검사에서 걸린 표현이 없습니다. 그래도 체크리스트는 직접 확인하세요.';
      list.replaceChildren(li);
      return;
    }
    list.replaceChildren(...found.map(({ word, reason, context }) => {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = word;
      const why = document.createElement('span');
      why.className = 'small muted';
      why.textContent = ` — ${reason}`;
      const ctx = document.createElement('div');
      ctx.className = 'small';
      ctx.textContent = `“…${context}…”`;
      li.append(strong, why, ctx);
      return li;
    }));
  }

  function renderPlaceholderWarning() {
    const empty = getEmptyPhotoShots();
    const warn = $('#placeholder-warn');
    warn.hidden = empty.length === 0;
    warn.textContent = empty.length
      ? `아직 실제 사진이 없는 컷: ${empty.join(', ')} — 이대로 만들면 회색 자리표시가 이미지에 찍힙니다. ④에서 사진을 넣으세요.`
      : '';
  }

  function render() {
    const project = getProject();
    checksBox.querySelectorAll('input').forEach((input) => { input.checked = project.reviewChecks?.[input.name] === true; });
    if (noticeLine !== getLine()) {
      noticeLine = getLine();
      buildNoticeForm();
      $('#notice-title').textContent = `4. 상품정보제공고시 (${noticeLine === 'drone' ? '소형전자 — 드론 상품' : '농수산물 — 과일'})`;
    }
    noticeFieldsFor(noticeLine).forEach(({ id }) => { noticeForm.elements.namedItem(id).value = project.notice?.[id] ?? ''; });
    renderRisky();
    renderPlaceholderWarning();
    refreshNoticeMissing();
    refreshGate();
  }

  return { render };
}
