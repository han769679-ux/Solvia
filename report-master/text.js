// 원고 다루기: 표기 다듬기, 고치기 칸 글 ↔ 원고, 자료에 없는 숫자 찾기, 점검 모으기
import { koreanAmountLine } from '../studio/js/docs/money.js';
import rules from './vendor/hangeul-gosu-rules.json';

const CELL_PAD = 600; // 칸 안쪽 여백(1/7200인치)
const day = (y, m, d) => `${y}. ${+m}. ${+d}.`;

/** AI 답에서 원고만 남기고, 뜻이 바뀌지 않는 표기만 고친다. */
export function tidy(raw) {
  const fenced = raw.match(/```[a-z]*\n([\s\S]*?)```/);
  const start = (fenced ? fenced[1] : raw).replace(/\r/g, '');
  const at = start.search(/^# /m);
  return (at > 0 ? start.slice(at) : start)
    .replace(/\*\*/g, '')
    .replace(/(\d)\s*[–—]\s*(?=\d)/g, '$1~')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/g, (_, y, m, d) => day(y, m, d))
    .replace(/(20\d\d)\.\s*(\d{1,2})\.\s*(\d{1,2})(?!\d)\.?/g, (_, y, m, d) => day(y, m, d))
    .replace(/([가-힣]) :(?= )/g, '$1:')
    .replace(/ *[~∼～] */g, '~')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

const TO_EDIT = [[/^# /, '[제목] '], [/^> ?/, '[요지] '], [/^### /, '□ '], [/^## /, '■ '], [/^- /, '○ '], [/^ {2,3}- /, '  - '], [/^ {4,}- /, '    · ']];
const FROM_EDIT = [[/^\[제목\] ?/, '# '], [/^\[요지\] ?/, '> '], [/^■ ?/, '## '], [/^□ ?/, '### '], [/^\s*[○ㅇ] /, '- '], [/^\s*[·ㆍ] ?/, '    - '], [/^\s*- /, '  - ']];
const swap = table => text => text.split('\n').map(line => {
  const hit = table.find(([re]) => re.test(line));
  return hit ? line.replace(hit[0], hit[1]) : line;
}).join('\n');
export const toEdit = swap(TO_EDIT);
/** 제목·장·목록·표 사이의 빈 줄이 빠져도 모양이 무너지지 않게 채운다. */
export const fromEdit = text => {
  const kind = l => (/^(#|>)/.test(l) ? 'head' : /^\s*- /.test(l) ? 'list' : /^\|/.test(l) ? 'table' : 'text');
  const out = [];
  for (const line of swap(FROM_EDIT)(text).split('\n')) {
    const prev = out.at(-1);
    if (line.trim() && prev?.trim() && (kind(line) !== kind(prev) || kind(line) === 'head')) out.push('');
    out.push(line);
  }
  return out.join('\n');
};

const digits = s => (s.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(n => String(+n));
/** 결과에는 있는데 자료에는 없는 숫자 */
export function strayNumbers(md, source) {
  const known = new Set(digits(source));
  for (const m of source.matchAll(/오후\s*(\d{1,2})/g)) known.add(String(+m[1] + 12));
  const body = md.replace(/\d+부\./g, '').replace(/[1-9]안(?![가-힣])/g, '').replace(/:00(?!\d)/g, '');
  return [...new Set(digits(body))].filter(n => !known.has(n));
}

const toRe = p => new RegExp(p.replace(/\\U([0-9A-F]{8})/g, (_, h) => `\\u{${h.replace(/^0+/, '')}}`), 'gmu');
const PLAN_LIKE = ['plan', 'gov'];
/** 한글 고수의 문체·표기 규칙 점검 */
export function gosuCheck(md, typeId) {
  const plain = md.split('\n').map(l => l.replace(/^\s*(#+|>|-|\|)\s*/, '')).join('\n');
  const run = (list, must) => list.flatMap(r => {
    if (r.only && !PLAN_LIKE.includes(typeId)) return [];
    const unit = r.per_sent ? plain.split(/\n|(?<=다)\. /) : r.per_para ? plain.split('\n') : [plain];
    const need = r.per_sent || r.per_para || r.per_doc || 1;
    const hit = unit.map(u => u.match(toRe(r.p)) || []).find(m => m.length >= need);
    return hit ? [{ must, match: hit[0].trim(), message: r.why, suggest: r.fix, by: '한글 고수' }] : [];
  });
  return [...run(rules.block, true), ...run(rules.warn, false)];
}

/** 한글 고수 + Kordoc 점검을 하나로 */
export function checkAll(md, type, preset, source, gate) {
  const g = gate(md, { preset, document: true });
  const kordoc = [...g.blocking, ...g.advisory]
    .map(f => ({ must: f.severity === 'error', match: f.match, message: f.message.replace(/ — /g, ', '), suggest: f.suggest, by: 'Kordoc' }));
  const stray = source.trim() ? strayNumbers(md, source).map(n => ({ must: true, match: n, message: '붙여넣은 글에 없는 숫자', suggest: '맞는 숫자인지 확인하거나 ○○로 비워 두세요', by: '숫자 확인' })) : [];
  return [...stray, ...gosuCheck(md, type.id), ...kordoc].sort((a, b) => b.must - a.must);
}

export const blanks = md => (md.match(/○{2,}/g) || []).length;

/** 사진대지: 두 장씩 한 줄, 홀수면 오른쪽 칸을 비운다 */
export function photoSheet(photos, inChapters) {
  if (!photos.length) return '';
  const cell = s => (s || '').replace(/[|\n]/g, ' ').trim() || '○○';
  const rows = [];
  for (let i = 0; i < photos.length; i += 2) {
    const [a, b] = [photos[i], photos[i + 1]];
    rows.push(`| ![사진](${a.url}) | ${b ? `![사진](${b.url})` : ''} |\n| --- | --- |\n| 사진 ${i + 1}. ${cell(a.caption)} | ${b ? `사진 ${i + 2}. ${cell(b.caption)}` : ''} |`);
  }
  return `\n\n${inChapters ? '##' : '###'} 사진대지\n\n${rows.join('\n\n')}`;
}

/** Kordoc은 표 칸 속 사진을 칸 너비로 줄이지 않아 잘린다. 사진 표를 반씩 나누고 사진 크기를 칸에 맞춘다. */
export function fitPhotos(xml) {
  return xml.replace(/<hp:tbl\b(?:(?!<hp:tbl\b)[\s\S])*?<\/hp:tbl>/g, tbl => {
    if (!tbl.includes('<hp:pic')) return tbl;
    const [w1, w2] = [...tbl.matchAll(/<hp:cellSz width="(\d+)"/g)].map(m => +m[1]);
    const half = Math.floor((w1 + w2) / 2);
    return tbl.replace(/<hp:cellSz width="\d+"/g, `<hp:cellSz width="${half}"`).replace(/<hp:pic\b[\s\S]*?<\/hp:pic>/g, pic => {
      const [, w, h] = pic.match(/<hp:orgSz width="(\d+)" height="(\d+)"/);
      const k = (half - CELL_PAD) / w;
      if (k >= 1) return pic;
      const size = { [w]: Math.round(w * k), [h]: Math.round(h * k), [Math.floor(w / 2)]: Math.round(w * k / 2), [Math.floor(h / 2)]: Math.round(h * k / 2) };
      return pic.replace(/"(\d+)"/g, (all, n) => (n in size ? `"${size[n]}"` : all));
    });
  });
}

/** Kordoc이 요지 줄 맨 앞 ○ 하나를 부호로 보고 지우므로 하나 더 붙여 넘긴다. */
export const forKordoc = md => md.replace(/^> (?=○○)/gm, '> ○');

export const WORKLOG = '야생동물 기피제 드론살포 작업일지';
const SUMMARY = '야생동물 기피제 드론살포 결과';
const FORMS = ['준 공 계', '준 공 검 사 원'];
const PAGE_TITLES = [...FORMS, SUMMARY, WORKLOG];

/** 용역명을 넣었을 때만 준공계·준공검사원 두 쪽. 값은 기본 정보 칸에서만 가져온다(AI가 쓰지 않음) */
function completionForms(f) {
  const v = k => (f[k] || '').trim() || '○○';
  if (!(f.project || '').trim()) return [];
  const won = Number(String(f.amount || '').replace(/[^\d]/g, ''));
  const items = [`1\\. 용 역 명 : ${v('project')}`, `2\\. 계 약 금 액 : ${won ? koreanAmountLine(won) : '일금 ○○원정'}`,
    `3\\. 계약년월일 : ${v('signed')}`, `4\\. 착 공 일 : ${v('started')}`, `5\\. 준공예정일 : ${v('due')}`, `6\\. 준 공 일 : ${v('done')}`];
  const sign = `| 감독공무원 경유 |  | 위 계약자 |  |\n| --- | --- | --- | --- |\n| 소속 |  | 주소 | ${v('address')} |\n| 직급 |  | 상호 | ${v('company')} |\n| 성명 | (인) | 대표자 | ${v('boss')} (인) |`;
  const to = `${v('office')} 귀하`;
  const bodies = [
    ['상기 준공을 완료하였기에 신고서를 제출합니다.'],
    [`7\\. 첨 부 서 류 : ${SUMMARY}보고서`, '위 용역의 도급시행에 있어서 용역전반에 걸쳐 설계서, 과업내용서, 품질관리기준 및 기타 약정대로 어김없이 완수하였음을 확인하오며 만약 용역의 수행·감독 및 검사에 관하여 하자가 발견될 시는 하자 담보기간 전후를 막론하고 실액 변상 또는 재수행할 것을 서약하고 이에 준공검사원을 제출합니다.'],
  ];
  return FORMS.map((title, i) => [title, ...items, ...bodies[i], v('done'), sign, to]);
}
const FARM_COLS = ['날짜', '농장명', '농장주', '주소', '비행시간', '드론조종자', '사용기체', '살포량'];
const rowCells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());

/** 작업 목록 표 → 농장마다 한 쪽(정보 표와 사진 4장). 날짜가 여러 날이면 앞에 결과 요약을 붙인다 */
export function worklogPages(md, photos, info = {}) {
  const lines = md.split('\n');
  const title = lines.find(l => l.startsWith('# '))?.slice(2).trim() || WORKLOG;
  const lead = lines.find(l => l.startsWith('>'))?.replace(/^>\s*/, '') || '';
  const table = lines.filter(l => l.startsWith('|')).map(rowCells).filter(r => !r.every(c => /^:?-+:?$/.test(c)));
  const [head = [], ...rows] = table;
  const farms = rows.map(r => Object.fromEntries(FARM_COLS.map(k => [k, r[head.indexOf(k)] || '○○'])));
  const days = [...new Set(farms.map(f => f.날짜))];
  const forms = completionForms(info);
  const summary = [];
  if (days.length > 1 || forms.length) {
    summary.push('## 개요', `- 작업 일수: ${days.length}일`, `- 작업 농가: ${farms.length}곳`, '## 일자별 작업 내역',
      ['| 일자 | 농가 수 | 대상 |', '| --- | --- | --- |', ...days.map(d => { const on = farms.filter(f => f.날짜 === d); return `| ${d} | ${on.length} | ${on.map(f => f.농장명).join(', ')} |`; })].join('\n'));
  }
  const front = forms.length
    ? [`# ${forms[0][0]}`, ...forms[0].slice(1), ...forms[1], SUMMARY, lead, ...summary]
    : [`# ${title}`, lead, ...summary];
  const pic = n => (photos[n] ? `![사진](${photos[n].url})` : '(사진)');
  const pages = farms.map((f, i) => [WORKLOG,
    `| 날짜 | ${f.날짜} | 비행시간 | ${f.비행시간} |\n| --- | --- | --- | --- |\n| 농장명 | ${f.농장명} | 사용기체 | ${f.사용기체} |\n| 농장주 | ${f.농장주} | 드론조종자 | ${f.드론조종자} |\n| 주소 | ${f.주소} | 살포량 | ${f.살포량} |`,
    `| ${pic(i * 4)} | ${pic(i * 4 + 1)} |\n| --- | --- |\n| 농가 사진 | 비행 로그 (살포지역) |\n| ${pic(i * 4 + 2)} | ${pic(i * 4 + 3)} |\n| 방역 참고 사진 | 방역 참고 사진 |`].join('\n\n'));
  return [...front.filter(Boolean), ...pages].join('\n\n');
}

/** Kordoc 원고에는 쪽 나누기가 없다. 각 쪽 제목 줄에 문서 제목의 모양을 입히고 새 쪽을 켠다 */
export const breakPages = xml => {
  let cover;
  return xml.split(/(?=<hp:p )/).map(p => {
    const text = p.match(/<hp:t>([^<]*)<\/hp:t>/)?.[1];
    if (!cover) {
      if (text) cover = [p.match(/paraPrIDRef="\d+"/)?.[0], p.match(/charPrIDRef="\d+"/)?.[0]];
      return p;
    }
    if (!PAGE_TITLES.includes(text) || p.includes('<hp:tbl')) return p;
    return p.replace('<hp:p ', '<hp:p pageBreak="1" ').replace(/paraPrIDRef="\d+"/, cover[0]).replace(/charPrIDRef="\d+"/, cover[1]);
  }).join('');
};
