// 실행: node report-master/tests/app.e2e.cjs <결과 폴더>  (먼저 npm run build). Claude·저장 연결은 흉내 낸 것이다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const out = process.argv[2];
const dist = path.join(__dirname, '../dist');
const SOURCE = '산림 드론방제 용역 끝남. 2026-03-02부터 11월 30일까지. 시청 산림녹지과가 발주. 계획 1,200ha인데 1,250ha 했음. 6월에 비가 많이 와서 5일 밀렸고 7월에 인력 2명 더 넣어 따라잡음. 내년 3월에 정기점검 하기로 함';
const DRAFT = `# 산림 드론방제 용역 결과보고서

> 산림 드론방제 용역의 추진 결과를 보고하고자 함

## 보고 개요

### 용역 개요

- 용역명: 산림 드론방제 용역
- 발주기관: 시청 산림녹지과
- 수행업체: 쏠비아(SOLVIA)
- 용역기간: 2026.03.02 ~ 11. 30.
- 계약금액: 금 ○○원

## 추진 배경

### 추진 근거

- 산림녹지과 발주에 따른 용역 수행

## 추진 실적

### 과업별 실적

| 과업 | 계획 | 실적 | 달성률 | 비고 |
| --- | --- | --- | --- | --- |
| 드론방제 | 1,200ha | 1,250ha | 104.2% | ○○ |

## 문제점 및 조치

### 공정 지연

- 6월 강우로 작업 5일 지연
  - 조치: 7월 인력 2명 추가 투입으로 공정 회복

## 향후 계획

### 후속 일정

- 내년 3월 정기점검 실시

## 붙임

- ○○ 1부.`;

