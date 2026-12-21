// 올리기 전 검수: 위험 표현 검사, 검수 체크리스트, 상품정보제공고시(농수산물) 문구. 모두 순수 함수.

/** 상세페이지에서 자주 문제 되는 표현과 이유(과일·농산물 + 드론 상품) */
export const RISKY_PHRASES = Object.freeze([
  { word: '최저가', reason: '근거 없는 최상급·비교 표현(표시광고법)' },
  { word: '최고', reason: '근거 없는 최상급 표현' },
  { word: '1위', reason: '조사 기관·기간 근거가 없으면 부당 표시' },
  { word: '100%', reason: '검증 자료 없으면 과장' },
  { word: '유기농', reason: '친환경 인증서가 있을 때만(친환경농어업법)' },
  { word: '무농약', reason: '친환경 인증서가 있을 때만(친환경농어업법)' },
  { word: '친환경', reason: '친환경 인증서가 있을 때만(친환경농어업법)' },
  { word: '면역', reason: '질병 예방·효능 오인(식품표시광고법)' },
  { word: '질병', reason: '질병 예방·치료 오인(식품표시광고법)' },
  { word: '예방', reason: '질병 예방 오인(식품표시광고법)' },
  { word: '치료', reason: '질병 치료 오인(식품표시광고법)' },
  { word: '항암', reason: '질병 치료 오인(식품표시광고법)' },
  { word: '혈압', reason: '건강기능식품 오인(식품표시광고법)' },
  { word: '혈당', reason: '건강기능식품 오인(식품표시광고법)' },
  { word: '당뇨', reason: '질병 관련 표현(식품표시광고법)' },
  { word: '다이어트', reason: '체중 감량 효능 오인(식품표시광고법)' },
  { word: '디톡스', reason: '효능 오인(식품표시광고법)' },
  { word: '해독', reason: '효능 오인(식품표시광고법)' },
  { word: '노화', reason: '효능 오인(식품표시광고법)' },
  { word: '특효', reason: '효능 과장' },
  { word: '기적', reason: '과장 표현' },
  { word: '당도 보장', reason: '측정·보상 기준이 없으면 과장' },
  { word: '부작용 없', reason: '안전성 단정 표현' },
  // 드론 상품(무선기기·부품)
  { word: '군용', reason: '군 납품·시험 근거 없으면 과장, 군사용 오인 소지' },
  { word: '재밍', reason: '전파 방해 관련 표현 — 불법 장비 오인 소지(전파법)' },
  { word: '무력화', reason: '군사 연상 문구(드론 상세페이지 기준표)' },
  { word: '타격', reason: '군사 연상 문구(드론 상세페이지 기준표)' },
  { word: '인증 불필요', reason: 'KC 인증 대상 여부를 확인 없이 단정(전파법)' },
  { word: '모든 기종', reason: '호환 목록 근거 없이 단정' },
  { word: '완벽 호환', reason: '호환 목록 근거 없이 단정' },
  { word: '방수', reason: '방수 등급(IP) 시험 자료가 있을 때만' },
  { word: '최장', reason: '근거 없는 최상급 표현' },
  { word: '끊김 없', reason: '시험 근거 없는 단정 표현' },
  { word: '간섭 없', reason: '시험 근거 없는 단정 표현' },
  { word: '무제한', reason: '과장 표현' },
]);

/** HTML에서 화면에 보이는 글자만 뽑는다(script/style 내용 제외). */
export function textFromHtml(html) {
  return String(html ?? '')
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 사용자 금지어 입력("질병 예방·면역, 경쟁사 실명")을 낱말 목록으로 나눈다. */
export function parseBannedList(text) {
  return String(text ?? '')
    .split(/[,，、·\n]/)
    .map((w) => w.replace(/^(예:|예\))/, '').trim())
    .filter((w) => w.length >= 2);
}

/**
 * 위험 표현을 찾아 [{ word, reason, context }]로 돌려준다(같은 낱말은 한 번만).
 * @param {string} text 시안에 보이는 글자
 * @param {string[]} [extraBanned] 사용자가 정한 금지어
 */
export function findRiskyPhrases(text, extraBanned = []) {
  const source = String(text ?? '');
  const rules = [
    ...RISKY_PHRASES,
    ...extraBanned.map((word) => ({ word, reason: '내가 정한 금지어' })),
  ];
  const seen = new Set();
  return rules.flatMap(({ word, reason }) => {
    if (seen.has(word)) return [];
    const index = source.indexOf(word);
    if (index === -1) return [];
    seen.add(word);
    const context = source.slice(Math.max(0, index - 15), index + word.length + 15).trim();
    return [{ word, reason, context }];
  });
}

