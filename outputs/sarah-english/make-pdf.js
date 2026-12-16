const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const g of [1, 2, 3]) {
    await p.goto('file://' + __dirname + `/sarah-english-level-test-m${g}.html`, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.pdf({ path: __dirname + `/새라잉글리쉬_중${g}_영어레벨테스트.pdf`, format: 'A4', preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;margin:0 15mm;border-top:1px solid #111;padding-top:4px;text-align:center;font-size:11px;font-weight:700;letter-spacing:2px">새라 잉글리쉬</div>' });
  }
  await b.close();
})();
