// 견본 3 틀(고민 말풍선, 사진 있는 순서, 가까이 보기, 크기 비교, 구성품 사진)이 상세 이미지에 들어가는지
// 실행: node solvia777/tests/frame.e2e.cjs [완성 이미지를 저장할 폴더]
const assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const {chromium} = require('playwright');

const MEMO = {name: '시험 드론', kind: '드론 기체', model: 'T-1', price: '3,500,000원', spec: '크기: 330 × 330 × 150mm (프로펠러 제외)\n무게: 약 2kg', parts: '기체 1개, 조종기 1개, 배터리 2개'};
const blocks = Array.from({length: 12}, () => ({t: '', b: '', p: ''}));
blocks[0] = {t: '경로를 그리면 드론이 따라 납니다', b: '수업용 드론', p: ''};
blocks[1] = {t: '이게 걱정되시죠?', b: '경로는 어떻게 정하나요? | 지도에서 지나갈 지점을 정합니다.\n안 돌아오면요? | 자동복귀가 있습니다.', p: ''};
blocks[8] = {t: '세 단계로 날립니다', b: '경로를 정해요\n신호를 확인해요\n화면을 보며 날려요', p: ''};
const FILES = ['대표사진', '정리_1', '순서1', '순서2_실물', '가까이_앞쪽 카메라', '구성_조종기'];

(async () => {
  // 앱 코드는 묶음 { } 안에 있어 밖에서 안 보인다. 시험에서 받을 때만 안쪽 함수를 꺼내 놓는다
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8').replace(/refresh\(\); route\(\);\s*\}\s*<\/script>/, 'refresh(); route(); window.T = {S, PH, renderDetail, autoPhotos, mainIdx, seoText};\n}</script>');
  assert.ok(html.includes('window.T ='));
  const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}}), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(s => localStorage.setItem('solvia777.v1', s), JSON.stringify({memo: MEMO, blocks, theme: 'photo'}));
  await p.goto(`http://127.0.0.1:${server.address().port}/#home`);
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 600); x.fillStyle = '#101010'; x.fillRect(150, 200, 300, 140); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await p.setInputFiles('#mkFiles', FILES.map(n => ({name: n + '.png', mimeType: 'image/png', buffer: png})));
  await p.waitForFunction(n => document.querySelectorAll('#mkThumbs img').length === n, FILES.length);

  // 그린 글자를 순서대로 모은다
  const drawn = () => p.evaluate(async () => {
    const out = [], old = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(t, x, y){ out.push({t: String(t), x, right: this.textAlign === 'right' ? x : x + this.measureText(t).width, y}); return old.apply(this, arguments); };
    try { const c = await T.renderDetail(); return {out, h: c.height, url: c.toDataURL('image/jpeg', .9)}; } finally { CanvasRenderingContext2D.prototype.fillText = old; }
  });
  const r = await drawn(), all = r.out.map(o => o.t).join('\n'), at = s => { const o = r.out.find(x => x.t.includes(s)); assert.ok(o, '글자가 없음: ' + s); return o; };

  // 고민 바로 아래에 답이 오고, 질문은 왼쪽·답은 오른쪽
  assert.ok(!all.includes('|'), '나눔 표시가 그대로 보임');
  assert.ok(at('경로는 어떻게').y < at('지도에서').y && at('지도에서').y < at('안 돌아오면요').y);
  assert.ok(at('지도에서').x > at('경로는 어떻게').x + 60);
  // 순서: 고민 → 단계 → 가까이 → 크기 → 구성품
  const ys = ['이게 걱정되시죠?', '경로를 정해요', '앞쪽 카메라', 'A4', '조종기'].map(s => at(s).y);
  assert.deepEqual(ys, [...ys].sort((a, c) => a - c));
  // AI 그림에만 AI 표시. 실물 단계 사진에는 붙지 않는다
  assert.equal(r.out.filter(o => o.t === 'AI로 만든 연출 사진' && o.y > at('세 단계로').y && o.y < at('앞쪽 카메라').y).length, 1);
  // 크기는 메모의 숫자로만 견준다 (330 - 297 = 33)
  assert.match(all, /33mm/); assert.match(all, /297mm/); assert.match(all, /크기 330.*프로펠러 제외/);
  // 판매가 한 번, 화면 밖으로 넘친 글자 없음
  assert.equal(r.out.filter(o => o.t.includes('3,500,000원')).length, 1);
  assert.deepEqual(r.out.filter(o => o.x < 0 || o.right > 861).map(o => o.t), []);
  // 가까이 찍은 사진·구성품 사진·단계 사진은 대표사진이나 다른 칸으로 가지 않는다
  await p.evaluate(() => T.autoPhotos());
  assert.equal(await p.evaluate(() => T.S.blocks.some(x => x.p !== '' && T.PH[x.p].role)), false);
  assert.equal(await p.evaluate(() => T.mainIdx()), 0);
  // 검색용 글자에도 나눔 표시가 남지 않는다
  assert.ok(!(await p.evaluate(() => T.seoText())).includes('|'));
  if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], 'frame.jpg'), Buffer.from(r.url.split(',')[1], 'base64'));

  // 예전 글(답이 없는 불만)도 그대로 나온다. 크기 숫자가 없으면 크기 칸은 만들지 않는다
  await p.evaluate(() => { const {S} = T; S.blocks = S.blocks.map((x, i) => i === 1 ? {...x, b: '적힌 시간보다 짧아요\n배터리가 모자라요'} : x); S.memo = {...S.memo, spec: '크기: 확인 필요'}; });
  const old = (await drawn()).out.map(o => o.t).join('\n');
  assert.match(old, /적힌 시간보다 짧아요/); assert.doesNotMatch(old, /A4/);
  // 다른 색 조합에서도 그려진다
  for (const t of ['poster', 'fiber']) { await p.evaluate(x => { T.S.theme = x; }, t); assert.ok((await drawn()).h > 1000); }
  assert.deepEqual(errs, []);
  await b.close(); server.close(); console.log('통과');
})().catch(e => { console.error(e); process.exit(1); });
