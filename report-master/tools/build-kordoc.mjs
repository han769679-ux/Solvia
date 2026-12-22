// Kordoc(MIT)을 브라우저용 파일 하나로 묶는다: npm install --ignore-scripts && npm run build
import { build } from 'esbuild';
import { builtinModules } from 'node:module';
import { copyFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const stub = { path: here('stub.cjs') };
const builtins = new Set(builtinModules);
const NODE_STREAM = 'file.nodeStream("nodebuffer")';
let patched = 0;

const browserize = {
  name: 'browserize',
  setup(b) {
    b.onResolve({ filter: /^(node:)?[a-z_]+(\/[a-z]+)?$/ }, a => (builtins.has(a.path.replace('node:', '')) && a.path !== 'buffer' ? stub : undefined));
    b.onResolve({ filter: /^(onnxruntime|sharp|zxing-wasm|@hyzyla|@huggingface|@rhwp|playwright|puppeteer)/ }, () => stub);
    b.onLoad({ filter: /kordoc[\\/]dist[\\/].*\.js$/ }, a => {
      const src = readFileSync(a.path, 'utf8');
      if (!src.includes(NODE_STREAM)) return undefined;
      patched += 1;
      return {
        loader: 'js',
        contents: src.replace(NODE_STREAM, 'file.internalStream("uint8array")')
          .replace('stream.on("error", reject);', 'stream.on("error", reject); queueMicrotask(() => stream.resume());'),
      };
    });
  },
};

await build({
  entryPoints: [here('entry.js')], outfile: here('../vendor/kordoc.js'), bundle: true, minify: true, format: 'iife', globalName: 'Kordoc',
  platform: 'browser', target: 'es2022', charset: 'utf8', legalComments: 'none', inject: [here('inject.js')], plugins: [browserize],
  define: { 'import.meta.url': '"file:///kordoc.js"' }, logLevel: 'error',
});
if (patched !== 1) throw new Error(`압축 읽기 자리를 ${patched}곳 고쳤습니다(1곳이어야 함). Kordoc 판이 바뀌었는지 확인하세요.`);
for (const f of ['LICENSE', 'NOTICE']) copyFileSync(here(`node_modules/kordoc/${f}`), here(`../vendor/KORDOC_${f}.txt`));
console.log('vendor/kordoc.js 완성');
