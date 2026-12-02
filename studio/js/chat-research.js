// 아티팩트 모드의 1단계: 웹 검색이 되는 Claude 채팅에서 근거를 찾고, 답변을 붙여 넣어 이어 간다.

import { buildChatResearchPrompt, checkPastedEvidence } from './prompts.js';
import { $, copyText, setStatus } from './ui.js';

const NEW_CHAT_URL = 'https://claude.ai/new';

/**
 * @param {object} deps
 * @param {() => object} deps.getProject
 * @param {() => object} deps.productForPrompt
 * @param {(prompt: string, answer: string) => void} deps.onSaved 붙여 넣은 근거를 프로젝트에 저장
 */
export function createChatResearch({ getProject, productForPrompt, onSaved }) {
  const box = $('#chat-research');
  const pasted = $('#chat-answer');
  let prompt = '';

  $('#chat-open').href = NEW_CHAT_URL;

  $('#chat-copy').addEventListener('click', async () => {
    const ok = await copyText(prompt);
    if (ok) {
      setStatus('명령문을 복사했습니다. Claude 새 채팅에 붙여 넣고 보내세요.', 'ok');
    } else {
      $('#chat-prompt').hidden = false;
      $('#chat-prompt').select();
      setStatus('자동 복사가 막혀 있습니다. 아래 명령문을 길게 눌러 전체 선택 후 복사하세요.', 'error');
    }
  });

  $('#chat-show').addEventListener('click', () => {
    const area = $('#chat-prompt');
    area.hidden = !area.hidden;
  });

  pasted.addEventListener('input', () => {
    try { sessionStorage.setItem('studio.chatAnswer', pasted.value); } catch { /* 임시 보관 실패는 무시 */ }
  });

  $('#chat-save').addEventListener('click', () => {
    const problem = checkPastedEvidence(pasted.value);
    if (problem) {
      setStatus(problem, 'error');
      return;
    }
    onSaved(prompt, pasted.value.trim());
    pasted.value = '';
    try { sessionStorage.removeItem('studio.chatAnswer'); } catch { /* 무시 */ }
    box.hidden = true;
  });

  $('#chat-cancel').addEventListener('click', () => { box.hidden = true; });

  /** 명령문을 만들고 안내 상자를 연다. */
  function open() {
    prompt = buildChatResearchPrompt(productForPrompt(), { photoCount: getProject().photos.length });
    $('#chat-prompt').value = prompt;
    $('#chat-prompt').hidden = true;
    $('#chat-photo-note').hidden = getProject().photos.length === 0;
    try { pasted.value = sessionStorage.getItem('studio.chatAnswer') ?? ''; } catch { pasted.value = ''; }
    box.hidden = false;
    box.scrollIntoView({ block: 'start' });
  }

  return { open };
}
