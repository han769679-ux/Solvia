// 아티팩트 빌드(dist/studio-artifact.html) E2E: claude.ai 뷰어가 주는 window.claude(sample, downloads)를 흉내 내
// API 키 없이 근거 → 콘티 → 시안 → 검수 → 이미지 저장까지 돈다. 먼저 npm run build:artifact.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'tests/e2e/out');
const PAGE = fs.readFileSync(path.join(ROOT, 'dist/studio-artifact.html'), 'utf8');
// 아티팩트 뷰어가 감싸는 것과 같은 뼈대
const WRAPPED = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0}[hidden]{display:none!important}</style></head><body>${PAGE}</body></html>`;

const MOCKUP = [
  '## 시안', '```html',
  '<!doctype html><html><head><meta charset="utf-8"><style>section{min-height:500px;padding:24px}.shot{aspect-ratio:4/5;background:#ddd}</style></head><body>',
  '<section><h2>딴 날 바로, 우리 집으로</h2><div class="shot" data-shot="P01">📷 P01 · 수확 바구니</div></section>',
  '<section><h2>제철 달력</h2><p>딸기 12월부터 5월</p></section>',
  '</body></html>', '```', '## 카피 원문', '1. 딴 날 바로', '## 컷리스트', '| P01 | 바구니 |',
].join('\n');

