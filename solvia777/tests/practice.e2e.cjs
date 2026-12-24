// 연습 상품 → 자동 진행 끝까지 → 연습 끝내기. 클로드 답은 정해 둔 가짜 답(실제 답의 품질은 앱에서 확인).
// 실행: node solvia777/tests/practice.e2e.cjs [결과 폴더] [사진]
const assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const {chromium} = require('playwright');
const out = process.argv[2];
const photo = fs.readFileSync(process.argv[3] || path.resolve(__dirname, '../../assets/app-icon/solvia777-icon.png'));

function fakeClaude(){
  const T = ['좁은 자리에 다는 안테나','이런 점이 불편하셨죠?','커넥터부터 확인하세요','이런 곳에 씁니다','옵션 비교','사양','구성품','연결 전 확인','사용 순서','확인할 수 있는 정보','자주 묻는 질문','교환·반품·A/S'];
  const B = {0:'SMA 커넥터, 길이 50mm\n무게 8g', 1:'커넥터가 안 맞았다\n길이를 몰랐다', 2:'SMA와 RP-SMA는 모양이 비슷해도\n서로 맞지 않습니다', 3:'FPV 취미\n교육 실습', 7:'SMA 단자가 있는 2.4GHz 장비용\nRP-SMA 단자에는 맞지 않습니다', 8:'전원을 끕니다\n단자 모양을 확인합니다\n손으로 돌려 끼웁니다\n전원을 켭니다', 9:'사양은 공급처 자료 기준\nKC 정보는 확인 필요', 10:'Q RP-SMA에도 맞나요? 맞지 않습니다\nQ 몇 개 들어 있나요? 안테나 2개입니다', 11:'조건은 확인 필요'};
  const calls = window.__calls = [];
  const sample = async (p, o) => { calls.push(o?.images ? 'photos' : 'text'); o?.onText?.({text:'주문서'}); return {text: o?.images ? '사진 1: 쓸 수 있음\n빼기: 1, 2\n[다시 맡길 글]\n블록3.png 글자를 빼 주세요' : '[3 그래서 이 상품] 연결 도식 한 장'}; };
  sample.limits = async () => ({webSearch: true, images: true});
  sample.json = async (p, o) => {
    if (p.startsWith('손님 눈 검사')) { calls.push('judge' + (o.images.length > 1)); return {score: 60, bad: ['첫 화면이 약하다'], need: ['단 모습 사진'], fix: [{n: 4, t: '실습과 취미에 씁니다', b: '교육 실습'}, {n: 3, t: '거리가 7km', b: '지어낸 숫자'}, {n: 6, t: '숫자로 확인하세요', b: '표를 지우는 글'}]}; }
    if (p.includes('"rows":[{"p"')) { calls.push('research'); return {rows:[{p:'커넥터가 안 맞았다', a:'종류를 첫 화면에 표시', b:'8'}], sources:[]}; }
    if (p.includes('"blocks"')) { calls.push('blocks'); return {key: window.__key || null, blocks: T.map((t, i) => ({t, b: B[i] || ''}))}; }
    calls.push('names'); return {basis:'시험', category:'생활/건강 > 수집품 > 무선/RC > 드론', names:[{name:'SOLVIA 드론 안테나 연습 2.4GHz SMA', why:'시험'}], tags:['FPV취미'], spare:[], ask:[]};
  };
  window.claude = {use: async n => n === 'sample' ? sample : {save: async () => {}}};
}

