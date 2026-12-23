// 「AI 상세페이지 명령문」 1~3단계와 수정 명령문을 입력값으로 채워 주는 순수 함수 모음.
// 화면·네트워크와 무관해서 node:test로 바로 검증한다.

import { FRUIT_EXEMPLAR_HTML } from './fruit-exemplar.js';

export const STEP_KEYS = Object.freeze(['evidence', 'conti', 'mockup']);

const BLANK = '(미입력)';

const orBlank = (value) => {
  const text = String(value ?? '').trim();
  return text === '' ? BLANK : text;
};

const numbered = (items) => {
  const filled = items.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (filled.length === 0) return `1. ${BLANK}`;
  return filled.map((item, i) => `${i + 1}. ${item}`).join('\n');
};

export const SYSTEM_PROMPT = [
  '너는 한국 온라인 쇼핑몰(네이버 스마트스토어) 상세페이지를 기획하는 리서처이자 기획자다.',
  '항상 한국어로 답한다. 표는 마크다운 표로 쓴다.',
  '근거 없는 말, 표시·광고 법규(식품표시광고법, 표시광고법, 친환경농어업법 등)에 걸리는 말은 쓰지 않는다.',
  '사용자가 "이건 아니다"라고 한 것은 다시 꺼내지 않는다.',
  '사용자가 고치라고 하지 않은 곳은 건드리지 않는다.',
].join('\n');

// 과일 손님이 리뷰·불만에서 반복해 따지는 것(2026-12 조사: 한국소비자원 과일 선물세트 조사, 판매처 리뷰, 쿠팡 망고 1위 상세).
// 잘 팔리는 과일 상점은 형용사 대신 이 숫자들을 보여 준다.
export const FRUIT_MUST = Object.freeze([
  '당도: 품종과 브릭스(Brix) 숫자. 평균인지 최소 기준인지, 몇 개를 언제 어떻게 쟀는지 함께. 잰 값이 없으면 지어내지 말고 "당도 측정값 필요"로 표시',
  '크기: "대과·특대과" 같은 말 대신 한 알 무게(g) 범위와 상자당 개수·총중량을 옵션별 표로(옵션 이름과 똑같은 이름으로), 1kg이면 몇 알인지도. 같은 상자 안 크기 차이가 있을 수 있다고 미리 밝히기',
  '실물 먼저: 꾸민 사진 앞에 보정 없이 찍은 실물(손에 든 크기 비교·선별장·실제 포장 재질) 사진 칸을 두기',
  '신선도: 수확 시기(또는 수확일), 수확 뒤 발송까지 걸리는 날, 저장 사과인지 햇사과인지',
  '식감·맛: "아삭·꿀·달다"는 어떤 기준인지. 품종 특성(산미 정도·단단함)을 솔직하게, 기대와 다를 수 있는 점도',
  '받았을 때: 포장 방식(난좌·개별 포장), 멍·상처·무름이 있을 때 받은 뒤 몇 시간 안에 어떤 사진(송장 보이는 상자·문제 부분·상자 안 전체)을 보내면 어떻게 해 주는지(재발송·부분 환불), 교환이 안 되는 경우(단순 변심·상온 보관 변질)를 상세 위쪽에. "맛없으면 환불" 같은 약속은 농가와 합의된 경우에만, 조건(기간·방법)과 함께',
  '선물: 받는 분 이름으로 보내기, 가격표 빼기, 쇼핑백·메시지 카드 여부',
  '믿음: 실제 구매 후기 사진(크기 고른지·멍 없는지가 보이게), 산지·농가 실사진. 연출·AI 사진은 연출이라고 표시',
  '발송: 첫 화면 가까이에 "오후 ○시 전 결제 시 당일 출고"처럼 마감 시간과 늦어질 수 있는 경우를 띠로',
  '오해 막기: 하자가 아닌 자연 현상(사과 = 꿀·과점·꼭지 주변 녹·껍질의 자연 왁스 등)을 그림과 함께 미리 설명해 반품을 줄이기. 실제 하자와는 분명히 나누기',
  '먹기 좋은 때: 바로 먹을 때와 며칠 둔 뒤의 맛 차이, 언제가 가장 맛있는지, 보관 기간',
  '자주 묻는 질문: "사진과 달라요", "크기가 제각각이에요", "교환·반품은?"을 고객센터 안내 앞에 질문·답으로',
  '상품 정보: 고시 항목(품목·원산지·생산자·중량·수량·수확 시기·보관)을 "상세페이지 참조"로 넘기지 말고 실제 값 표로. 농가 직송이면 받는 분 정보가 농가·택배사로 전달된다는 안내도',
  '말 조심: "명품·최상급·초고당도·TV 방영"처럼 근거 없는 꾸밈말, 모든 옵션 "품절임박" 같은 가짜 마감은 쓰지 않기. 숫자와 사진으로 보여 주기',
  '쿠팡 리뷰 평가 칸(신선도·맛 만족도·외형)에 각각 답하는 섹션이 있는지 마지막에 점검',
]);

