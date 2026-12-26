// 긴 글을 넣어도 상세 이미지의 글이 서로 겹치거나, 밖으로 나가거나, 사라지지 않는지. 모든 색 조합을 본다
// 실행: node solvia777/tests/fit.e2e.cjs [완성 이미지를 저장할 폴더]
const assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), http = require('node:http');
const {chromium} = require('playwright');
const out = process.argv[2];

const base = {store: 'SOLVIA 777 드론 부품 전문 스토어', model: 'SOLVIA-EDU-DRONE-KIT-2027-PRO-MAX', name: '시험 상품', parts: '교육용 드론 프레임 전용 탄소섬유 교체 암 조립 나사 세트 4개, 기체 1개'};
const CASES = {
  '기체': {memo: {...base, kind: '드론 기체', price: '3,500,000원', spec: '크기: 1,150 × 1,150 × 450mm\n프로펠러를 제외한 대각선 모터 사이 거리: 약 650mm 안팎이며 접었을 때는 다름\n무게: 약 2kg\n접었을 때 가장 긴 대각선 길이 안내 항목: 650mm'},
    key: {t: '무게를 보세요', b: '', type: 'bars', items: [{k: '배터리 두 개를 모두 끼운 최대 이륙 무게 기준', v: '12,500g'}, {k: '기체 무게', v: '2,000g'}]}},
  '옵션가': {memo: {...base, kind: '프로펠러', price: '4개 한 세트 묶음 129,000원 / 8개 두 세트 묶음 249,000원', opt: '4개, 8개', parts: '프로펠러 4개', spec: '지름: 5.1인치'},
    key: null},
  // 옵션 이름이 긴 가격 칸과, 구성품 사진 칸의 긴 이름
  '가격칸': {memo: {...base, kind: '프로펠러', price: '두세트묶음8개 999,000원 / 네세트묶음W 1,999원', opt: '4개, 8개', parts: '프로펠러 4개, 교육용 드론 프레임 전용 탄소섬유 교체 암 조립 나사와 예비 고무 댐퍼 세트 4개', spec: '지름: 5.1인치'}, key: null, photo: '구성_프로펠러'},
};
const blocks = () => Array.from({length: 12}, (_, i) => ({t: i ? '드론 부품을 처음 고르시는 분도 헷갈리지 않게 하나씩 확인해 드립니다' : '아주 긴 상품 이름도 첫 화면에서 끝까지 보여야 합니다', b: [1, 8, 10].includes(i) ? '처음 사는데 무엇부터 확인해야 하나요? | 기체에 적힌 규격을 먼저 확인해 주세요.\nSuperLongModelNumberWithoutAnySpaces-XT60-RP-SMA-2400MHz-5800MHz' : [4, 5, 6].includes(i) ? '' : '설명 첫 줄입니다\n설명 둘째 줄은 조금 더 길게 적어서 줄바꿈이 되는지 봅니다', p: ''}));

(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8').replace(/refresh\(\); route\(\);\s*\}\s*<\/script>/, 'refresh(); route(); window.T = {S, renderDetail, THEMES};\n}</script>');
  assert.ok(html.includes('window.T ='));
  const server = http.createServer((_, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), bad = [];
  for (const [name, {memo, key, photo}] of Object.entries(CASES).map(([n, c]) => [n, {photo: null, ...c}])) {
    const p = await b.newPage({viewport: {width: 390, height: 844}}), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(s => {
      localStorage.setItem('solvia777.v1', s);
      const real = CanvasRenderingContext2D.prototype.fillText;
      window.__texts = [];
      CanvasRenderingContext2D.prototype.fillText = function (t, x, y, ...rest) {
        if (this.canvas.width === 860 && this.textBaseline === 'top' && String(t).trim()) {
          const w = this.measureText(t).width, px = +/(\d+)px/.exec(this.font)[1], left = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x;
          window.__texts.push({t: String(t), l: left, r: left + w, top: y, bot: y + px});
        }
        return real.call(this, t, x, y, ...rest);
      };
    }, JSON.stringify({memo, blocks: blocks(), key, theme: 'photo'}));
    await p.goto(`http://127.0.0.1:${server.address().port}/#make`);
    if (photo) {
      const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 600); x.fillStyle = '#101010'; x.fillRect(150, 200, 300, 140); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
      await p.setInputFiles('#mkFiles', {name: photo + '.png', mimeType: 'image/png', buffer: png});
      await p.waitForFunction(() => document.querySelectorAll('#mkThumbs img').length === 1);
    }
    for (const theme of await p.evaluate(() => Object.keys(T.THEMES))) {
      const r = await p.evaluate(async theme => { T.S.theme = theme; window.__texts = []; const c = await T.renderDetail(); return {texts: window.__texts, png: c.toDataURL('image/png').split(',')[1]}; }, theme);
      if (out) fs.writeFileSync(path.join(out, `${name}-${theme}.png`), Buffer.from(r.png, 'base64'));
      const at = `${name}/${theme}`, say = s => bad.push(`${at} ${s}`);
      r.texts.forEach((a, i) => {
        if (a.l < -1 || a.r > 861) say(`밖으로 나감: ${a.t} (${Math.round(a.l)}~${Math.round(a.r)})`);
        r.texts.slice(i + 1).forEach(c => { if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 4 && Math.min(a.bot, c.bot) - Math.max(a.top, c.top) > 8) say(`겹침: [${a.t}] [${c.t}]`); });
      });
      const all = r.texts.map(x => x.t).join('').replace(/\s/g, '');
      const want = [memo.store, memo.model, ...(key ? key.items.map(x => x.k) : []), ...(memo.spec.split('\n').map(l => l.split(':')[0]))];
      want.forEach(w => { if (!all.includes(w.replace(/\s/g, ''))) say(`글이 사라짐: ${w}`); });
    }
    assert.deepStrictEqual(errs, []);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) bad.push(`${name} 휴대폰 화면이 옆으로 ${wide}px 넘침`);
    await p.close();
  }
  await b.close(); server.close();
  console.log(bad.join('\n') || 'OK: 모든 색 조합에서 겹침·넘침·빠진 글 없음');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