(async () => {
  const server = http.createServer((q, r) => {
    const f = path.join(dist, q.url === '/' ? 'index.html' : q.url);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8');
    return r.end(fs.readFileSync(f));
  }).listen(0);
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(draft => {
    window.calls = [];
    const sample = async (prompt, { onText }) => {
      if (prompt.includes('번호=새 글')) {
        const [, n] = prompt.split('[견본]\n')[1].match(/\[(\d+)\][^|\n]*보고/);
        return { text: `${n}=바꾼 보고서 <제목> & 확인\n99999=없는 칸`, truncated: false };
      }
      window.calls.push(prompt);
      const text = window.calls.length === 1 ? '작성했습니다.\n\n' + draft.replace('정기점검 실시', '상생의 여정!') : draft.replace('104.2%', '○○');
      onText({ text, delta: text });
      return { text, truncated: false };
    };
    const downloads = { save: async ({ filename, data }) => { window.saved = { filename, bytes: [...new Uint8Array(await data.arrayBuffer())] }; } };
    window.claude = { use: async n => ({ sample, downloads })[n] ?? null };
  }, DRAFT);
  await page.goto(url);
  const ready = () => page.waitForSelector('#desk img');
  await ready();
  await page.screenshot({ path: `${out}/1-start.png`, fullPage: true });

  await page.click('#write');
  assert.match(await page.textContent('#status'), /붙여넣어/);
  await page.fill('#src', SOURCE);
  await page.click('#write');
  await page.waitForSelector('#status.good');
  assert.equal(await page.evaluate(() => window.calls.length), 2, '점검에서 걸리면 한 번 다듬는다');
  const fix = await page.evaluate(() => window.calls[1]);
  assert.match(fix, /"104.2": 붙여넣은 글에 없는 숫자/);
  assert.match(fix, /"여정"/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/2-written.png`, fullPage: true });
  assert.doesNotMatch(await page.textContent('#checks'), /고칠 것/);

  const jpg = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2250; const g = c.getContext('2d'); g.fillStyle = '#3f7d4e'; g.fillRect(0, 0, 3000, 2250); g.fillStyle = '#f4d35e'; g.fillRect(2700, 1950, 300, 300); return c.toDataURL('image/jpeg').split(',')[1]; });
  await page.setInputFiles('#pics', ['a', 'b', 'c'].map(n => ({ name: `${n}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') })));
  await page.waitForSelector('#photos div:nth-child(3)');
  await page.fill('#photos input', '방제 전 전경');

  const save = async name => {
    await page.evaluate(() => { window.saved = null; });
    await page.click('#save');
    await page.waitForFunction(() => window.saved);
    const zip = await page.evaluate(async () => { const z = await Kordoc.JSZip.loadAsync(new Uint8Array(window.saved.bytes)); const [f] = Object.keys(z.files); return { f, b: await z.file(f).async('base64') }; });
    assert.match(zip.f, /\.hwpx$/);
    fs.writeFileSync(`${out}/${name}.hwpx`, Buffer.from(zip.b, 'base64'));
  };
  await save('result');

  await page.click('#edit');
  await page.fill('#md', (await page.inputValue('#md')).replace('내년 3월 정기점검 실시', '내년 3월 정기점검 추진'));
  await page.waitForTimeout(900);
  await save('edited');
  await page.setInputFiles('#doc', `${out}/edited.hwpx`);
  await page.waitForSelector('#status.good');
  assert.match(await page.inputValue('#src'), /정기점검 추진/, '저장한 한글 파일을 다시 읽는다');

  await page.click('#tabs button:nth-child(11)');
  await page.click('#kinds button:nth-child(3)');
  assert.equal(await page.textContent('#h-write'), 'ASF 작업일지');
  assert.equal(await page.getAttribute('#tabs button:nth-child(11)', 'aria-selected'), 'true');
  await page.waitForTimeout(700);
  await save('asf');

  await page.click('#kinds button:nth-child(1)');
  await page.setInputFiles('#tpl', `${out}/result.hwpx`);
  await page.waitForSelector('#desk >> text=글 칸');
  await page.click('#write');
  await page.waitForSelector('.changes input');
  assert.equal((await page.$$('.changes input')).length, 1);
  await page.evaluate(() => { window.saved = null; });
  await page.click('#save');
  await page.waitForFunction(() => window.saved);
  const made = await page.evaluate(async () => { const z = await Kordoc.JSZip.loadAsync(new Uint8Array(window.saved.bytes)); const [f] = Object.keys(z.files); const r = await Kordoc.parseHwpx(await z.file(f).async('arraybuffer')); return r.markdown; });
  assert.match(made, /바꾼 보고서 .*제목.*확인/, '견본의 글 칸만 바꿔 저장한다');
  assert.match(made, /추진 실적/);

  for (const [i, id] of ['plan', 'review', 'brief', 'minutes', 'letter', 'bizletter', 'trip', 'result', 'gov', 'dronelog', 'wildlife'].entries()) {
    await page.click(`#tabs button:nth-child(${i + 1})`);
    await page.waitForTimeout(500);
    if (id !== 'result') await save(id);
  }
  await page.click('#tabs button:nth-child(12)');
  await page.waitForSelector('#desk .slide');
  await page.evaluate(() => { window.saved = null; });
  await page.click('#save');
  await page.waitForFunction(() => window.saved);
  assert.match(await page.evaluate(() => window.saved.filename), /\.pptx$/);
  fs.writeFileSync(`${out}/assetta.pptx`, Buffer.from(await page.evaluate(() => window.saved.bytes)));
  assert.doesNotMatch(await page.textContent('#desk'), /undefined/);
  await page.screenshot({ path: `${out}/4-slides.png`, fullPage: true });
  await page.reload();
  await page.waitForSelector('#desk .slide');
  assert.equal(await page.getAttribute('#tabs button:nth-child(12)', 'aria-selected'), 'true', '다시 열어도 이어진다');
  await page.click('#tabs button:nth-child(8)');
  assert.match(await page.inputValue('#md'), /정기점검 추진/);

  // 설치한 앱: 한글 파일을 바로 쓰고, 같은 이름은 덮어쓰지 않는다
  const app = await browser.newPage();
  app.on('pageerror', e => errors.push(e.message));
  await app.addInitScript(() => {
    window.disk = { '~/Downloads': 1 };
    window.opened = [];
    window.refuse = false;
    const guard = () => { if (window.refuse) throw new Error('EPERM: no'); };
    const desktop = {
      app: { dock: { setIcon: async () => ({ written: true }) } },
      permissions: { state: async () => (window.refuse ? 'denied' : 'granted'), manage: async () => { window.managed = true; } },
      fs: { exists: async p => { guard(); return p in window.disk; }, mkdir: async () => {}, writeFile: async (p, d) => { window.disk[p] = [...d.slice(0, 2)]; } },
      shell: { openPath: async p => { window.opened.push(p); } },
    };
    const downloads = { save: async ({ filename }) => { window.zip = filename; } };
    window.claude = { use: async n => ({ desktop, downloads })[n] ?? null };
  });
  await app.goto(url);
  await app.waitForSelector('#desk img');
  assert.equal(await app.textContent('#save'), '한글로 저장하고 열기');
  for (let n = 1; n <= 2; n += 1) { await app.click('#save'); await app.waitForFunction(k => window.opened.length === k, n); }
  assert.deepEqual(await app.evaluate(() => window.opened), ['~/Downloads/용역 결과보고서.hwpx', '~/Downloads/용역 결과보고서 (2).hwpx']);
  assert.deepEqual(await app.evaluate(() => window.disk['~/Downloads/용역 결과보고서.hwpx']), [0x50, 0x4b]);
  assert.equal(await app.evaluate(() => window.zip), undefined);
  await app.evaluate(() => { window.refuse = true; });
  await app.click('#save');
  await app.waitForFunction(() => window.zip);
  assert.equal(await app.evaluate(() => window.managed), true);

  await page.setViewportSize({ width: 360, height: 780 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/3-phone.png` });
  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