// 과일마다 손님이 가장 걱정하는 것 하나. 첫 화면 바로 다음에 가장 크게 보여 줄 '핵심 칸'이 된다. 위에서부터 먼저 맞는 것을 쓴다.
export const FRUIT_KEY = Object.freeze([
  [/꿀(?!\s*(사과|배|귤|참외|수박|고구마|자두|포도|복숭아|딸기))|벌꿀/, '진짜 꿀인지: 밀원(아카시아·야생화 등)·천연꿀/사양꿀 구분·탄소동위원소비 검사값. 굳는 것(결정)은 자연 현상이라는 설명'],
  [/샤인|포도/, '알이 고른지와 싱싱한지: 송이 무게·송이 수·줄기 색, 알 떨어짐이 있을 때 처리'],
  [/사과/, '크기가 고른지: 무게별 한 알 g와 상자당 개수, 멍이 났을 때 처리'],
  [/딸기/, '무르지 않고 오는지: 수확한 날과 출고 시각, 포장 방법, 무름이 있을 때 처리'],
  [/복숭아|자두|살구/, '딱딱한지 물렁한지: 품종의 식감과 받은 뒤 며칠째 먹으면 좋은지, 눌림이 있을 때 처리'],
  [/망고|바나나|키위|아보카도|멜론/, '언제 먹어야 하는지: 받은 날부터 익는 순서(색·향·눌러 본 느낌)와 익힌 뒤 보관'],
  [/귤|한라봉|천혜향|레드향|오렌지|감귤/, '신맛과 당도: 브릭스와 잰 방법, 후숙에 따른 맛 차이, 껍질 흠은 맛과 관계없다는 설명'],
  [/수박|참외/, '깨지지 않고 오는지와 당도: 한 통 무게, 포장 방법, 파손 때 처리'],
  [/감|곶감/, '떫지 않은지: 단감·홍시·대봉 구분과 익히는 방법, 먹기 좋은 때'],
  [/배/, '한 알 크기와 상처: 한 알 g와 상자당 개수, 배송 중 눌림 처리'],
]);
export function fruitKey(name) {
  return FRUIT_KEY.find(([re]) => re.test(String(name ?? '')))?.[1]
    ?? '크기·신선도·받았을 때 상태 가운데 나쁜 후기에 가장 많이 나오는 것 하나';
}
const keyBlock = (name) => [
  `[핵심 칸] 첫 화면 바로 다음 섹션은 손님이 가장 걱정하는 것 하나를 가장 크게 답한다: ${fruitKey(name)}.`,
  ' 글로 늘어놓지 말고 눈으로 비교되게(크기 차례 막대, 날짜 순서, 맞음·아님 두 칸 가운데 하나). 근거에 없는 값은 "농가 확인 필요".',
];

const fruitBlock = (title) => [title, ...FRUIT_MUST.map((m, i) => `${i + 1}. ${m}`)];

