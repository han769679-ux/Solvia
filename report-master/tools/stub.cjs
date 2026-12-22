// 브라우저에 없는 Node 부품의 빈 자리. 쓰이면 오류를 던지고, Kordoc이 알아서 다른 길(스트림 풀기)로 간다.
const no = () => { throw new Error('이 앱에서는 쓸 수 없는 기능입니다'); };
const m = { createRequire: () => id => (id === 'cfb' ? require('cfb') : m), promisify: () => no, TextDecoder: globalThis.TextDecoder, TextEncoder: globalThis.TextEncoder, inspect: String, fileURLToPath: String, isMainThread: true, parentPort: null, existsSync: () => false };
for (const k of ['readFileSync', 'readFile', 'writeFile', 'mkdir', 'inflateRawSync', 'inflateSync', 'deflateSync', 'deflateRawSync', 'createHash', 'randomBytes', 'Worker', 'homedir', 'tmpdir', 'spawn', 'execFile', 'join', 'dirname', 'resolve', 'basename', 'extname']) m[k] = no;
m.default = m;
module.exports = m;