/** 아직 채우지 않은 자리표시: "[후기 입력]", "[ ]", "(미입력)", "확인 필요" → 찾은 말 목록(중복 없이) */
export function findBlanks(text) {
  const found = String(text ?? '').match(/\[[^\]]{0,20}\]|\(미입력\)|확인 필요/g) ?? [];
  return [...new Set(found)];
}

/** 이미지 저장 전에 모두 체크해야 하는 검수 항목 */
export const REVIEW_CHECKS = Object.freeze([
  { id: 'red', label: '근거표에서 🔴 빨강으로 나온 표현이 시안에 없다' },
  { id: 'efficacy', label: '효능·질병(면역, 다이어트 등) 표현이 없다' },
  { id: 'cert', label: '유기농·무농약·GAP 같은 인증은 인증서가 있는 것만 썼다' },
  { id: 'option', label: '가격·용량·구성이 스마트스토어 판매 옵션과 같다' },
  { id: 'photo', label: '사진은 실제 상품을 찍은 것이다(AI 레퍼런스 이미지 아님)' },
  { id: 'proof', label: '후기·판매량·수상 등은 실제 자료가 있는 것만 썼다' },
]);

export function allChecked(checks) {
  return REVIEW_CHECKS.every(({ id }) => checks?.[id] === true);
}

/** 상품정보제공고시 — 농수산물 항목(과일) */
export const NOTICE_FIELDS = Object.freeze([
  { id: 'volume', label: '포장단위별 내용물의 용량(중량), 수량, 크기', placeholder: '예: 500g × 2팩, 1팩당 15~20과' },
  { id: 'producer', label: '생산자(수입품은 수입자 함께 표기)', placeholder: '예: 홍길동 농가(충남 논산)' },
  { id: 'origin', label: '원산지', placeholder: '예: 국산(충남 논산)' },
  { id: 'date', label: '제조연월일(포장일 또는 생산연도), 유통기한 또는 품질유지기한', placeholder: '예: 수확일 당일 포장, 수령 후 냉장 3일 이내 섭취 권장' },
  { id: 'legal', label: '관련법상 표시사항(유전자변형농산물, 지리적표시 등)', placeholder: '예: 해당 없음' },
  { id: 'composition', label: '상품구성', placeholder: '예: 딸기 500g 2팩, 아이스팩 1개' },
  { id: 'storage', label: '보관방법 또는 취급방법', placeholder: '예: 0~5℃ 냉장 보관, 먹기 직전에 세척' },
  { id: 'caution', label: '소비자안전을 위한 주의사항', placeholder: '예: 알레르기 체질은 섭취에 주의' },
  { id: 'phone', label: '소비자상담 관련 전화번호', placeholder: '예: 010-0000-0000' },
]);

/** 상품정보제공고시 — 소형전자 항목(드론 부품·광섬유 키트·안테나·조종기) */
export const DRONE_NOTICE_FIELDS = Object.freeze([
  { id: 'model', label: '품명 및 모델명', placeholder: '예: 광섬유 FPV 연결 키트 / 모델명 ○○-10K' },
  { id: 'kc', label: 'KC 인증정보(전파법 등 인증 대상일 때)', placeholder: '예: R-R-xxx-xxxx / 대상 아님(근거 확인)' },
  { id: 'power', label: '정격전압, 소비전력', placeholder: '예: DC 5V, 2W' },
  { id: 'released', label: '출시년월', placeholder: '예: 2026년 10월' },
  { id: 'maker', label: '제조자(수입품은 수입자 함께 표기)', placeholder: '예: ○○사 / 수입자 아쎄따' },
  { id: 'country', label: '제조국', placeholder: '예: 대한민국' },
  { id: 'size', label: '크기, 무게', placeholder: '예: 120×80×40mm, 350g' },
  { id: 'spec', label: '주요 사양', placeholder: '예: 케이블 10km, SMA 커넥터' },
  { id: 'warranty', label: '품질보증기준', placeholder: '예: 구매일로부터 1년, 소비자분쟁해결기준에 따름' },
  { id: 'as', label: 'A/S 책임자와 전화번호', placeholder: '예: 아쎄따 A/S 담당 (전화번호)' },
]);

/** 상품 종류별 고시 항목: 'drone' → 소형전자, 그 밖 → 농수산물 */
export const noticeFieldsFor = (line) => (line === 'drone' ? DRONE_NOTICE_FIELDS : NOTICE_FIELDS);

/** 스마트스토어 고시 입력란에 옮겨 적기 좋은 텍스트 */
export function buildNoticeText(values, line = 'fruit') {
  return noticeFieldsFor(line)
    .map(({ id, label }) => `${label}: ${String(values?.[id] ?? '').trim() || '(미입력)'}`)
    .join('\n');
}

export function missingNoticeFields(values, line = 'fruit') {
  return noticeFieldsFor(line).filter(({ id }) => !String(values?.[id] ?? '').trim()).map(({ label }) => label);
}