/** 1단계 — 근거 명령문 */
export function buildEvidencePrompt(product, { webSearch = true, fruit = false } = {}) {
  const p = product ?? {};
  const lines = [
    `[역할] 너는 ${orBlank(p.category)} 상세페이지를 기획하는 리서처야. 지금은 상세페이지를 만들지 말고 근거자료만 만든다.`,
    `[제품] ${orBlank(p.name)} / ${orBlank(p.volume)} / ${orBlank(p.price)}`,
    `[타깃] ${orBlank(p.target)}`,
    '[내가 하고 싶은 주장]',
    numbered(p.claims ?? []),
    `[첨부] 제품 사진, 성적서·인증서, 원재료표, 경쟁 제품 상세페이지 링크: ${orBlank(p.attachments)}`,
    '',
    '[할 일]',
    '1. 첨부 자료를 전부 읽고 내 주장마다 근거를 찾아와. 국내 자료로 부족하면 해외 논문·공공기관 자료까지 찾아.',
    '2. 주장마다 신호등으로 판정해. 초록 = 그대로 써도 됨 / 노랑 = 조건을 붙이면 됨 / 빨강 = 쓰면 안 됨.',
    "3. 주장마다 '써도 되는 말'과 '쓰면 안 되는 말'을 나눠. 표시·광고 법규에 걸리는 말은 빨강으로.",
    '4. 고객이 따질 만한 질문을 주장마다 2개씩 뽑고, 답할 근거를 붙여.',
    '5. 경쟁 제품 3~5개의 원재료·가격·강조점을 표로 비교해.',
    '6. 찾다가 내 주장이 틀렸으면 틀렸다고 말하고, 대신 쓸 수 있는 논리를 제안해.',
    '',
    '[결과물] 주장별 근거표(출처 링크 포함) / 쓰면 안 되는 말 목록 / 반박 질문과 답',
    '마지막에 "남길 주장 3개" 후보를 근거가 강한 순서로 적어.',
  ];
  if (fruit) {
    lines.push(
      '',
      ...fruitBlock('[과일 손님이 리뷰에서 따지는 것] 아래 항목마다 내 자료에 답이 있는지 표로 확인해. 없으면 "농가에 물어볼 것"으로 모아:'),
      '7. 같은 과일 리뷰 많은 상품들의 좋은 후기·나쁜 후기에서 반복되는 말을 각각 5개씩 뽑고, 우리 상세에서 어떻게 답할지 적어.',
    );
  }
  if (!webSearch) {
    lines.push(
      '',
      '[참고] 지금은 웹 검색을 할 수 없어. 알고 있는 자료 중 출처(기관·문서명·연도)를 댈 수 있는 것만 쓰고,',
      '링크·수치·연도가 확실하지 않으면 지어내지 말고 "확인 필요"로 표시해. 확인 필요 항목은 표 아래에 따로 모아 줘.',
    );
  }
  return lines.join('\n');
}

/** 2단계 — 콘티 명령문 (1단계에서 사용자가 확정한 근거를 앞에 붙인다) */
export function buildContiPrompt(product, chosenEvidence, { fruit = false } = {}) {
  const p = product ?? {};
  const strengths = (p.strengths ?? []).map((s) => String(s ?? '').trim()).filter(Boolean);
  const strengthLine = strengths.length ? strengths.join(' · ') : BLANK;
  const colors = [p.mainColor, p.subColor, p.pointColor].map(orBlank).join(' · ');
  return [
    '[확정한 근거] 아래가 내가 근거자료에서 고르고 뺀 최종본이야. 여기 있는 것만 근거로 써.',
    orBlank(chosenEvidence),
    '',
    `[역할] 너는 ${orBlank(p.target)}에게 파는 ${orBlank(p.category)} 상세페이지 기획자야. 앞에서 만든 근거자료에 있는 것만 근거로 써.`,
    `[제품] ${orBlank(p.name)} — ${strengthLine}`,
    `[타깃] ${orBlank(p.target)}`,
    `[핵심 소구 1개] ${orBlank(p.coreMessage)}`,
    '모든 섹션은 이 한 문장의 근거여야 해. 근거가 안 되는 섹션은 빼.',
    '[설득 순서] 고객이 이미 겪는 고민(딜레마) → 우리는 둘 다 해결 → 어떻게? 강점 3가지 → 직접 비교·실험 → 사용 장면 → 후기 → 가격',
    '[근거 쓰는 법] 신호등 초록은 그대로, 노랑은 조건을 붙여서, 빨강은 절대 쓰지 마.',
    ' · 강점마다 위에는 쉬운 한 줄 카피, 아래에는 논문·성적서·비교 실험을 붙여서 따지는 고객도 설득되게',
    ' · 숫자는 무엇의 숫자인지 오해 없게',
    ' · 후기·가격처럼 실제 자료가 없는 칸은 지어내지 말고 "자료 없음"으로 표시해',
    '[섹션] 모바일 한 화면 = 한 섹션, 17~20섹션. 섹션마다 5칸을 채워:',
    ' 역할 / 헤드·서브 카피(2줄 이내) / 들어갈 사진·GIF / 근거 / 촬영 컷 번호',
    ' 사진 컷 번호는 P01, P02…, 움직이는 GIF 컷 번호는 G01, G02…로 완전히 나눠.',
    '[모션그래픽] 숫자는 0부터 올라가게, 그래프는 천천히 그려지게, 비교는 나란히. 의미 없는 등장 효과는 빼.',
    ...(fruit ? [...keyBlock(p.name), ...fruitBlock('[과일 필수 섹션] 아래는 섹션으로 꼭 넣어. 숫자가 근거에 없으면 칸을 비우지 말고 "농가 확인 필요"로 표시해:'),
      ' 첫 두 화면 안에 품종·당도(브릭스)·한 알 무게·수확 시기가 한눈에 보이는 요약 칸을 둬.'] : []),
    `[금지] ${orBlank(p.banned)}`,
    `[디자인] ${colors}, 표 안 글자는 가운데 정렬`,
    '[결과물] ① 섹션별 콘티 표 ② 바로 열어볼 수 있는 상세페이지 시안 ③ 작가·디자이너용 컷리스트(사진/GIF 구분)',
    '먼저 ① 콘티 표만 보여줘. 내가 OK하면 ②로 넘어가.',
  ].join('\n');
}

