// 프로젝트 상태 저장. 브라우저 저장소가 막혀 있어도(사생활 보호 모드 등) 앱은 동작해야 하므로 모든 접근을 try/catch로 감싼다.

const PROJECT_KEY = 'studio.project.v1';
const API_KEY_KEY = 'studio.apiKey';

export const EMPTY_PROJECT = Object.freeze({
  model: 'claude-opus-5-5',
  product: {},
  photos: [],
  messages: [],
  evidence: '',
  chosenEvidence: '',
  conti: '',
  mockup: '',
  shotPhotos: {},
  reviewChecks: {},
  notice: {},
  costUsd: 0,
  stage: 'product',
});

/** 얕은 병합으로 새 상태를 만든다(원본은 바꾸지 않음). */
export function update(project, patch) {
  return { ...project, ...patch };
}

export function loadProject(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PROJECT_KEY);
    if (!raw) return { ...EMPTY_PROJECT };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...EMPTY_PROJECT };
    return { ...EMPTY_PROJECT, ...parsed };
  } catch {
    return { ...EMPTY_PROJECT };
  }
}

/**
 * 저장 결과: 'saved' 전부 저장 / 'partial' 용량이 커서 사진을 빼고 저장 / 'failed' 저장 못 함
 * @returns {'saved' | 'partial' | 'failed'}
 */
export function saveProject(project, storage = globalThis.localStorage) {
  try {
    storage?.setItem(PROJECT_KEY, JSON.stringify(project));
    return 'saved';
  } catch {
    try {
      storage?.setItem(PROJECT_KEY, JSON.stringify({ ...project, photos: [], shotPhotos: {} }));
      return 'partial';
    } catch {
      return 'failed';
    }
  }
}

export function loadApiKey(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(API_KEY_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveApiKey(key, storage = globalThis.localStorage) {
  try {
    if (key) storage?.setItem(API_KEY_KEY, key);
    else storage?.removeItem(API_KEY_KEY);
    return true;
  } catch {
    return false;
  }
}

/** 내보낸 프로젝트 JSON을 검증해서 불러온다. */
export function parseProjectFile(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('프로젝트 파일(JSON)을 읽을 수 없습니다.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.messages ?? [])) {
    throw new Error('상세페이지 스튜디오 프로젝트 파일이 아닙니다.');
  }
  return { ...EMPTY_PROJECT, ...parsed };
}
