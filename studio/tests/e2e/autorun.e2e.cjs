// 자동 진행 E2E: 홈의 [자동 진행]으로 키워드 → 마진 → 썸네일 → 상세페이지 제품 정보까지 채워지는지 본다.
// 실행: node tests/e2e/autorun.e2e.cjs  (studio 폴더에서)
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
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, () => resolve(server));
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch();
  const desktop = process.env.VIEWPORT === 'desktop';
  const tag = desktop ? 'desktop' : 'mobile';
  const page = await browser.newPage(desktop ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.click('[data-line=fruit]');
  await page.click('.apps [data-app=home]');

  await page.click('#autorun-open');
  const sheet = page.locator('dialog.autorun-sheet');
  await sheet.locator('button[type=submit]').click();
  assert.match(await sheet.locator('.ord-alert').textContent(), /상품명을 넣어 주세요/);

  await sheet.getByLabel('상품명').fill('연습 사과 선물세트');
  await sheet.getByLabel('산지').fill('강원');
  await sheet.getByLabel('옵션·원가·판매가').fill('12과 27,000 42,900\n15과\t24000\t38900\n20과 20000 32900');
  await sheet.getByLabel('키워드 표').fill('키워드\t총 검색수\t상품수\n사과선물세트\t38100\t52400\n고랭지사과\t6900\t8300\n사과\t246000\t1850000');
  await sheet.getByLabel('수수료율(%)').fill('10.6');
  await sheet.locator('input[type=file]').setInputFiles([path.join(ROOT, 'icon-512.png'), path.join(ROOT, 'icon-192.png')]);
  await sheet.getByLabel(/단계마다 멈추고/).uncheck();
  await page.screenshot({ path: path.join(OUT, `${tag}-autorun-form.png`) });
  await sheet.locator('button[type=submit]').click();

  await page.waitForSelector('.autorun-bar:not([hidden])');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, `${tag}-autorun-running.png`) });
  await page.waitForFunction(() => /자동 진행( 끝|이 멈췄|을 멈췄)/.test(document.querySelector('#status').textContent), null, { timeout: 180000 });
  assert.match(await page.textContent('#status'), /자동 진행 끝/);

  // ③ 상세페이지 ① 제품 정보에 채워졌는지
  assert.equal(await page.inputValue('#product-form [name=name]'), '연습 사과 선물세트');
  assert.equal(await page.inputValue('#product-form [name=volume]'), '12과, 15과, 20과');
  assert.equal(await page.inputValue('#product-form [name=price]'), '12과 42,900원 / 15과 38,900원 / 20과 32,900원');
  assert.equal(await page.inputValue('#product-form [name=attachments]'), '산지: 강원');
  await page.waitForSelector('#photo-thumbs img');
  await page.screenshot({ path: path.join(OUT, `${tag}-autorun-done.png`), fullPage: true });

  // 마진: 옵션 3줄, 순수익 계산됨
  await page.click('.apps [data-app=margin]');
  assert.equal(await page.locator('#margin-root tbody tr').count(), 3);
  assert.equal(await page.inputValue('#margin-root tbody tr >> nth=1 >> input >> nth=1'), '24000');
  assert.match(await page.textContent('#margin-summary'), /실제 순수익/);
  // 기간별 진짜 순수익: 판매금액에서 빼는 돈을 모두 뺀다
  await page.click('#settle-box summary');
  await page.fill('#settle-box [aria-label="판매금액"]', '1,000,000');
  await page.fill('#settle-box [aria-label="광고비"]', '-100000');
  assert.match(await page.textContent('#settle-result'), /진짜 순수익 900,000원 · 순수익률 90\.0%/);
  await page.fill('#settle-box textarea', '주문번호\t구분\t판매액\t판매수수료\n1\t판매\t50,000\t-5,300\n2\t반품\t-10,000\t1,060');
  await page.click('#settle-box >> text=정산표 읽기');
  assert.equal(await page.inputValue('#settle-box [aria-label="판매금액"]'), '50000');
  assert.match(await page.textContent('#settle-paste-note'), /판매 1건·반품 1건/);
  await page.screenshot({ path: path.join(OUT, `${tag}-settle.png`), fullPage: true });

  // 키워드: 후보가 나옴
  await page.click('.apps [data-app=keyword]');
  assert.ok(await page.locator('.keyword-title__text').count() >= 1);

  // 멈추기: 다시 시작해 바로 멈추면 멈춤 안내
  await page.click('.apps [data-app=home]');
  await page.click('#autorun-open');
  await sheet.getByLabel('상품명').fill('멈춤 연습');
  await sheet.getByLabel('옵션·원가·판매가').fill('1kg');
  await sheet.locator('input[type=file]').setInputFiles(path.join(ROOT, 'icon-192.png'));
  await sheet.getByLabel(/단계마다 멈추고/).uncheck();
  await sheet.locator('button[type=submit]').click();
  await page.click('.autorun-bar button');
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('자동 진행을 멈췄습니다'));

  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log(`E2E OK (autorun ${tag})`, ' — 키워드·마진·썸네일·상세페이지 제품 정보, 멈추기');
})().catch((e) => { console.error(e); process.exit(1); });