function mockClaude() {
  const calls = [];
  const saves = [];
  window.__calls = calls;
  window.__saves = saves;
  const reply = (turns) => {
    const last = turns[turns.length - 1].content;
    if (last.includes('리서처야')) return { text: '| 주장 | 신호등 |\n|---|---|\n| 수확일 | 🟡 |', truncated: false };
    if (last.includes('[확정한 근거]')) return { text: '| # | 역할 |\n|---|---|\n| 1 | 히어로 |', truncated: false };
    if (last.includes('이어서 써')) return { text: window.__MOCKUP.slice(window.__MOCKUP.length / 2), truncated: false };
    return { text: window.__MOCKUP.slice(0, window.__MOCKUP.length / 2), truncated: true };
  };
  const sample = async (turns, options) => {
    calls.push({ turns, options: { model: options.model, modelTier: options.modelTier, images: options.images?.length ?? 0 } });
    const r = reply(turns);
    await new Promise((res) => setTimeout(res, 30));
    options.onText?.({ text: r.text, delta: r.text });
    return { ...r, modelTierApplied: options.modelTier };
  };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] } });
  const downloads = { save: async ({ filename, data }) => { saves.push({ filename, size: data.size ?? data.length }); return { status: 'saved' }; } };
  window.claude = { use: async (name) => (name === 'sample' ? sample : name === 'downloads' ? downloads : null) };
  window.confirm = () => false; // 뷰어처럼 confirm()은 항상 false
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(WRAPPED); });
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let apiHits = 0;
  await page.route('https://api.anthropic.com/**', (route) => { apiHits += 1; route.abort(); });
  await page.addInitScript(`window.__MOCKUP = ${JSON.stringify(MOCKUP)};`);
  await page.addInitScript(mockClaude);
  await page.goto(`http://localhost:${server.address().port}/`);

  await page.waitForSelector('body.mode-claude');
  await page.click('.apps [data-app=detail]'); // 첫 화면은 홈
  assert.match(await page.textContent('#status'), /Claude 계정으로 실행/);
  await page.click('#open-settings');
  assert.equal(await page.isVisible('#api-key'), false, 'no API key field in artifact mode');
  await page.click('#settings button[value=close]');

  await page.fill('[name=name]', '논산 설향 딸기');
  await page.fill('[name=claim1]', '수확한 날 보낸다');
  await page.setInputFiles('#photos', path.join(ROOT, 'icon-512.png'));
  await page.waitForSelector('#photo-thumbs img');
  assert.equal(await page.isChecked('[name=researchMode][value=chat]'), true, 'chat research is the default');
  await page.check('[name=researchMode][value=quick]');
  await page.click('#product-form button[type=submit]');
  await page.waitForSelector('[data-panel=evidence]:not([hidden]) #evidence-output table');

  await page.fill('[name=coreMessage]', '언제 딴 딸기인지 알고 산다');
  await page.click('#conti-form button[type=submit]');
  await page.waitForSelector('[data-panel=conti]:not([hidden]) #conti-output table');
  await page.click('#make-mockup');
  await page.waitForSelector('[data-panel=mockup]:not([hidden]) .shot-row');
  await page.frameLocator('#preview').locator('text=제철 달력').waitFor();

  const calls = await page.evaluate(() => window.__calls);
  assert.equal(calls[0].options.model, 'claude-opus-5-5');
  assert.equal(calls[0].options.images, 1, 'photo sent with evidence');
  assert.match(calls[0].turns.at(-1).content, /웹 검색을 할 수 없어/);
  assert.equal(calls[1].options.model, 'claude-sonnet-5-5');
  assert.equal(calls[1].turns.filter((t) => t.role === 'assistant').length, 1, 'conti sees evidence answer');
  assert.ok(calls.some((c) => c.turns.at(-1).content.includes('이어서 써')), 'truncated mockup continued');

  // 페이지 안 확인 창: 다시 근거 찾기 → 취소
  await page.click('.steps [data-stage=product]');
  await page.click('#product-form button[type=submit]');
  await page.waitForSelector('#confirm[open]');
  await page.click('#confirm button[value=cancel]');
  assert.equal(await page.evaluate(() => window.__calls.length), calls.length, 'cancel sends nothing');

  await page.click('.steps [data-stage=mockup]');
  await page.locator('.shot-row').first().locator('input[type=file]').setInputFiles(path.join(ROOT, 'icon-512.png'));
  await page.waitForSelector('.shot-row .shot-row__img[style*="background-image"]');
  await page.click('.steps [data-stage=export]');
  for (const box of await page.$$('#checks input')) await box.check();
  await page.click('#capture');
  await page.waitForSelector('#slices a img', { timeout: 60000 });
  await page.click('#slices a');
  await page.click('#export-project');
  await page.waitForFunction(() => window.__saves.length >= 2);
  const saves = await page.evaluate(() => window.__saves);
  assert.equal(saves[0].filename, '상세_01.jpg');
  assert.match(saves[1].filename, /\.studio\.json$/);
  await page.screenshot({ path: path.join(OUT, 'artifact-export.png'), fullPage: true });

  // Claude 채팅에서 웹 검색으로 근거 찾기: 명령문 복사 → 답변 붙여넣기 → 저장
  const callsBefore = await page.evaluate(() => window.__calls.length);
  await page.click('.steps [data-stage=product]');
  await page.check('[name=researchMode][value=chat]');
  await page.click('#product-form button[type=submit]');
  await page.waitForSelector('#confirm[open]');
  await page.click('#confirm button[value=ok]');
  await page.waitForSelector('#chat-research:not([hidden])');
  assert.equal(await page.getAttribute('#chat-open', 'href'), 'https://claude.ai/new');
  await page.click('#chat-show');
  const prompt = await page.inputValue('#chat-prompt');
  assert.match(prompt, /출처 링크를 붙여/);
  assert.match(prompt, /제품 사진 1장/);
  await page.fill('#chat-answer', '짧음');
  await page.click('#chat-save');
  assert.match(await page.textContent('#status'), /답변 전체/);
  await page.fill('#chat-answer', prompt);
  await page.click('#chat-save');
  assert.match(await page.textContent('#status'), /명령문이 붙여/);
  const answer = '| 주장 | 신호등 | 출처 |\n|---|---|---|\n| 수확일 발송 | 🟡 | https://example.org/a |\n\n남길 주장 3개: 수확일 표시, 농가 직송, 제철만';
  await page.fill('#chat-answer', answer);
  await page.click('#chat-save');
  await page.waitForSelector('[data-panel=evidence]:not([hidden]) #evidence-output table');
  assert.match(await page.inputValue('#chat-evidence-check, #chosen-evidence'), /농가 직송/);
  assert.equal(await page.evaluate(() => window.__calls.length), callsBefore, 'chat research spends no in-app Claude call');
  await page.screenshot({ path: path.join(OUT, 'artifact-chat-evidence.png'), fullPage: true });
  await page.fill('[name=coreMessage]', '언제 딴 딸기인지 알고 산다');
  await page.click('#conti-form button[type=submit]');
  await page.waitForSelector('[data-panel=conti]:not([hidden]) #conti-output table');
  const contiCall = (await page.evaluate(() => window.__calls)).at(-1);
  assert.match(contiCall.turns.map((t) => t.content).join('\n'), /example\.org/, 'conti sees pasted evidence');

  // 견적서 PDF도 아티팩트 저장 기능으로 저장되는지
  await page.click('.apps [data-app=docs]');
  await page.waitForSelector('#docs-root .docs-layout');
  await page.locator('#docs-root details fieldset input').nth(1).fill('연습상사');
  await page.click('text=+ 새 거래처');
  await page.locator('#docs-root > .docs-layout > .stack > fieldset input').nth(1).fill('연습거래처');
  const docItem = page.locator('.doc-item').first().locator('input');
  await docItem.nth(0).fill('통신기');
  await docItem.nth(4).fill('5000000');
  const savesBefore = await page.evaluate(() => window.__saves.length);
  await page.click('text=PDF 받기');
  await page.waitForFunction((n) => window.__saves.length > n, savesBefore);
  assert.match((await page.evaluate(() => window.__saves.at(-1))).filename, /^견적서_연습거래처_\d{8}\.pdf$/);

  assert.equal(apiHits, 0, 'artifact mode never calls the API directly');
  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log(`E2E OK (artifact) — ${calls.length} Claude calls, saves: ${saves.map((s) => s.filename).join(', ')}`);
})().catch((e) => { console.error(e); process.exit(1); });
