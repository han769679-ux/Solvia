// 견본 그대로: 지난번에 낸 한글·워드 파일의 표와 서식은 두고, 문단 글과 사진만 바꿔 넣는다.
const PARTS = { hwpx: /^Contents\/section\d+\.xml$/, docx: /^word\/document\.xml$/ };
const all = (node, name) => [...node.getElementsByTagName('*')].filter(e => e.localName === name);
const up = (el, name) => { for (let n = el.parentNode; n?.localName; n = n.parentNode) if (n.localName === name) return n; return null; };
const textNodes = p => all(p, 't').filter(t => up(t, 'p') === p);
const textOf = p => textNodes(p).map(t => t.textContent).join('');
const parseXml = s => new DOMParser().parseFromString(s, 'application/xml');
/** 표나 그림만 담은 문단은 글 칸이 아니다 */
const isSlot = p => textOf(p).trim() || (up(p, 'tc') && !['tbl', 'pic', 'drawing'].some(n => all(p, n).length));

const open = async bytes => {
  const zip = await Kordoc.JSZip.loadAsync(bytes);
  const kind = zip.file('word/document.xml') ? 'docx' : 'hwpx';
  const names = Object.keys(zip.files).filter(n => PARTS[kind].test(n)).sort();
  const parts = await Promise.all(names.map(async name => { const xml = await zip.file(name).async('string'); return { name, xml, dom: parseXml(xml) }; }));
  return { zip, kind, parts, paras: parts.flatMap(x => all(x.dom, 'p')) };
};

/** 그림이 놓인 차례대로 파일 안 경로 */
async function pictures({ zip, kind, parts }) {
  const read = async name => parseXml(await zip.file(name).async('string'));
  if (!zip.file(kind === 'docx' ? 'word/_rels/document.xml.rels' : 'Contents/content.hpf')) return [];
  const list = kind === 'docx'
    ? new Map(all(await read('word/_rels/document.xml.rels'), 'Relationship').map(r => [r.getAttribute('Id'), `word/${r.getAttribute('Target').replace(/^\/word\//, '')}`]))
    : new Map(all(await read('Contents/content.hpf'), 'item').map(i => [i.getAttribute('id'), i.getAttribute('href')]));
  const ids = parts.flatMap(x => [...x.dom.getElementsByTagName('*')].map(e => (kind === 'docx' ? (e.localName === 'blip' ? e.getAttribute('r:embed') : null) : e.getAttribute('binaryItemIDRef'))));
  return [...new Set(ids.filter(Boolean).map(id => list.get(id)).filter(p => p && zip.file(p) && /\.(png|jpe?g)$/i.test(p)))];
}

export async function readTemplate(file) {
  const bytes = await file.arrayBuffer();
  const doc = await open(bytes);
  if (!doc.parts.length) throw new Error('한글(.hwpx)이나 워드(.docx) 파일만 견본으로 쓸 수 있습니다.');
  const texts = new Map();
  const lines = [];
  let row = null;
  doc.paras.forEach((p, i) => {
    if (!isSlot(p)) return;
    texts.set(i, textOf(p));
    const tr = up(p, 'tr');
    if (tr && tr === row) lines[lines.length - 1] += ` | [${i}]${texts.get(i)}`;
    else lines.push(`${tr ? '| ' : ''}[${i}]${texts.get(i)}`);
    row = tr;
  });
  return { bytes, kind: doc.kind, name: file.name.replace(/\.[^.]+$/, ''), texts, outline: lines.join('\n'), pictures: await pictures(doc) };
}

/** AI 답의 "번호=새 글" 줄만 읽는다. 없는 번호와 그대로인 글은 버린다 */
export const readChanges = (raw, texts) => new Map(raw.split('\n').flatMap(line => {
  const m = line.match(/^\s*\[?(\d+)\]?\s*=(.*)$/);
  const i = m ? +m[1] : -1;
  const value = m?.[2].replace(/\r/g, '').trim();
  return texts.has(i) && texts.get(i).trim() !== value ? [[i, value]] : [];
}));

function setText(p, value, kind) {
  const [first, ...rest] = textNodes(p);
  const make = (name, like = p) => p.ownerDocument.createElementNS(like.namespaceURI, `${like.prefix}:${name}`);
  if (first) { first.textContent = value; rest.forEach(t => { t.textContent = ''; }); if (kind === 'docx') first.setAttribute('xml:space', 'preserve'); }
  else {
    const t = make('t');
    t.textContent = value;
    let run = [...p.children].find(c => c.localName === (kind === 'docx' ? 'r' : 'run'));
    if (!run) {
      run = p.appendChild(make(kind === 'docx' ? 'r' : 'run'));
      if (kind === 'hwpx') run.setAttribute('charPrIDRef', '0');
      else { const style = all(p, 'rPr')[0]; if (style) run.appendChild(style.cloneNode(true)); }
    }
    if (kind === 'docx') t.setAttribute('xml:space', 'preserve');
    run.appendChild(t);
  }
  // 한글은 글이 바뀐 문단의 옛 줄 배치를 남기면 글자가 겹쳐 보인다
  if (kind === 'hwpx') [...p.children].filter(c => c.localName === 'linesegarray').forEach(c => c.remove());
}

const toType = async (url, type) => {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  c.getContext('2d').drawImage(img, 0, 0);
  return c.toDataURL(type, 0.85).split(',')[1];
};

export async function fillTemplate(tpl, changes, photos) {
  const doc = await open(tpl.bytes);
  for (const [i, value] of changes) setText(doc.paras[i], value, doc.kind);
  for (const part of doc.parts) {
    const out = new XMLSerializer().serializeToString(part.dom);
    const head = part.xml.match(/^<\?xml[^>]*\?>/)?.[0] || '';
    doc.zip.file(part.name, out.startsWith('<?xml') ? out : head + out);
  }
  for (const [n, path] of tpl.pictures.entries()) {
    if (photos[n]) doc.zip.file(path, await toType(photos[n].url, /png$/i.test(path) ? 'image/png' : 'image/jpeg'), { base64: true });
  }
  if (doc.kind === 'hwpx') doc.zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  return doc.zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}
