const { chromium } = require('playwright');
(async () => {
  const OPTS = { format: 'A4', preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;margin:0 15mm;border-top:1px solid #111;padding-top:4px;text-align:center;font-size:11px;font-weight:700;letter-spacing:2px">새라 잉글리쉬</div>' };
  const b = await chromium.launch(); const p = await b.newPage();
  for (const g of [1, 2, 3]) {
    for (const [src, out] of [[`sarah-english-level-test-L${g}`, `새라잉글리쉬_영어레벨테스트_Level${g}`], [`sarah-english-answer-L${g}`, `새라잉글리쉬_정답지_Level${g}`]]) {
      await p.goto('file://' + __dirname + `/${src}.html`, { waitUntil: 'networkidle' });
      await p.evaluate(() => document.fonts.ready);
      await p.pdf({ path: __dirname + `/${out}.pdf`, ...OPTS });
    }
  }
  await b.close();
})();
