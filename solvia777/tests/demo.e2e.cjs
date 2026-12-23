// 시연 버튼 하나로 끝까지 가는지. 클로드가 답할 때 / 답이 없을 때 / 연결이 없을 때
// 실행: node solvia777/tests/demo.e2e.cjs [결과 폴더]
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {chromium} = require('playwright');
const out = process.argv[2];
(async () => {
  const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); fs.createReadStream(path.resolve(__dirname, '../index.html')).pipe(res); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch();
  await Promise.all(['answers', 'silent', 'offline'].map(async mode => {
    const p = await (await b.newContext({viewport: mode === 'silent' ? {width: 390, height: 844} : {width: 1280, height: 900}})).newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(mode => {
      if (!localStorage.getItem('solvia777.v1')) localStorage.setItem('solvia777.v1', JSON.stringify({memo: {name: '진짜 상품'}}));
      window.__demoWait = 1500;
      if (mode === 'offline') return;
      const never = () => new Promise(() => {}), sample = async () => ({text: ''});
      sample.limits = async () => ({webSearch: true, images: true});
      sample.json = mode === 'silent' ? never : async q => q.startsWith('손님 눈 검사') ? {score: 70, fix: []}
        : q.includes('"rows":[{"p"') ? {rows: [{p: '방향이 달랐다', a: '두 방향을 넣음', b: '3'}]}
        : q.includes('"blocks"') ? {key: null, blocks: Array.from({length: 12}, (_, i) => ({t: '클로드가 쓴 제목 ' + 'ABCDEFGHIJKL'[i], b: '설명'}))} : {names: [{name: '드론 프로펠러', why: ''}], tags: []};
      window.claude = {use: async n => n === 'sample' ? sample : {save: async () => {}}};
    }, mode);
    await p.goto(`http://127.0.0.1:${server.address().port}/#home`);
    if (mode !== 'offline') await p.waitForFunction(() => document.querySelector('#aiState').textContent.includes('연결됨'));
    // 리허설 뒤 다시 눌러도 되어야 하므로 두 번 돌린다
    for (let n = 0; n < 2; n++) {
      if (n) await p.evaluate(() => { location.hash = '#home'; });
      await p.click('#demoGo');
      await p.waitForFunction(() => !document.querySelector('.arband').hidden);
      await p.waitForFunction(() => document.querySelector('.arband').hidden && !document.querySelector('#demoGo').disabled, null, {timeout: 25000});
      assert.equal(await p.evaluate(() => location.hash), '#make', mode);
      assert.equal(await p.locator('#mkPrev').isVisible(), true, mode);
      assert.equal(await p.locator('#mkThumbs img').count(), 5, mode);
      assert.match(await p.inputValue('#bk_t_0'), mode === 'answers' ? /클로드가 쓴/ : /또 해 드셨죠/, mode);
    }
    if (out && mode === 'offline') fs.writeFileSync(`${out}/demo-detail.jpg`, Buffer.from(await p.evaluate(async () => [...new Uint8Array(await (await fetch(document.querySelector('#mkPrev').src)).arrayBuffer())])));
    if (out) { await p.screenshot({path: `${out}/demo-${mode}.png`}); if (mode === 'offline') { await p.evaluate(() => { location.hash = '#home'; }); await p.waitForTimeout(300); await p.screenshot({path: `${out}/demo-home.png`}); } }
    await p.evaluate(() => { location.hash = '#home'; }); await p.click('#pracEnd'); await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('solvia777.v1')).memo.name), '진짜 상품', '원래 내용이 돌아와야 한다');
    assert.deepEqual(errs, [], mode); console.log('통과', mode);
  }));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