/** 3단계 — 시안 명령문. 앱이 결과를 파싱할 수 있게 출력 형식을 고정한다. */
export function buildMockupPrompt({ fruit = false, name = '', photoCount = 0 } = {}) {
  const lines = [
    '콘티 OK. 이제 텍스트가 아니라 스크롤해서 볼 수 있는 상세페이지 시안으로 만들어줘.',
    '[형식] 모바일 세로 한 장짜리 웹페이지(HTML). 바로 열어볼 수 있게. CSS·JS는 모두 HTML 안에 넣고, 외부 리소스는 Google Fonts만 써.',
    '[사진 자리] 실제 이미지 파일을 넣지 말고, 사진·GIF 자리마다 아래 형태의 자리표시 박스를 넣어. 앱이 나중에 실제 사진으로 바꾼다.',
    '  <div class="shot" data-shot="P01">📷 P01 · 장면 설명</div>  (GIF는 data-shot="G01", 🎬)',
    '  .shot 박스는 width:100%와 aspect-ratio(사진은 4/5, GIF는 1/1)를 주고, 회색 배경에 설명 글자를 가운데 정렬해.',
    '[구분] 사진은 📷, 움직이는 GIF는 🎬로 완전히 나눠. GIF 촬영은 따로 해야 하니까.',
    '[모션] 숫자 카운트·그래프·비교처럼 의미 있는 곳에만 모션을 넣고, 나머지는 가만히.',
    '  앱은 스크립트를 끈 상태로 시안을 이미지로 저장한다. 그러니 최종 상태를 HTML·CSS에 그대로 써 둬:',
    '  숫자는 HTML에 최종값을 쓰고 JS가 0부터 다시 세는 연출만 하게, 그래프는 다 그려진 모양을 기본 스타일로 두고 @keyframes의 from에서 출발하게. 스크립트가 꺼져도 최종 상태가 보여야 한다.',
    '[휴대폰] 손님 대부분이 휴대폰으로 본다. 시안 폭 430px 기준 본문·표·작은 안내 글자 모두 16px 이상, 제목은 26px 이상, 글자색은 바탕과 충분히 대비되게.',
    '[검수] 글자가 사진·선과 겹치는 곳, 표 안 글자 정렬, 모바일 폭(360~430px) 줄바꿈을 네가 먼저 점검하고 고쳐서 줘.',
    '[결과물] 아래 순서와 제목을 정확히 지켜.',
    '## 시안',
    '```html',
    '(완성된 HTML 전체)',
    '```',
    '## 카피 원문',
    '(섹션 번호별 헤드·서브 카피)',
    '## 컷리스트',
    '(📷 사진 표와 🎬 GIF 표를 따로. 컷 번호 / 장면 / 구도·소품 / 비고)',
  ];
  if (fruit) {
    lines.push(
      '',
      ...keyBlock(name),
      '[파는 디자인] 과일이 화면의 주인공이다. 첫 화면은 3초 안에 살 이유 하나와 큰 과일 사진. 섹션마다 메시지 하나, 붙은 섹션은 바탕색을 다르게, 제목은 그 줄만 읽어도 아는 사실로. 색은 그 과일의 껍질·속살·잎에서 고른 2~3개만.',
      `[사진 수] 지금 가진 사진은 ${photoCount}장이다. 꼭 필요한 📷 자리는 ${Math.max(3, photoCount + 2)}개를 넘기지 말고, 사진이 없어도 되는 섹션은 큰 글자·표로 완성해. 빈 회색 상자가 줄줄이 보이면 실패다.`,
      '[과일 모범 시안] 아래는 대표님이 고른 과일 상세페이지 본보기다. 구성 순서·말투·디자인 수준을 이만큼 맞춰:',
      ' 첫 화면 제목 + 당일 출고 띠 → "이 상자의 과일" 표찰(품종·당도·한 알 무게·수확) → 보정 없는 실물 사진 → 상자에 담기까지(순서) → 식감(솔직하게) → 무게로 고르기 표(1kg당 알 수) → 선물로 보낼 때 → 하자가 아니에요(자연 현상 사진 + 책임지는 하자) → 언제 먹으면 맛있나 → 자주 묻는 질문 → 상품 정보 표(고시 값) → 배송·교환·반품(24시간·사진 3장·교환 안 되는 경우·받는 분 정보 전달).',
      ' 본보기 속 숫자(브릭스·무게·마감 시간·수확 시기 등)와 사과 이야기는 가상 값이다. 절대 베끼지 말고 확정한 근거에서 가져와. 근거에 없으면 "농가 확인 필요"로 써.',
      ' 과일이 바뀌면 자연 현상·먹기 좋은 때·품종 특성은 그 과일에 맞게 새로 써. 색은 그 과일에 어울리게 바꿔도 된다.',
      ' 그림은 CSS·SVG로 그리지 말고 📷 사진 자리로 둬(이미지 저장 때 그림이 깨진다).',
      '```html',
      FRUIT_EXEMPLAR_HTML,
      '```',
    );
  }
  return lines.join('\n');
}