(async () => {
  // file://로 열면 새로고침 때 브라우저 저장소가 가끔 비므로 웹 주소로 연다
  const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); fs.createReadStream(path.resolve(__dirname, '../index.html')).pipe(res); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/#home`;
  const b = await chromium.launch();
  for (const [name, viewport] of [['phone', {width: 390, height: 844}], ['desktop', {width: 1280, height: 900}]]) {
    const p = await b.newPage({viewport}); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(fakeClaude);
    await p.addInitScript(() => { if (!localStorage.getItem('solvia777.v1')) localStorage.setItem('solvia777.v1', JSON.stringify({memo:{name:'진짜 상품', price:'50000'}, checks:{staff_0:true}})); });
    await p.goto(url);
    await p.waitForFunction(() => document.querySelector('#aiState').textContent.includes('연결됨'));

    await p.click('#pracGo');
    const memo = () => p.evaluate(() => JSON.parse(localStorage.getItem('solvia777.v1')).memo);
    await p.waitForTimeout(400);
    assert.match((await memo()).name, /연습용/);
    assert.equal(await p.locator('#pracEnd').isVisible(), true);
    if (out) await p.screenshot({path: `${out}/${name}-home.png`});

    await p.click('#arGo');
    // 그림 받기 자리에서만 멈춘다 → 실물 사진과 "블록3" 그림을 넣고 계속
    await p.waitForFunction(() => !document.querySelector('#arNext').hidden, null, {timeout: 15000});
    assert.match(await p.textContent('#arText'), /요셉에게 · 사진 전부 맡기기/);
    if (out) await p.screenshot({path: `${out}/${name}-wait.png`});
    await p.setInputFiles('#mkFiles', [{name: '실물.png', mimeType: 'image/png', buffer: photo}, {name: '블록3.png', mimeType: 'image/png', buffer: photo}, {name: '블록1.png', mimeType: 'image/png', buffer: photo}]);
    await p.waitForFunction(() => document.querySelectorAll('#mkThumbs img').length === 3);
    assert.equal(await p.inputValue('#bk_p_2'), '1');
    await p.click('#arNext');
    await p.waitForFunction(() => location.hash === '#store' && document.querySelector('.arband').hidden, null, {timeout: 30000});
    assert.equal(await p.inputValue('#bk_p_0'), '0', '첫 화면은 실물 사진이어야 한다');
    assert.deepEqual(await p.evaluate(() => window.__calls), ['research', 'blocks', 'text', 'photos', 'judgetrue', 'names']);
    assert.match(await p.textContent('#ai_out_names'), /연습/);
    // 불합격 그림은 빠지고 기준 실물은 남는다. 다시 맡길 글과 등록 글이 이어진다
    assert.equal(await p.inputValue('#bk_p_2') === '1', false, '뺀 그림이 남아 있음');
    assert.match(await p.textContent('[data-tpl="gptRetry"]'), /블록3\.png 글자를 빼/);
    assert.match(await p.textContent('[data-tpl="gptAll"]'), /연결 도식 한 장/);
    // 흰 배경 정리는 요셉 일: 다니엘에게 가는 글에는 상품 사진 정리 주문이 없어야 한다
    const [joseph, daniel, retry] = await Promise.all(['josephAll', 'gptAll', 'gptRetry'].map(t => p.textContent(`[data-tpl="${t}"] pre`)));
    for (const t of [daniel, retry]) { assert.doesNotMatch(t, /대표사진\.png|정리_1|원본_1|배경만/); assert.match(t, /지피티에 올리거나 고치지 마/); }
    const [mine, his] = joseph.split('--- 다니엘에게 맡길 글 ---');
    assert.match(mine, /대표사진\.png[\s\S]*정리_1\.png[\s\S]*AI로 다시 그리지 마[\s\S]*어사이드를 직접 불러서/); assert.equal(his.trim(), daniel.trim());
    assert.equal(await p.locator('[data-tpl="gptMain"], [data-tpl="gptClean"]').count(), 0);
    assert.match(await p.textContent('[data-tpl="register"]'), /연습 상품입니다[\s\S]*SOLVIA 드론 안테나 연습[\s\S]*검색용 글자/);
    for (const [id, file] of [['#mkPrev', 'detail.jpg'], ['#mkMainPrev', 'main.png']]) {
      const data = await p.evaluate(async s => { const r = await fetch(document.querySelector(s).src); return [...new Uint8Array(await r.arrayBuffer())]; }, id);
      assert.ok(data.length > 5000, id + ' 그림이 비어 있음');
      if (out) fs.writeFileSync(`${out}/${name}-${file}`, Buffer.from(data));
    }
    assert.match(await p.textContent('#mkChk'), /금지 표현 없음/);
    assert.equal(await p.inputValue('#bk_p_6'), '0', '구성품에 실물 사진이 있어야 한다');
    // 손님 눈 검사: 근거 있는 고침만 들어가고, 지어낸 숫자와 표 글은 막는다
    assert.equal(await p.inputValue('#bk_t_3'), '실습과 취미에 씁니다');
    assert.equal(await p.inputValue('#bk_t_2'), '커넥터부터 확인하세요');
    assert.deepEqual([await p.inputValue('#bk_t_5'), await p.inputValue('#bk_b_5')], ['숫자로 확인하세요', '']);
    await p.evaluate(() => { location.hash = '#make'; document.querySelector('#mkChk').textContent = ''; }); await p.click('#mkJudgeUndo');
    await p.waitForFunction(() => document.querySelector('#bk_t_3').value === '이런 곳에 씁니다' && document.querySelector('#mkChk').textContent);
    // 단자 확인 칸: 암수가 분명할 때만, 맞는 쪽을 거꾸로 알려 주지 않게
    const set = v => p.evaluate(v => { const e = document.querySelector('#m_spec'); e.value = '커넥터: ' + v; e.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#mkChk').textContent = ''; document.querySelector('#mkGo').click(); }, v);
    for (const [v, want] of [['RP-SMA 수', /핀이면 맞음 \(RP-SMA/], ['SMA 암', /확인 칸 없음/], ['SMA', /확인 칸 없음/], ['SMA 수-SMA 암', /확인 칸 없음/], ['SMA 수 (꺾임형)', /구멍이면 맞음 \(SMA/]]) {
      await set(v); await p.waitForFunction(() => document.querySelector('#mkChk').textContent); assert.match(await p.textContent('#mkChk'), want, v);
    }
    // 핵심 칸: 배송용 드론처럼 짐 무게별 비행시간을 막대로. 메모에 없는 숫자가 있으면 통째로 뺀다
    const keep = await p.inputValue('#m_spec');
    const fly = async (v3, spec) => { await p.evaluate(([v3, spec]) => {
      const e = document.querySelector('#m_spec'); e.value = spec; e.dispatchEvent(new Event('input', {bubbles: true}));
      window.__key = {t: '짐이 무거울수록 짧게 납니다', b: '배터리 가득, 바람 약할 때', type: 'bars', items: [{k: '짐 없이', v: '40분'}, {k: '짐 5kg', v: '28분'}, {k: '짐 10kg', v: v3}]};
      document.querySelector('#mkSeo').textContent = ''; document.querySelector('#mkAi').click(); }, [v3, spec]);
      await p.waitForFunction(() => document.querySelector('#mkSeo').textContent); await p.evaluate(() => { document.querySelector('#mkChk').textContent = ''; document.querySelector('#mkGo').click(); });
      await p.waitForFunction(() => document.querySelector('#mkChk').textContent); return p.textContent('#mkChk'); };
    const memoFly = '비행시간: 짐 없이 40분, 5kg 28분, 10kg 18분\n무게: 12kg';
    assert.match(await fly('18분', memoFly), /핵심 칸: 짐이 무거울수록/);
    if (out) fs.writeFileSync(`${out}/${name}-key.jpg`, Buffer.from(await p.evaluate(async () => [...new Uint8Array(await (await fetch(document.querySelector('#mkPrev').src)).arrayBuffer())])));
    assert.match(await fly('25분', memoFly), /핵심 칸 없음/);
    await p.evaluate(v => { const e = document.querySelector('#m_spec'); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); }, keep);
    // 메모로 만드는 칸: 적은 것만 나오고, 비우면 이미지가 그만큼 짧아진다
    const info = async (id, v) => { await p.evaluate(([id, v]) => { const e = document.querySelector('#m_' + id); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#mkChk').textContent = ''; document.querySelector('#mkGo').click(); }, [id, v]);
      await p.waitForFunction(() => document.querySelector('#mkChk').textContent); const t = await p.textContent('#mkChk'); return {t, h: Number(t.match(/세로 (\d+)px/)[1])}; };
    const none = await info('when', ''), some = await info('when', '출고: 시험 문구\n두 번째 줄');
    assert.match(none.t, /"언제 받나요\?" 칸 없음/); assert.match(none.t, /어떤 걸 고를까요\?\(가격 칸에 합침\) · 이건 따로 있어야 해요/);
    assert.match(some.t, /언제 받나요\?/); assert.doesNotMatch(some.t, /칸 없음 — 아쎄따/); assert.ok(some.h > none.h + 300);
    assert.match(await p.textContent('#mkSeo'), /언제 받나요\? 출고: 시험 문구 \/ 두 번째 줄/);
    assert.equal((await info('when', '')).h, none.h);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '가로로 넘침');

    // 지피티 장면: 이름으로 제자리에 들어가고, 글자 자리가 어두운 첫 화면은 막고, 대표사진은 늘 실물
    const pic = color => p.evaluate(async c => { const v = document.createElement('canvas'); v.width = 400; v.height = 600; const x = v.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 400, 600); return v.toDataURL('image/png').split(',')[1]; }, color).then(b => Buffer.from(b, 'base64'));
    const topOf = () => p.evaluate(async () => { document.querySelector('#mkChk').textContent = ''; document.querySelector('#mkGo').click(); await new Promise(r => { const t = setInterval(() => { if (document.querySelector('#mkChk').textContent) { clearInterval(t); r(); } }, 30); }); const im = new Image(); im.src = document.querySelector('#mkPrev').src; await im.decode(); const c = document.createElement('canvas'); c.width = 860; c.height = 1400; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return [...x.getImageData(430, 1200, 1, 1).data].slice(0, 3); });
    const n0 = await p.locator('#mkThumbs img').count();
    await p.setInputFiles('#mkFiles', [{name: '장면1.png', mimeType: 'image/png', buffer: await pic('#101010')}]);
    await p.waitForFunction(n => document.querySelectorAll('#mkThumbs img').length === n, n0 + 1);
    assert.match(await p.textContent('#mkThumbs'), /장면1 못 씀/); assert.notDeepEqual((await topOf()).map(v => v < 40), [true, true, true]);
    await p.setInputFiles('#mkFiles', [{name: '장면1_다시.png', mimeType: 'image/png', buffer: await pic('#c8f0c8')}]);
    await p.waitForFunction(n => document.querySelectorAll('#mkThumbs img').length === n, n0 + 2);
    const px = await topOf(); assert.ok(Math.abs(px[0] - 200) < 8 && Math.abs(px[1] - 240) < 8, '장면1이 첫 화면에 없음 ' + px);
    assert.equal(await p.inputValue('#mkMain'), '0');

    // 맞음·안맞음 비교 사진: 둘 다 있어야 핵심 칸에 들어가고 이름을 바꿔 읽지 않는다
    await p.evaluate(() => { window.__key = {t: '단자를 봐 주세요', b: '', type: 'pair', items: [{k: '구멍', v: '', ok: true}, {k: '핀', v: '', ok: false}]}; const e = document.querySelector('#m_spec'); e.value = '재질: 구리'; e.dispatchEvent(new Event('input', {bubbles: true})); document.querySelector('#mkSeo').textContent = ''; document.querySelector('#mkAi').click(); });
    await p.waitForFunction(() => document.querySelector('#mkSeo').textContent);
    const h0 = await info('when', ''); assert.match(h0.t, /비교 사진 없음/); assert.match(await p.textContent('[data-tpl="gptAll"]'), /주문|맞음\.png/);
    const n1 = await p.locator('#mkThumbs img').count();
    await p.setInputFiles('#mkFiles', [{name: '안맞음.png', mimeType: 'image/png', buffer: await pic('#2040ff')}, {name: '맞음.png', mimeType: 'image/png', buffer: await pic('#20c040')}]);
    await p.waitForFunction(n => document.querySelectorAll('#mkThumbs img').length === n, n1 + 2);
    const h1 = await info('when', ''); assert.doesNotMatch(h1.t, /비교 사진 없음/); assert.equal(h1.h - h0.h, 368);
    const [lg, rg] = await p.evaluate(async () => { const im = new Image(); im.src = document.querySelector('#mkPrev').src; await im.decode(); const c = document.createElement('canvas'); c.width = 860; c.height = im.height; const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0);
      const find = (px, f) => { const d = x.getImageData(px, 0, 1, im.height).data; for (let o = 0; o < d.length; o += 4) if (f(d[o], d[o + 1], d[o + 2])) return o / 4; return -1; }; return [find(200, (r, g, b) => g > 170 && r < 60 && b < 90), find(650, (r, g, b) => b > 230 && r < 60 && g < 90)]; });
    assert.ok(lg > 0 && Math.abs(lg - rg) < 4, `맞음은 왼쪽, 안맞음은 오른쪽이어야 한다 ${lg} ${rg}`);

    // 연습 중 앱을 다시 열어도 원래 내용으로 돌아갈 수 있어야 한다
    await p.waitForTimeout(400); await p.reload(); await p.click('.apps a[href="#home"]');
    await p.click('#pracEnd'); await p.waitForTimeout(400);
    assert.deepEqual(await memo(), {name: '진짜 상품', price: '50000'});
    assert.doesNotMatch(await p.textContent('[data-tpl="register"]'), /연습 상품입니다/);
    assert.equal(await p.locator('#mkThumbs img').count(), 0);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('solvia777.v1')).checks.staff_0), true);
    assert.equal(await p.locator('#pracGo').isVisible(), true);
    assert.deepEqual(errs, []);
    await p.close(); console.log('통과', name);
  }
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
