// 드론 기체처럼 사진이 많고 모르는 값이 있는 상품으로 자동 진행이 끝까지 가는지. 클로드 답은 정해 둔 가짜 답
// 실행: node solvia777/tests/body.e2e.cjs
const assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const {chromium} = require('playwright');

function fakeClaude(){
  const log = window.__log = [], check = o => { if ((o?.images?.length || 0) > 4) throw new Error('at most 4 images per call'); };
  let round = 0;
  const sample = async (p, o) => { log.push({p, n: o?.images?.length || 0}); check(o);
    if (!o?.images) return {text: '주문서'};
    round += 1; return {text: `검사 ${round}\n빼기: ${round === 1 ? '없음' : '6'}\n[다시 맡길 글]\n${round === 1 ? '없음' : '장면4.png 손을 고쳐 주세요'}`}; };
  sample.limits = async () => ({webSearch: true, images: true});
  sample.json = async (p, o) => { log.push({p, n: o?.images?.length || 0}); check(o);
    if (p.startsWith('손님 눈 검사')) return {score: 70, bad: [], need: [], fix: []};
    if (p.includes('"rows":[{"p"')) return {rows: [{p: '배터리가 모자랐다', a: '2개 들어 있다', b: '2'}], sources: []};
    if (p.includes('"blocks"')) return {key: {t: '무게를 보세요', b: '', type: 'rows', items: [{k: '기체 무게', v: '약 2kg'}, {k: '최대 비행 시간', v: '40분'}, {k: '최대 이륙 무게', v: '확인 필요'}]},
      blocks: Array.from({length: 12}, (_, i) => ({t: '제목 ' + 'ABCDEFGHIJKL'[i], b: i === 5 || i === 6 ? '' : '설명\n설명\n설명'}))};
    return {basis: '', category: '', names: [], tags: [], spare: [], ask: []}; };
  window.claude = {use: async n => n === 'sample' ? sample : null};
}

(async () => {
  const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); fs.createReadStream(path.resolve(__dirname, '../index.html')).pipe(res); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}}), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(fakeClaude);
  await p.addInitScript(() => localStorage.setItem('solvia777.v1', JSON.stringify({memo: {name: '시험 드론', kind: '드론 기체', from: '시험공급처', spec: '기체 무게: 약 2kg\n최대 비행 시간: 40분', parts: '기체 1'}, arNonstop: true, theme: 'photo'})));
  await p.goto(`http://127.0.0.1:${server.address().port}/#home`);
  await p.waitForFunction(() => document.querySelector('#aiState').textContent.includes('연결됨'));
  // 흰 바탕 위 검은 상품과, 그 아래로 옅어지는 그림자
  const pic = async scene => Buffer.from(await p.evaluate(s => { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); x.fillStyle = s ? '#dfe3e6' : '#ffffff'; x.fillRect(0, 0, 600, 600);
    if (!s) { const g = x.createLinearGradient(0, 340, 0, 440); g.addColorStop(0, '#c8c8c8'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fillRect(150, 340, 300, 100); x.fillStyle = '#101010'; x.fillRect(150, 200, 300, 140); } return c.toDataURL('image/png').split(',')[1]; }, scene), 'base64');
  const [real, scene] = [await pic(false), await pic(true)];
  await p.setInputFiles('#mkFiles', ['대표사진', '정리_1', '정리_2', '원본_1', '장면1', '장면4'].map(n => ({name: n + '.png', mimeType: 'image/png', buffer: n.startsWith('장면') ? scene : real})));
  await p.waitForFunction(() => document.querySelectorAll('#mkThumbs img').length === 6);
  await p.click('#arGo');
  await p.waitForFunction(() => /사진 6장 있음/.test(document.querySelector('#arText').textContent), null, {timeout: 15000});
  await p.click('#arNext');
  await p.waitForFunction(() => location.hash === '#store' && document.querySelector('.arband').hidden, null, {timeout: 25000});

  const log = await p.evaluate(() => window.__log), find = s => log.filter(l => l.p.includes(s));
  // 클로드는 한 번에 그림 4장까지만 본다. 나눠 보내되 기준 사진은 매번 같이, 여섯 장 모두 빠짐없이
  const photo = find('순서대로 사진 1'); assert.deepEqual(photo.map(l => l.n), [4, 3]);
  const sent = photo.map(l => l.p.match(/첨부한 순서: (.*)/)[1].match(/\d+/g).map(Number));
  assert.deepEqual([...new Set(sent.flat())].sort(), [1, 2, 3, 4, 5, 6]); assert.equal(sent[0][0], sent[1][0]);
  assert.ok(log.every(l => l.n <= 4));
  const out = await p.textContent('#ai_out_photos'); assert.equal(out.match(/빼기:/g).length, 1); assert.match(out, /빼기: 6/);
  assert.match(await p.textContent('[data-tpl="gptRetry"]'), /장면4\.png 손을 고쳐/);
  // 공급처는 메모대로, 불만 조사도 메모를 보고 답한다
  assert.ok(log.filter(l => l.p.includes('규칙:')).every(l => l.p.includes('시험공급처') && !l.p.includes('아쎄따) 직송')));
  assert.match(find('"rows":[{"p"')[0].p, /약 2kg/);
  // 모르는 값은 핵심 칸에 크게 나오지 않는다
  const key = await p.evaluate(() => JSON.parse(localStorage.getItem('solvia777.v1')).key);
  assert.deepEqual(key.items.map(i => i.k), ['기체 무게', '최대 비행 시간']);
  // 그림자가 칼로 자른 듯 끊기지 않는다: 첫 화면 상품 아래에서 밝기가 한 번에 뛰지 않아야 한다
  const jump = await p.evaluate(async () => { const im = new Image(); im.src = document.querySelector('#mkPrev').src; await im.decode(); const c = document.createElement('canvas'); c.width = 860; c.height = im.height; const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0);
    // 상품(100줄 넘게 이어지는 어두운 곳)의 아래 끝. 경계는 한두 줄에 걸쳐 번질 수 있어 한 줄 밝기로 찾지 않는다
    const v = [...x.getImageData(430, 0, 1, 2600).data].filter((_, i) => i % 4 === 0); let end = -1, run = 0;
    for (let y = 0; y < 2600 && end < 0; y++) { if (v[y] < 60) run++; else { if (run > 100) end = y; run = 0; } }
    let max = 0; for (let y = end + 6; y < end + 160; y++) max = Math.max(max, v[y] - v[y - 2]); return {end, max}; });
  assert.ok(jump.end > 0, '첫 화면에서 상품을 찾지 못함');
  assert.ok(jump.max < 12, `그림자가 끊김 ${JSON.stringify(jump)}`);
  assert.deepEqual(errs, []);
  await b.close(); server.close(); console.log('통과');
})().catch(e => { console.error(e); process.exit(1); });