/** 손님 눈 검사: 방금 만든 시안을 처음 보는 손님이 되어 따지고, 약한 곳만 고쳐 같은 형식으로 다시 받는다 */
export function buildCustomerEyePrompt({ fruit = false, name = '' } = {}) {
  return [
    '방금 만든 시안을 휴대폰으로 처음 보는 까다로운 손님이 되어 따져 봐. 칭찬보다 문제를 먼저 찾아.',
    '1. 첫 화면만 보고 3초 안에 살 이유가 보이는가',
    `2. 가장 큰 걱정이 두 번째 화면에서 풀리는가${fruit ? ` (${fruitKey(name)})` : ''}`,
    '3. 같은 말을 되풀이하거나, 제목만 읽어서는 뜻을 모르는 섹션이 있는가',
    '4. 같은 배치·같은 바탕색이 붙어 밋밋한 곳, 빈 사진 자리가 몰린 곳이 있는가',
    '5. 확정한 근거에 없는 숫자·후기·인증이 들어갔는가 (있으면 지우거나 "확인 필요"로)',
    '문제가 큰 순서로 최대 5곳만 고쳐. 나머지는 건드리지 마.',
    '[결과물] 처음과 똑같은 형식(## 시안 의 완성된 HTML 전체, ## 카피 원문, ## 컷리스트)으로 주고, 컷 번호(P01, G01…)는 바꾸지 마. 카피 원문 맨 앞에 "손님 눈 검사: 고친 곳" 목록을 이유와 함께 적어.',
  ].join('\n');
}

