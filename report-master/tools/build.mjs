// page.html + app.css + app.js → dist/ (아티팩트로 올리는 파일)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = p => readFileSync(at(p), 'utf8');
const js = (await build({ entryPoints: [at('app.js')], bundle: true, format: 'iife', charset: 'utf8', target: 'es2022', write: false })).outputFiles[0].text;
const notice = ['KORDOC_LICENSE', 'HANGEUL-GOSU_LICENSE', 'PPTXGENJS_LICENSE', 'KORDOC_NOTICE'].map(n => read(`vendor/${n}.txt`)).join('\n\n').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const parts = { '/*CSS*/': read('app.css'), '/*JS*/': js.replace(/<\/script/g, '<\\/script'), '/*NOTICE*/': notice };
mkdirSync(at('dist/vendor'), { recursive: true });
writeFileSync(at('dist/index.html'), Object.entries(parts).reduce((html, [k, v]) => html.replace(k, () => v), read('page.html')));
for (const lib of ['kordoc.js', 'pptxgen.js']) copyFileSync(at(`vendor/${lib}`), at(`dist/vendor/${lib}`));
