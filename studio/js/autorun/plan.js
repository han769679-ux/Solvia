// 자동 진행(순수 함수): 대표님이 넣은 값을 읽고, 시작 전에 고칠 것을 알려 준다.

export const MAX_AUTORUN_PHOTOS = 9;

const toNumber = (s) => Number(String(s).replace(/[,원\s]/g, ''));

/**
 * "옵션 원가 판매가" 줄 → [{ option, cost, price }]. 엑셀 복사(탭)·쉼표 숫자·"원"도 받는다.
 * 숫자가 없는 줄은 옵션 이름만 쓴다(원가·판매가는 빈칸).
 * 예: "12과 27,000 42,900원" → { option: '12과', cost: '27000', price: '42900' }
 */
export function parseOptionLines(text) {
  return String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.+?)[\s\t]+([\d,]+)\s*원?[\s\t]+([\d,]+)\s*원?$/);
    if (!m) return { option: line.replace(/\t+/g, ' '), cost: '', price: '' };
    return { option: m[1].trim(), cost: String(toNumber(m[2])), price: String(toNumber(m[3])) };
  });
}

// 과일 이름에 자주 붙는 산지. 낱말이 다른 뜻으로도 쓰이는 곳(장수·상주·진주·무안·영광 등)은 일부러 뺐다.
const ORIGINS = Object.freeze({
  청송: '경북 청송', 성주: '경북 성주', 영주: '경북 영주', 김천: '경북 김천', 영천: '경북 영천', 안동: '경북 안동', 문경: '경북 문경',
  의성: '경북 의성', 청도: '경북 청도', 경산: '경북 경산', 봉화: '경북 봉화', 밀양: '경남 밀양', 하동: '경남 하동', 거창: '경남 거창',
  산청: '경남 산청', 함양: '경남 함양', 나주: '전남 나주', 담양: '전남 담양', 고흥: '전남 고흥', 해남: '전남 해남', 완도: '전남 완도',
  보성: '전남 보성', 고창: '전북 고창', 충주: '충북 충주', 영동: '충북 영동', 논산: '충남 논산', 예산: '충남 예산', 홍천: '강원 홍천',
  양구: '강원 양구', 평창: '강원 평창', 횡성: '강원 횡성', 양평: '경기 양평',
  제주: '제주', 강원: '강원', 경기: '경기', 충북: '충북', 충남: '충남', 전북: '전북', 전남: '전남', 경북: '경북', 경남: '경남',
});

/**
 * 상품명에 산지가 들어 있으면 찾아 준다(예: "청송 꿀사과 3kg" → "경북 청송"). 없으면 빈 글자.
 * 원산지는 표시 의무가 있어 짐작해서 넣지 않는다 — 상품명에 적힌 지역만 쓴다.
 */
export function detectOrigin(name) {
  const text = String(name ?? '');
  const hits = Object.keys(ORIGINS).map((k) => [text.indexOf(k), k]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);
  return hits.length ? ORIGINS[hits[0][1]] : '';
}

/** 시작 전에 꼭 고칠 것 */
export function autorunErrors({ name, options, photos }) {
  const errors = [];
  if (!String(name ?? '').trim()) errors.push('상품명을 넣어 주세요.');
  if (!(options ?? []).length) errors.push('옵션을 한 줄 이상 넣어 주세요.');
  if (!(photos ?? []).length) errors.push('사진을 1장 이상 골라 주세요.');
  if ((photos ?? []).length > MAX_AUTORUN_PHOTOS) errors.push(`사진은 ${MAX_AUTORUN_PHOTOS}장까지입니다.`);
  (options ?? []).forEach((o) => {
    if (o.cost && o.price && Number(o.price) <= Number(o.cost)) errors.push(`"${o.option}" 판매가가 원가보다 낮거나 같습니다.`);
  });
  return errors;
}

/** 정밀 ① 제품 정보의 판매가 칸에 넣을 글: "12과 42,900원 / 15과 38,900원" */
export function priceSummary(options) {
  return (options ?? []).filter((o) => o.price)
    .map((o) => `${o.option} ${Number(o.price).toLocaleString('ko-KR')}원`).join(' / ');
}
