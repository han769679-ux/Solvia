// 전체 흐름 E2E: Claude API를 가짜 SSE 응답으로 바꿔 근거 → 콘티 → 시안 → 이미지 내보내기를 끝까지 돈다.
// 실행: node tests/e2e/flow.e2e.cjs  (studio 폴더에서)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'tests/e2e/out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
      const file = path.join(ROOT, rel.endsWith('/') ? `${rel}index.html` : rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, () => resolve(server));
  });
}

const MOCKUP_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font-family:sans-serif;background:#fff}section{min-height:640px;padding:24px;border-bottom:1px solid #eee}
.shot{width:100%;aspect-ratio:4/5;background:#ddd;display:grid;place-items:center;text-align:center}
.count{font-size:48px;font-weight:700}h2{margin:0 0 12px}</style></head><body>
<section><h2>딴 날 바로, 우리 집으로</h2><div class="shot" data-shot="P01">📷 P01 · 수확 바구니</div></section>
<section><h2>유통비용 약 <span class="count" data-to="49">49</span>%</h2><div class="shot" data-shot="G01" style="aspect-ratio:1/1">🎬 G01 · 그래프</div></section>
<section><h2>사전 신청</h2><p>아이 면역에 좋은 가정·가게·농가</p></section>
<script>
document.querySelectorAll('.count').forEach(function(e){var n=0,t=+e.dataset.to;e.textContent='0';var id=setInterval(function(){n+=7;e.textContent=Math.min(n,t);if(n>=t)clearInterval(id)},30)});
</script></body></html>`;

const REPLIES = {
  evidence: '| 주장 | 신호등 |\n|---|---|\n| 수확일 발송 | 🟡 노랑 |\n\n남길 주장 3개: 1. 수확일 표시',
  conti: '| # | 역할 | 카피 |\n|---|---|---|\n| 1 | 히어로 | 딴 날 바로 |',
  mockup: `## 시안\n\`\`\`html\n${MOCKUP_HTML}\n\`\`\`\n## 카피 원문\n1. 딴 날 바로\n## 컷리스트\n| 컷 | 장면 |\n|---|---|\n| P01 | 수확 바구니 |`,
};

