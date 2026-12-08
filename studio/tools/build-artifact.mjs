// claude.ai 아티팩트용 한 장짜리 HTML을 만든다: dist/studio-artifact.html
// 아티팩트는 CDN 외부 스크립트만 허용하므로 앱 코드·라이브러리·CSS를 모두 페이지 안에 넣는다.
// 실행: npm run build:artifact
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const inlineScript = (code) => `<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`;

const bundle = await build({
  entryPoints: [join(ROOT, 'js/main.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
});
const appJs = bundle.outputFiles[0].text;

const index = read('index.html');
const body = index
  .slice(index.indexOf('<body>') + '<body>'.length, index.lastIndexOf('</body>'))
  .replace(/<script[\s\S]*?<\/script>\s*/gi, '');

const html = [
  '<title>요셉의 사무실</title>',
  '<meta name="claude:search" content="온라인 쇼핑몰 운영자의 개인 업무 앱. 첫 화면에서 오늘 처리할 주문 건수와 최근 작업을 보고, 상세페이지 제작, 주문 발주와 송장 처리, 견적서와 거래명세표 작성으로 넘어간다. 아이보리 바탕에 네이비와 화려한 금빛 테두리로 꾸민 셀러 백오피스 대시보드.">',
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&display=swap">',
  `<style>${read('app.css')}</style>`,
  body.trim(),
  inlineScript(read('vendor/marked.min.js')),
  inlineScript(read('vendor/purify.min.js')),
  inlineScript(read('vendor/html2canvas.min.js')),
  inlineScript(read('vendor/jspdf.umd.min.js')),
  inlineScript(appJs),
  '',
].join('\n');

mkdirSync(join(ROOT, 'dist'), { recursive: true });
const out = join(ROOT, 'dist/studio-artifact.html');
writeFileSync(out, html);
console.log(`${out} (${(html.length / 1024).toFixed(0)} KB)`);
