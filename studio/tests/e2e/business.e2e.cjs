// 발주 도우미 + 견적서·거래명세표 E2E (연습용 가짜 데이터만 사용).
// 실행: node tests/e2e/business.e2e.cjs   (VIEWPORT=desktop 이면 1440px)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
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

const readXlsx = (file) => JSON.parse(execFileSync('python3', ['-I', '-c', `import openpyxl,sys,json
ws=openpyxl.load_workbook(sys.argv[1]).active
print(json.dumps([[c.value for c in r] for r in ws.iter_rows()],ensure_ascii=False))`, file]).toString());

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const desktop = process.env.VIEWPORT === 'desktop';
  const tag = desktop ? 'desktop' : 'mobile';
  const server = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/`);

  // ----- 발주 도우미 -----
  await page.click('.apps [data-app=orders]');
  await page.waitForSelector('[data-app-section=orders]', { state: 'visible' });
  assert.equal(await page.isVisible('.steps'), false, 'detail steps hidden in orders app');
  assert.equal(await page.$eval('#ord-setup', (d) => d.open), true, 'setup opens when no suppliers');

  const addSupplier = async (name, cutoff, courier) => {
    await page.click('#ord-add-supplier');
    const row = page.locator('#ord-suppliers .ord-row').last();
    await row.locator('input').nth(0).fill(name);
    await row.locator('input').nth(0).dispatchEvent('change');
    await row.locator('input').nth(1).fill(cutoff);
    await row.locator('input').nth(1).dispatchEvent('change');
    await page.locator('#ord-suppliers .ord-row').last().locator('select').selectOption(courier);
  };
  await addSupplier('연습농가', '23:59', '우체국택배');
  await addSupplier('아쎄따', '', 'CJ대한통운');

  await page.click('#ord-add-rule');
  let rule = page.locator('#ord-rules .ord-row').last();
  await rule.locator('input').nth(0).fill('1001');
  await rule.locator('input').nth(0).dispatchEvent('change');
  await page.click('#ord-add-rule');
  rule = page.locator('#ord-rules .ord-row').last();
  await rule.locator('input').nth(1).fill('드론');
  await rule.locator('input').nth(1).dispatchEvent('change');
  await rule.locator('select').nth(0).selectOption({ label: '아쎄따' });

  await page.click('#ord-sample');
  await page.click('#ord-read');
  await page.waitForSelector('#ord-plan .ord-card');
  const planText = await page.textContent('#ord-plan');
  assert.match(planText, /공급처가 연결되지 않은 주문 1건/);
  assert.match(planText, /취소·반품·교환 주문 1건/);
  assert.match(planText, /연습농가 · 2건/);
  assert.match(planText, /아쎄따 · 1건/);

  // 연결 안 된 감귤(3001)을 "내가 직접 발송"으로 연결
  await page.click('text=상품번호 3001 연결하기');
  rule = page.locator('#ord-rules .ord-row').last();
  await rule.locator('select').nth(1).selectOption('self');
  await page.waitForFunction(() => document.querySelector('#ord-plan').textContent.includes('내가 직접 발송(소분) · 1건'));
  assert.doesNotMatch(await page.textContent('#ord-plan'), /연결되지 않은 주문/);

  const farmCard = page.locator('.ord-card', { hasText: '연습농가 · 2건' });
  const message = await farmCard.locator('textarea').inputValue();
  assert.match(message, /^\[쏠비아 발주\]/);
  assert.match(message, /받는 분: 연습고객1/);
  assert.match(message, /주문번호: 2027030200001/);

  const [supplierXlsx] = await Promise.all([page.waitForEvent('download'), farmCard.locator('text=공급처용 엑셀 받기').click()]);
  const supplierFile = path.join(OUT, `${tag}-supplier.xlsx`);
  await supplierXlsx.saveAs(supplierFile);
  const supplierRows = readXlsx(supplierFile);
  assert.equal(supplierRows[0].at(-1), '송장번호');
  assert.equal(supplierRows.length, 3);

  await farmCard.locator('text=보냄 표시').click();
  await page.waitForSelector('text=이미 발주 표시 2건');
  assert.match(await page.textContent('#ord-log'), /발주 보냄 표시: 연습농가 2건/);

  // 송장: 일부만 → 완료 아님
  await page.fill('#ord-reply', '2027030200001 6123-4567-8901\n연습고객2: 612345678902\n9999 612345678999');
  await page.click('#ord-apply-reply');
  assert.match(await page.textContent('#ord-reply-problems'), /9999: 해당 주문을 찾지 못했습니다/);
  assert.match(await page.textContent('#ord-tracking-summary'), /2건 준비, 2건 빠짐 — 완료 아님/);
  for (const [no, tr] of [['2027030200003', '612345678903'], ['2027030200005', '612345678905']]) {
    const input = page.locator('#ord-tracking-table tr', { hasText: no }).locator('input');
    await input.fill(tr);
    await input.dispatchEvent('change');
  }
  assert.match(await page.textContent('#ord-tracking-summary'), /송장 4건 모두 준비됨/);
  await page.screenshot({ path: path.join(OUT, `${tag}-orders.png`), fullPage: !desktop });

  const [shipment] = await Promise.all([page.waitForEvent('download'), page.click('#ord-shipment')]);
  const shipFile = path.join(OUT, `${tag}-shipment.xlsx`);
  await shipment.saveAs(shipFile);
  const shipRows = readXlsx(shipFile);
  assert.deepEqual(shipRows[0], ['상품주문번호', '배송방법', '택배사', '송장번호']);
  assert.deepEqual(shipRows.slice(1).map((r) => [r[0], r[2], r[3]]), [
    ['2027030200001', '우체국택배', '612345678901'],
    ['2027030200002', '우체국택배', '612345678902'],
    ['2027030200003', 'CJ대한통운', '612345678903'],
    ['2027030200005', '우체국택배', '612345678905'],
  ]);

  // 발주 후 취소 → 빨간 경고
  const cancelled = (await page.evaluate(() => document.querySelector('#ord-sample') && true)) && [
    ['상품주문번호', '주문상태', '상품번호', '상품명', '수량', '수취인명', '수취인연락처1', '통합배송지'].join('\t'),
    ['2027030200001', '취소요청', '1001', '논산 설향 딸기', '1', '연습고객1', '010-0000-0001', '서울'].join('\t'),
  ].join('\n');
  await page.fill('#ord-paste', cancelled);
  await page.click('#ord-read');
  await page.waitForSelector('.ord-alert--danger');
  assert.match(await page.textContent('.ord-alert--danger'), /이미 발주한 주문이 취소/);

  // 새로고침해도 설정·기록 유지, 주문 데이터 지우기
  await page.reload();
  await page.waitForSelector('[data-app-section=orders]', { state: 'visible' });
  assert.equal(await page.locator('#ord-suppliers .ord-row').count(), 2);
  await page.click('#ord-clear');
  await page.click('#confirm button[value=ok]');
  await page.waitForFunction(() => document.querySelector('#ord-plan').textContent.includes('아직 읽은 주문이 없습니다'));

  // ----- 견적서·거래명세표 -----
  await page.click('.apps [data-app=docs]');
  await page.waitForSelector('#docs-root .docs-layout');
  const meInputs = page.locator('#docs-root details fieldset input');
  await meInputs.nth(0).fill('123-45-67890');
  await meInputs.nth(1).fill('연습상사');
  await meInputs.nth(2).fill('홍길동');
  await page.click('text=+ 새 거래처');
  const clientInputs = page.locator('#docs-root > .docs-layout > .stack > fieldset input');
  await clientInputs.nth(1).fill('연습거래처');
  const item = page.locator('.doc-item').first().locator('input');
  await item.nth(0).fill('통신기');
  await item.nth(3).fill('2');
  await item.nth(4).fill('5000000');
  const quote = await page.textContent('#doc-sheet');
  assert.match(quote, /견 적 서/);
  assert.match(quote, /연습거래처 귀중/);
  assert.match(quote, /일금 일천일백만 원정 \(₩11,000,000\)/);
  assert.match(quote, /견적 유효기간: 견적일로부터 30일/);
  await page.screenshot({ path: path.join(OUT, `${tag}-quote.png`), fullPage: !desktop });

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.click('text=PDF 받기')]);
  const pdfFile = path.join(OUT, `${tag}-quote.pdf`);
  await pdf.saveAs(pdfFile);
  assert.equal(fs.readFileSync(pdfFile).subarray(0, 4).toString(), '%PDF');
  assert.match(pdf.suggestedFilename(), /^견적서_연습거래처_\d{8}\.pdf$/);

  await page.check('input[name=doc-kind][value=statement]');
  const statement = await page.textContent('#doc-sheet');
  assert.equal((statement.match(/거 래 명 세 표/g) ?? []).length, 2);
  assert.match(statement, /공급받는자 보관용/);
  assert.match(statement, /미수금 0원 — 영수함/);
  await page.fill('input[placeholder="전액 받았으면 합계 금액"]', '1000000');
  assert.match(await page.textContent('#doc-sheet'), /미수금 10,000,000원 — 청구함/);
  await page.screenshot({ path: path.join(OUT, `${tag}-statement.png`), fullPage: !desktop });

  // 사이 앱 전환 후 상세페이지로 돌아오기
  await page.click('.apps [data-app=detail]');
  assert.equal(await page.isVisible('.steps'), true);

  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log(`E2E OK (business ${tag}) — 발주·송장·발송처리 엑셀·견적서 PDF·거래명세표`);
})().catch((e) => { console.error(e); process.exit(1); });