function sse(text) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const usage = { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const chunks = text.match(/[\s\S]{1,200}/g) || [''];
  return [
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ...chunks.map((t) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 500 } }),
    ev('message_stop', {}),
  ].join('');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const desktop = process.env.VIEWPORT === 'desktop';
  const context = await browser.newContext({ viewport: desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 } });
  const tag = desktop ? 'desktop' : 'mobile';
  const shot = (name) => page.screenshot({ path: path.join(OUT, `${tag}-${name}.png`), fullPage: !desktop });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    const body = route.request().postDataJSON();
    requests.push({ headers: route.request().headers(), body });
    const last = JSON.stringify(body.messages.at(-1).content);
    const kind = last.includes('리서처야') ? 'evidence' : last.includes('[확정한 근거]') ? 'conti' : 'mockup';
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: sse(REPLIES[kind]) });
  });

  await page.goto(base);
  await page.click('.apps [data-app=detail]'); // 첫 화면은 홈
  await page.click('#open-settings');
  await page.fill('#api-key', 'sk-ant-test-key');
  await page.click('#save-settings');

  await page.fill('[name=category]', '제철 과일(딸기)');
  await page.fill('[name=name]', '논산 설향 딸기');
  await page.fill('[name=claim1]', '수확한 날 보낸다');
  await page.setInputFiles('#photos', path.join(ROOT, 'icon-512.png'));
  await page.waitForSelector('#photo-thumbs img');
  await shot('1-product');
  await page.click('#product-form button[type=submit]');
  await page.waitForSelector('[data-panel=evidence]:not([hidden]) #evidence-output table');

  const first = requests[0];
  assert.equal(first.headers.authorization, 'Bearer sk-ant-test-key');
  assert.match(first.headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.equal(first.body.model, 'claude-opus-5-5', 'auto: evidence on Opus');
  assert.equal(first.body.fallbacks, 'default');
  assert.deepEqual(first.body.thinking, { type: 'adaptive' });
  assert.equal(first.body.tools[0].type, 'web_search_20260209');
  assert.equal(first.body.messages[0].content[0].type, 'image');
  await shot('2-evidence');

  await page.fill('#chosen-evidence', '확정: 수확일 표시 🟢');
  await page.fill('[name=coreMessage]', '언제 딴 딸기인지 알고 산다');
  await page.click('#conti-form button[type=submit]');
  await page.waitForSelector('[data-panel=conti]:not([hidden]) #conti-output table');
  const contiReq = requests[1].body;
  assert.equal(contiReq.messages.length, 3, 'user, assistant, user');
  assert.match(JSON.stringify(contiReq.messages[2]), /확정: 수확일 표시/);
  assert.equal(contiReq.tools.length, 0);
  assert.equal(contiReq.model, 'claude-sonnet-5-5', 'auto: conti on Sonnet');

  await page.click('#make-mockup');
  await page.waitForSelector('[data-panel=mockup]:not([hidden]) .shot-row');
  assert.equal(await page.locator('.shot-row').count(), 2);
  const frame = page.frameLocator('#preview');
  await frame.locator('text=딴 날 바로, 우리 집으로').waitFor();
  await page.locator('.shot-row').first().locator('input[type=file]').setInputFiles(path.join(ROOT, 'icon-512.png'));
  await page.waitForSelector('.shot-row .shot-row__img[style*="background-image"]');
  const gifPath = path.join(OUT, 'tiny.gif');
  fs.writeFileSync(gifPath, Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64'));
  await page.locator('.shot-row').nth(1).locator('input[type=file]').setInputFiles(gifPath);
  await page.waitForFunction(() => document.querySelectorAll('.shot-row .shot-row__img[style*="background-image"]').length === 2);
  // 🎬 컷에는 휴대폰 영상을 넣어도 GIF로 바뀐다
  const videoPath = path.join(OUT, 'clip.webm');
  require('node:child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=15:d=1', '-c:v', 'libvpx', videoPath]);
  await page.locator('.shot-row').nth(1).locator('input[type=file]').setInputFiles(videoPath);
  await page.waitForFunction(() => /GIF로 바꿔 넣었습니다/.test(document.querySelector('#status').textContent), null, { timeout: 30000 });
  assert.match(await page.locator('.shot-row').nth(1).locator('.shot-row__img').getAttribute('style'), /data:image\/gif/);
  await shot('3-mockup');
  assert.deepEqual(await page.$$eval('[data-panel]', (ps) => ps.filter((p) => p.offsetParent !== null).map((p) => p.dataset.panel)), ['mockup'], 'only the current panel is visible');

  // 미리보기 iframe은 API 키가 있는 저장소에 접근할 수 없어야 한다
  const leaked = await page.frames().find((f) => f !== page.mainFrame()).evaluate(() => { try { return localStorage.getItem('studio.apiKey'); } catch (e) { return 'blocked'; } });
  assert.equal(leaked, 'blocked');

  // 손님 눈 검사: 과일 핵심 걱정을 담아 보내고, 넣어 둔 사진과 버튼이 그대로 살아 있어야 한다
  await page.click('#customer-eye');
  await page.waitForFunction(() => document.querySelector('#live').hidden && !document.querySelector('#customer-eye').disabled);
  assert.equal(requests.length, 4);
  assert.match(JSON.stringify(requests[2].body.messages.at(-1)), /핵심 칸[\s\S]*무르지 않고/);
  assert.match(JSON.stringify(requests[3].body.messages.at(-1)), /까다로운 손님[\s\S]*무르지 않고/);
  assert.equal(await page.locator('.shot-row .shot-row__img[style*="background-image"]').count(), 2, '사진이 남아 있어야 한다');

  await page.click('.steps [data-stage=export]');
  assert.equal(await page.isDisabled('#capture'), true, 'checklist gates capture');
  assert.match(await page.textContent('#risky'), /면역/);
  assert.equal(await page.isHidden('#placeholder-warn'), true);
  await page.fill('#notice-form [name=origin]', '국산(충남 논산)');
  for (const box of await page.$$('#checks input')) await box.check();
  assert.equal(await page.isDisabled('#capture'), false);
  await page.click('#capture');
  page.on('console', (m) => process.env.DEBUG && console.log('console:', m.text()));
  await page.waitForSelector('#slices a img', { timeout: 60000 }).catch(async (e) => { console.error('status:', await page.textContent('#status')); throw e; });
  const names = await page.$$eval('#slices a', (as) => as.map((a) => a.download));
  assert.ok(names.some((n) => n.endsWith('.gif')), `gif slice expected: ${names}`);
  const sizes = await page.$$eval('#slices a', (as) => Promise.all(as.filter((a) => a.download.endsWith('.jpg')).map((a) => { const img = a.querySelector('img'); return img.decode().then(() => [img.naturalWidth, img.naturalHeight]); })));
  assert.ok(sizes.length >= 1);
  sizes.forEach(([w, h]) => { assert.equal(w, 860); assert.ok(h <= 2000 && h > 0); });
  await shot('4-export');
  const firstSlice = await page.getAttribute('#slices a', 'href');
  fs.writeFileSync(path.join(OUT, `${tag}-5-slice-01.jpg`), Buffer.from(firstSlice.split(',')[1], 'base64'));
  // 캡처본에는 스크립트가 돌지 않은 최종값(49)이 찍혀야 한다: 첫 조각을 브라우저에서 OCR 대신 픽셀 비교 없이 확인하기 어려우므로
  // 캡처 문서에 스크립트가 남지 않는지 직접 확인한다.
  const captureDoc = await page.evaluate(async () => (await import('./js/frame.js')).buildCaptureDoc('<html><head></head><body><p onclick="x()">a</p><a href="javascript:1">b</a><script>1</script></body></html>'));
  assert.doesNotMatch(captureDoc, /<script|onclick|javascript:/i);

  // 새로고침해도 프로젝트가 남아 있어야 한다
  await page.reload();
  await page.waitForSelector('[data-panel=export]:not([hidden])');
  assert.match(await page.inputValue('[name=name]'), /논산 설향 딸기/);
  assert.equal(await page.inputValue('#notice-form [name=origin]'), '국산(충남 논산)');

  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log(`E2E OK (${tag}) — ${names.join(', ')}`);
})().catch((e) => { console.error(e); process.exit(1); });