/** 「수정하는 법」 명령문 */
export function buildRevisionPrompt({ keep = [], fixes = [] } = {}) {
  const kept = keep.map((k) => String(k ?? '').trim()).filter(Boolean);
  const fixLines = fixes
    .filter((f) => f && [f.where, f.problem, f.change].some((v) => String(v ?? '').trim()))
    .map((f, i) => `${i + 1}. ${orBlank(f.where)} — ${orBlank(f.problem)} — ${orBlank(f.change)}`);
  if (fixLines.length === 0) {
    throw new Error('고칠 것을 최소 1개 적어 주세요.');
  }
  const keptLine = kept.length ? kept.map((k, i) => `${i + 1}) ${k}`).join(' ') : '없음';
  return [
    `잘한 것: ${keptLine}`,
    '고칠 것:',
    ...fixLines,
    '고치라고 안 한 곳은 건드리지 마. 끝나면 바뀐 곳 목록만 따로 알려줘.',
  ].join('\n');
}

/** 「하지 말 것」 1번: 모호한 지시어가 들어 있으면 경고 문구를 돌려준다 */
const VAGUE_WORDS = ['예쁘게', '느낌 있게', '느낌있게', '하이퀄리티', '고급스럽게', '세련되게', '감성 있게', '감성있게'];

export function findVagueWords(text) {
  const source = String(text ?? '');
  return VAGUE_WORDS.filter((word) => source.includes(word));
}

/** ChatGPT 이미지용 사진·GIF 레퍼런스 명령문 (영어) */
export function buildReferenceImagePrompt({ mainColor, subColor, scenes = [], gif = false } = {}) {
  const common = [
    `[Common style] Photorealistic lifestyle product photo, vertical 4:5, soft natural morning light, ${orBlank(mainColor)} and ${orBlank(subColor)} palette, clean Korean home interior, no text overlays.`,
    '[Product] The product must look EXACTLY like the attached reference photo: same shape, color and label.',
  ];
  const filled = scenes.map((s) => String(s ?? '').trim()).filter(Boolean);
  if (filled.length === 0) return [...common, `[Scene] ${BLANK}`].join('\n');
  if (gif) {
    return [...common, `[Scene] Make a 2x2 grid of 4 consecutive frames of the same scene: ${filled[0]}`].join('\n');
  }
  if (filled.length === 1) return [...common, `[Scene] ${filled[0]}`].join('\n');
  const grid = filled.slice(0, 4).map((s, i) => `${i + 1}) ${s}`).join(' ');
  return [...common, `[Scene] Make a 2x2 grid of four different scenes: ${grid}`].join('\n');
}

/** 최소 길이: 이보다 짧은 붙여넣기는 근거표가 아니라고 본다 */
export const MIN_PASTED_EVIDENCE = 80;

/**
 * Claude 채팅(웹 검색 가능)에 붙여 넣을 1단계 명령문. 규칙까지 한 번에 담는다.
 * @param {object} product
 * @param {{ photoCount?: number }} [options]
 */
export function buildChatResearchPrompt(product, { photoCount = 0 } = {}) {
  return [
    SYSTEM_PROMPT,
    '',
    buildEvidencePrompt(product, { webSearch: true }),
    '',
    '[출처] 반드시 웹 검색으로 직접 확인한 자료만 근거로 쓰고, 근거마다 출처 링크를 붙여.',
    '찾지 못한 근거는 지어내지 말고 "근거 못 찾음"이라고 써.',
    photoCount > 0 ? `[사진] 제품 사진 ${photoCount}장을 첨부했어. 라벨·포장 표기도 근거로 읽어 줘.` : '',
  ].filter((line, i, all) => line !== '' || (all[i - 1] !== '' && i > 0)).join('\n').trim();
}

/** 붙여 넣은 근거가 쓸 만한지 확인한다. 문제가 있으면 안내 문구, 없으면 ''. */
export function checkPastedEvidence(text) {
  const value = String(text ?? '').trim();
  if (value.length < MIN_PASTED_EVIDENCE) return 'Claude 채팅의 답변 전체를 복사해서 붙여 넣어 주세요.';
  if (value.includes('[역할] 너는') && value.includes('[할 일]')) return '명령문이 붙여 넣어졌습니다. 명령문이 아니라 Claude의 답변을 붙여 넣어 주세요.';
  return '';
}
