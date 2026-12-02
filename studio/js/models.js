// 모델 선택: "자동"이면 근거 단계는 Opus(법규 판단·반박 질문), 나머지는 Sonnet(절반 가격).

export const OPUS = 'claude-opus-5-5';
export const SONNET = 'claude-sonnet-5-5';
export const AUTO = 'auto';
export const DEFAULT_MODEL_SETTING = AUTO;

export const MODEL_SETTINGS = Object.freeze([
  { id: AUTO, label: '자동 — 근거는 Opus, 콘티·시안은 Sonnet (추천)' },
  { id: OPUS, label: '항상 Claude Opus 5.5 (품질 우선)' },
  { id: SONNET, label: '항상 Claude Sonnet 5.5 (절반 가격)' },
]);

const LABELS = Object.freeze({ [OPUS]: 'Opus 5.5', [SONNET]: 'Sonnet 5.5' });

/**
 * @param {string} setting 설정값(auto / 모델 ID)
 * @param {'evidence' | 'conti' | 'mockup'} step
 * @returns {string} 이번 요청에 쓸 모델 ID
 */
export function modelForStep(setting, step) {
  if (setting === OPUS || setting === SONNET) return setting;
  return step === 'evidence' ? OPUS : SONNET;
}

export function modelLabel(modelId) {
  return LABELS[modelId] ?? modelId;
}
