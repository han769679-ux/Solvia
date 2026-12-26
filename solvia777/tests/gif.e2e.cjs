// 영상 → 3초 GIF → 상세 이미지 사이에 넣기. 777과 요셉의 사무실 둘 다 본다. ffmpeg가 있어야 한다
// 실행: node solvia777/tests/gif.e2e.cjs [결과 폴더]
const assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), http = require('node:http');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '../..'), dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'gif-'));
const clip = (name, size, sec, extra = '') => { const f = path.join(dir, name); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=s=${size}:r=30:d=${sec}${extra}`, '-c:v', 'libvpx', '-b:v', '6M', f]); return f; };
const probe = f => { const [w, h, n] = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'csv=p=0', f]).toString().trim().split(',').map(Number); const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]); return {w, h, n, d}; };
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml'};

(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const wide = clip('wide.webm', '1280x720', 5), tall = clip('tall.webm', '720x1280', 2), noisy = clip('noisy.webm', '1280x720', 4, ',noise=alls=40:allf=t');
  const b = await chromium.launch();
  for (const width of [390, 1280]) {
    const p = await b.newPage({viewport: {width, height: 900}}), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { window.__saved = []; window.claude = {use: async n => n === 'downloads' ? {save: async f => { window.__saved.push({name: f.filename, bytes: [...new Uint8Array(await f.data.arrayBuffer())]}); }} : null};
      if (!localStorage.getItem('solvia777.v1')) localStorage.setItem('solvia777.v1', JSON.stringify({memo: {name: '시험 안테나', kind: '안테나', model: 'T1', spec: '커넥터: SMA 수'}, blocks: Array.from({length: 12}, () => ({t: '제목', b: '설명', p: ''})), theme: 'photo'})); });
    await p.goto(base + '/solvia777/index.html#make');
    const ready = async old => { await p.waitForFunction(o => /준비됨|읽을 수 없|넣어 주세요/.test(document.querySelector('#gifState1').textContent) && document.querySelector('#gifPrev1').src !== o, old || '', {timeout: 90000}); return p.textContent('#gifState1'); };
    const make = async () => { await p.evaluate(() => { document.querySelector('#mkChk').textContent = ''; }); await p.click('#mkGo'); await p.waitForFunction(() => document.querySelector('#mkChk').textContent); };
    const saved = async () => { await p.evaluate(() => { window.__saved = []; }); await p.click('#mkSave'); let n = -1, seen = 0; while (!seen || seen !== n) { n = seen; await p.waitForTimeout(700); seen = await p.evaluate(() => window.__saved.length); } return p.evaluate(() => window.__saved); };

    await make(); const plain = await saved(); assert.deepEqual(plain.map(f => f.name), ['T1_860.jpg']);
    const write = (f, tag) => { const o = path.join(dir, `${width}-${tag}-${f.name}`); fs.writeFileSync(o, Buffer.from(f.bytes)); return o; };
    const full = probe(write(plain[0], 'plain'));

    // 사진 칸에 섞어 넣어도 영상은 GIF 칸으로 간다. 이미 만든 상세 이미지에 바로 들어간다
    await p.setInputFiles('#mkFiles', wide); assert.match(await ready(), /준비됨/); await make();
    const three = await saved(); assert.deepEqual(three.map(f => f.name), ['T1_860_1.jpg', 'T1_860_2.gif', 'T1_860_3.jpg']);
    const [top, gif, bottom] = three.map(f => probe(write(f, 'wide')));
    assert.deepEqual([gif.w, gif.h, gif.n], [860, 484, 30]); assert.ok(Math.abs(gif.d - 3) < 0.11, 'GIF 길이 ' + gif.d);
    assert.ok(three[1].bytes.length <= 5 * 1024 * 1024); assert.equal(top.h + bottom.h, full.h); assert.ok(top.h > 500 && bottom.h > 100);
    assert.match(await p.textContent('[data-tpl="register"]'), /_860_1\.jpg, _860_2\.gif, _860_3\.jpg/);
    if (process.argv[2]) { await p.locator('#gifPanel').screenshot({path: `${dir}/${width}-panel.png`}); await p.evaluate(() => { document.querySelector('.prevbox').style.maxHeight = 'none'; }); await p.locator('.prevbox').screenshot({path: `${dir}/${width}-prev.png`}); }
    // 자리를 바꾸면 나누는 곳이 달라진다
    await p.selectOption('#gifAt1', '11'); await make(); const moved = probe(write((await saved())[0], 'moved')); assert.ok(moved.h > top.h);
    // 시작 초를 바꾸면 다른 장면
    const old = await p.getAttribute('#gifPrev1', 'src'); await p.fill('#gifStart1', '0'); await p.dispatchEvent('#gifStart1', 'change'); await ready(old);
    // 세로 영상은 정사각형, 짧으면 있는 만큼
    const o2 = await p.getAttribute('#gifPrev1', 'src'); await p.fill('#gifStart1', ''); await p.setInputFiles('#gifFile1', tall); await ready(o2); await make();
    const sq = probe(write((await saved())[1], 'tall')); assert.deepEqual([sq.w, sq.h, sq.n], [860, 860, 20]);
    // 거친 영상도 10MB를 넘겨 내보내지 않는다
    const o3 = await p.getAttribute('#gifPrev1', 'src'); await p.setInputFiles('#gifFile1', noisy);
    await p.waitForFunction(o => /10MB를 넘습니다/.test(document.querySelector('#gifState1').textContent) || document.querySelector('#gifPrev1').src !== o, o3, {timeout: 120000}); console.log(' 거친 영상:', await p.textContent('#gifState1'));
    // 읽을 수 없는 영상은 이유를 말하고, 먼저 넣은 GIF는 남긴다
    await p.setInputFiles('#gifFile1', {name: 'bad.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video')});
    await p.waitForFunction(() => /읽을 수 없습니다/.test(document.querySelector('#gifState1').textContent)); assert.equal(await p.isVisible('#gifPrev1'), true);
    // 영상 셋을 한꺼번에 넣으면 빈 칸에 차례로 들어가고, 자리 순서대로 일곱 파일로 나뉜다
    await p.click('#gifDel1'); await p.setInputFiles('#mkFiles', [tall, wide, tall]);
    await p.waitForFunction(() => [1, 2, 3].every(n => /준비됨/.test(document.querySelector('#gifState' + n).textContent)), null, {timeout: 90000}); await make();
    const names = f => f.map(x => x.name.replace('T1_860_', '')), seven = await saved();
    assert.deepEqual(names(seven), ['1.jpg', '2.gif', '3.jpg', '4.gif', '5.jpg', '6.gif', '7.jpg']);
    const sizes = seven.map(f => probe(write(f, 'seven'))); assert.equal(sizes.filter((_, i) => i % 2 === 0).reduce((s, f) => s + f.h, 0), full.h);
    // 1번은 위에서 12번째 블록 다음으로 옮겼으니 맨 뒤, 가로 영상(2번 칸)이 맨 앞
    assert.deepEqual([sizes[1].h, sizes[3].h, sizes[5].h], [484, 860, 860]);
    assert.match(await p.textContent('[data-tpl="register"]'), /_860_6\.gif, _860_7\.jpg인 파일 7개/);
    assert.equal(await p.locator('#mkPrevMore img').count(), 6);
    if (process.argv[2]) await p.locator('#gifPanel').screenshot({path: `${dir}/${width}-panel3.png`});
    // 네 번째 영상은 넣지 않고 알려 준다
    await p.setInputFiles('#mkFiles', wide); await p.waitForFunction(() => /모두 찼습니다/.test(document.querySelector('.toast').textContent));
    // 같은 자리에 둘이면 빈 그림 없이 GIF가 이어진다
    await p.selectOption('#gifAt3', '2'); await make(); assert.deepEqual(names(await saved()), ['1.jpg', '2.gif', '3.gif', '4.jpg', '5.gif', '6.jpg']);
    // 다시 열어도 자리는 남는다
    await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('solvia777.v1')).gifAts), [11, 2, 2]);
    // 빼면 원래처럼 한 장
    for (const n of [1, 2, 3]) await p.click('#gifDel' + n); await make(); assert.deepEqual((await saved()).map(f => f.name), ['T1_860.jpg']);
    assert.doesNotMatch(await p.textContent('[data-tpl="register"]'), /_860_/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '가로로 넘침'); assert.deepEqual(errs, []); await p.close(); console.log('777 통과', width);
  }
  // 사무실: 🎬 컷에 영상을 넣으면 GIF로 들어간다
  const p = await b.newPage({viewport: {width: 390, height: 844}}), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '/studio/index.html');
  const url = await p.evaluate(async bytes => { const {videoToGif} = await import('./js/video-gif.js'); const {blob} = await videoToGif(new File([new Uint8Array(bytes)], 'a.webm', {type: 'video/webm'})); return [...new Uint8Array(await blob.arrayBuffer())].slice(0, 6); }, [...fs.readFileSync(tall)]);
  assert.equal(Buffer.from(url).toString(), 'GIF89a'); assert.deepEqual(errs, []); console.log('사무실 변환 통과');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
