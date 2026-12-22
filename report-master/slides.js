// 아쎄따가 좋아하는 보고서 모양(가로 슬라이드). 원고 → 슬라이드 → 그림 조각 하나를 만들고, 미리보기와 파워포인트가 같은 조각을 쓴다.
const C = { navy: '1B2350', violet: '5B4BC4', lilac: 'EEEBFA', pale: 'F6F7FB', line: 'DFE2EC', ink: '1F2333', body: '4A5162', mute: '6B7280', foot: '8A90A8', orange: 'E8922F', cream: 'FFF6E9', brown: '8A4B00', white: 'FFFFFF' };
export const SIZE = { w: 13.333, h: 7.5 };
const X = 0.62;
const W = SIZE.w - X * 2;
const TOP = 1.5;
const BOTTOM = 6.86;
const GAP = 0.18;
const FONTS = [14, 13, 12];
const MIN_FONT = 11;
const MAX_STRETCH = 1.3;
const LINE = 1.4;

/* 원고 읽기 */
const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
const splitLabel = s => { const m = s.match(/^([^:]{1,16}):\s+(.+)$/s); return m ? { title: m[1], text: m[2] } : { title: '', text: s }; };

function tableBlock(rows) {
  const [head, ...rest] = rows.map(cells);
  const items = rest.filter(r => !r.every(c => /^:?-+:?$/.test(c)));
  if (head[0] === '숫자') return { kind: 'kpi', items };
  if (head[0] === '단계') return { kind: 'flow', items };
  return { kind: 'table', head, items };
}

export function parseSlides(md) {
  const doc = { title: '', lead: '', slides: [] };
  let slide = null;
  let card = null;
  let table = null;
  const add = (kind, item) => {
    const last = slide.blocks.at(-1);
    if (last?.kind === kind && kind !== 'note') last.items.push(item);
    else slide.blocks.push({ kind, items: [item] });
  };
  const open = title => { slide = { title, lead: '', blocks: [] }; doc.slides.push(slide); card = null; };
  for (const raw of [...md.split('\n'), '']) {
    const line = raw.trimEnd();
    if (table && !line.startsWith('|')) { slide.blocks.push(tableBlock(table)); table = null; }
    if (!line.trim()) continue;
    if (/^# /.test(line)) { doc.title = line.slice(2).trim(); continue; }
    if (/^>/.test(line)) { const t = line.replace(/^>\s*/, ''); if (slide) slide.lead = t; else doc.lead = t; continue; }
    if (/^## /.test(line)) { open(line.slice(3).trim()); continue; }
    if (!slide) open(doc.title || '내용');
    if (line.startsWith('|')) { table = [...(table || []), line]; card = null; continue; }
    if (/^### /.test(line)) { card = { title: line.slice(4).trim(), lines: [] }; add('cards', card); continue; }
    if (/^※/.test(line)) { add('note', line.replace(/^※\s*/, '')); card = null; continue; }
    const text = line.trim().replace(/^- /, '');
    if (card) { card.lines.push(text); continue; }
    const bands = slide.blocks.at(-1);
    if (/^\s+- /.test(line) && bands?.kind === 'bands') { const b = bands.items.at(-1); b.text += `\n${text}`; continue; }
    add('bands', splitLabel(text));
  }
  return doc;
}

/* 크기 어림: 맑은 고딕에서 한글은 글자 크기만큼, 영문·숫자는 절반 남짓을 차지한다 */
const wide = (s, pt) => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2000 ? 0.96 : 0.56), 0) * pt / 72;
const lines = (s, pt, w) => String(s).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(wide(l, pt) / w * 1.06)), 0);
const tall = (s, pt, w) => lines(s, pt, w) * pt * LINE / 72;
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const columns = n => (n === 1 ? 1 : n % 3 === 0 ? 3 : 2);
const bullets = c => c.lines.map(l => (c.lines.length > 1 ? `· ${l}` : l)).join('\n');
const tableCols = b => {
  const need = b.head.map((h, i) => Math.min(5, Math.max(1.3, ...[h, ...b.items.map(r => r[i] || '')].map(s => wide(s, 13) + 0.35))));
  const sum = need.reduce((a, c) => a + c, 0);
  return need.map(n => n / sum * W);
};
const rowTall = (row, cols, pt) => Math.max(0.42, ...row.map((c, i) => tall(c, pt, (cols[i] || 1) - 0.3) + 0.16));

const KINDS = {
  kpi: {
    height: () => 1.75,
    draw(b, y, h, pt) {
      const w = (W - GAP * (b.items.length - 1)) / b.items.length;
      return b.items.flatMap(([num = '', label = '', note = ''], i) => {
        const x = X + i * (w + GAP);
        const big = Math.min(30, Math.floor((w - 0.2) / wide(num, 1)));
        return [box(x, y, w, h, C.white, C.line), text(x + 0.1, y + h * 0.1, w - 0.2, h * 0.36, num, big, C.violet, { bold: true, align: 'center' }),
          text(x + 0.1, y + h * 0.48, w - 0.2, h * 0.18, label, 13, C.ink, { bold: true, align: 'center' }), text(x + 0.1, y + h * 0.67, w - 0.2, h * 0.28, note, Math.min(pt, 12), C.mute, { align: 'center' })];
      });
    },
  },
  flow: {
    height: (b, pt) => 1.2 + Math.max(...b.items.map(r => tall(r[2] || '', pt, W / b.items.length - 0.5))) + 0.2,
    draw(b, y, h, pt) {
      const gap = 0.32;
      const w = (W - gap * (b.items.length - 1)) / b.items.length;
      return b.items.flatMap(([step = '', when = '', what = ''], i) => {
        const x = X + i * (w + gap);
        return [box(x, y, w, h, C.white, C.line), box(x, y, w, 0.52, C.navy), text(x + 0.1, y, w - 0.2, 0.52, step, 15, C.white, { bold: true, align: 'center' }),
          text(x + 0.1, y + 0.62, w - 0.2, 0.36, when, 13, C.violet, { bold: true, align: 'center' }), text(x + 0.18, y + 1.04, w - 0.36, h - 1.14, what, pt, C.body, { top: true }),
          ...(i ? [text(x - gap, y, gap, h, '▶', 11, C.violet, { align: 'center' })] : [])];
      });
    },
  },
  table: {
    height(b, pt) { const cols = tableCols(b); return 0.46 + b.items.reduce((n, r) => n + rowTall(r, cols, pt), 0); },
    draw(b, y, h, pt) {
      const cols = tableCols(b);
      const rows = b.items.map(r => rowTall(r, cols, pt));
      const k = (h - 0.46) / rows.reduce((a, c) => a + c, 0);
      return [{ t: 'table', x: X, y, w: W, h, cols, rows: [0.46, ...rows.map(r => r * k)], head: b.head, items: b.items.map(r => b.head.map((_, i) => r[i] || '')), size: pt }];
    },
  },
  cards: {
    row: (row, pt, w) => 0.72 + Math.max(...row.map(c => tall(bullets(c), pt, w - 0.95))) + 0.15,
    height(b, pt) { const n = columns(b.items.length); const w = (W - GAP * (n - 1)) / n; return chunk(b.items, n).reduce((s, r) => s + this.row(r, pt, w) + GAP, -GAP); },
    draw(b, y, h, pt) {
      const n = columns(b.items.length);
      const w = (W - GAP * (n - 1)) / n;
      const rows = chunk(b.items, n);
      const spare = (h - this.height(b, pt)) / rows.length;
      let top = y;
      return rows.flatMap((row, ri) => {
        const rh = this.row(row, pt, w) + spare;
        const out = row.flatMap((c, i) => {
          const x = X + i * (w + GAP);
          return [box(x, top, w, rh, C.white, C.line), box(x + 0.2, top + 0.2, 0.4, 0.4, C.lilac), text(x + 0.2, top + 0.2, 0.4, 0.4, String(ri * n + i + 1), 13, C.violet, { bold: true, align: 'center' }),
            text(x + 0.74, top + 0.18, w - 0.9, 0.44, c.title, 15, C.navy, { bold: true }), text(x + 0.74, top + 0.7, w - 0.95, rh - 0.78, bullets(c), pt, C.body, { top: true })];
        });
        top += rh + GAP;
        return out;
      });
    },
  },
  bands: {
    side: b => (b.items.some(i => i.title) ? 2.35 : 0.75),
    row(i, pt, b) { return Math.max(0.56, tall(i.text, pt, W - this.side(b) - 0.4) + 0.24); },
    height(b, pt) { return b.items.reduce((s, i) => s + this.row(i, pt, b) + 0.1, -0.1); },
    draw(b, y, h, pt) {
      const side = this.side(b);
      const spare = (h - this.height(b, pt)) / b.items.length;
      let top = y;
      return b.items.flatMap((i, n) => {
        const rh = this.row(i, pt, b) + spare;
        const mid = top + rh / 2;
        const tag = i.title ? [box(X + 0.15, mid - 0.2, side - 0.3, 0.4, C.lilac), text(X + 0.2, mid - 0.2, side - 0.4, 0.4, i.title, 13, C.violet, { bold: true, align: 'center' })]
          : [box(X + 0.15, mid - 0.2, 0.44, 0.4, C.violet), text(X + 0.15, mid - 0.2, 0.44, 0.4, String(n + 1), 13, C.white, { bold: true, align: 'center' })];
        const out = [box(X, top, W, rh, C.pale), ...tag, text(X + side + 0.1, top, W - side - 0.3, rh, i.text, pt, C.ink)];
        top += rh + 0.1;
        return out;
      });
    },
  },
  note: {
    height: (b, pt) => tall(b.items[0], pt, W - 0.5) + 0.3,
    draw: (b, y, h, pt) => [box(X, y, W, h, C.cream, 'F3D9B0'), text(X + 0.25, y, W - 0.5, h, b.items[0], pt, C.brown)],
  },
};

/* 그림 조각 */
const box = (x, y, w, h, fill, line) => ({ t: 'box', x, y, w, h, fill, line });
const text = (x, y, w, h, value, size, color, o = {}) => ({ t: 'text', x, y, w, h, value: String(value), size, color, ...o });

/* 넘치면 글자를 줄이고, 그래도 넘치면 다음 장으로 나눈다 */
const total = (blocks, pt) => blocks.reduce((s, b) => s + KINDS[b.kind].height(b, pt) + GAP, -GAP);
const ROOM = BOTTOM - TOP;
const MAX_ACROSS = 5;
function pages(blocks) {
  const fixed = blocks.flatMap(b => (['kpi', 'flow'].includes(b.kind) ? chunk(b.items, MAX_ACROSS).map(items => ({ ...b, items })) : [b]));
  const pt = FONTS.find(f => total(fixed, f) <= ROOM);
  if (pt) return [{ blocks: fixed, pt }];
  if (fixed.length > 1) return [...pages(fixed.slice(0, -1)), ...pages(fixed.slice(-1))];
  const [b] = fixed;
  if (b.items.length < 2) return [{ blocks: fixed, pt: MIN_FONT }];
  const half = Math.ceil(b.items.length / 2);
  return [...pages([{ ...b, items: b.items.slice(0, half) }]), ...pages([{ ...b, items: b.items.slice(half) }])];
}

function frame(badge, title, lead, foot) {
  return [box(X, 0.42, 0.62, 0.36, C.violet), text(X, 0.42, 0.62, 0.36, badge, 12, C.white, { bold: true, align: 'center' }), text(1.4, 0.3, 11.3, 0.6, title, 25, C.navy, { bold: true }),
    text(X, 0.93, W, 0.36, lead, 13, C.mute), text(X, 7.02, 10, 0.28, foot, 10, C.foot)];
}

/** 원고와 사진 → 슬라이드마다 그림 조각 목록 */
export function layout(md, { client = '', company = '', date = '' }, photos = []) {
  const doc = parseSlides(md);
  const foot = [company, doc.title].filter(Boolean).join('  |  ');
  const cover = { bg: C.navy, shapes: [
    ...(photos.length ? [{ t: 'image', x: 0, y: 0, w: SIZE.w, h: SIZE.h, src: photos[0].wide }, { ...box(0, 0, SIZE.w, SIZE.h, C.navy), clear: 28 }] : [box(SIZE.w - 2.6, 0, 2.6, SIZE.h, C.violet)]),
    text(0.92, 1.7, 9.4, 0.5, client ? `${client} 귀중` : '', 18, 'C3C8D6'), text(0.92, 2.3, 9.4, 1.9, doc.title, 36, C.white, { bold: true }), text(0.92, 4.35, 9.4, 0.8, doc.lead, 15, 'C3C8D6', { top: true }),
    text(0.92, 6, 6, 0.45, company, 19, C.white, { bold: true }), text(0.92, 6.45, 6, 0.35, date, 13, 'C3C8D6')] };
  let n = 0;
  const body = doc.slides.flatMap(s => {
    const badge = /요약/.test(s.title) ? '요약' : String(n += 1).padStart(2, '0');
    return pages(s.blocks).map(({ blocks, pt }, i) => {
      const room = ROOM - GAP * (blocks.length - 1);
      const k = Math.max(1, Math.min(MAX_STRETCH, room / (total(blocks, pt) - GAP * (blocks.length - 1) || 1)));
      let y = TOP;
      return { shapes: [...frame(badge, i ? `${s.title} (계속)` : s.title, s.lead, foot), ...blocks.flatMap(b => { const h = KINDS[b.kind].height(b, pt) * k; const out = KINDS[b.kind].draw(b, y, h, pt); y += h + GAP; return out; })] };
    });
  });
  const pics = chunk(photos, 6).map(group => {
    const two = group.length > 3;
    const w = two ? 2.88 : Math.min(3.9, W / group.length);
    const h = w * 0.75;
    const per = two ? 3 : group.length;
    const gap = 0.2;
    const left = (SIZE.w - per * w - (per - 1) * gap) / 2;
    return { shapes: [...frame('사진', '현장 사진', '', foot), ...group.flatMap((p, i) => {
      const x = left + (i % per) * (w + gap);
      const y = TOP + Math.floor(i / per) * (h + 0.5);
      return [{ t: 'image', x, y, w, h, src: p.url }, text(x, y + h + 0.05, w, 0.36, p.caption || '○○', 12, C.body, { align: 'center' })];
    })] };
  });
  return [cover, ...body, ...pics].map((s, i) => (i ? { ...s, shapes: [...s.shapes, text(11.7, 7.02, SIZE.w - X - 11.7, 0.28, String(i + 1), 10, C.foot, { align: 'right' })] } : s));
}

/* 파워포인트 */
export function toPptx(Pptx, slides, title) {
  const deck = new Pptx();
  deck.layout = 'LAYOUT_WIDE';
  deck.title = title;
  deck.theme = { headFontFace: '맑은 고딕', bodyFontFace: '맑은 고딕' };
  const font = { fontFace: '맑은 고딕', margin: 0 };
  for (const s of slides) {
    const page = deck.addSlide();
    page.background = { color: s.bg || C.white };
    for (const { t, x, y, w, h, ...o } of s.shapes) {
      const at = { x, y, w, h };
      if (t === 'box') page.addShape('rect', { ...at, fill: { color: o.fill, transparency: o.clear || 0 }, line: o.line ? { color: o.line, width: 1 } : { type: 'none' } });
      if (t === 'image') page.addImage({ ...at, data: o.src });
      if (t === 'text' && o.value) page.addText(o.value, { ...at, ...font, fontSize: o.size, color: o.color, bold: !!o.bold, align: o.align || 'left', valign: o.top ? 'top' : 'middle' });
      if (t === 'table') {
        const cell = (value, i, head) => ({ text: value, options: { ...font, margin: [0.04, 0.12, 0.04, 0.12], fontSize: o.size, valign: 'middle', align: head || !i ? 'center' : 'left', bold: head || !i, color: head ? C.white : !i ? C.navy : C.ink, fill: { color: head ? C.navy : !i ? C.lilac : C.white } } });
        page.addTable([o.head.map((c, i) => cell(c, i, true)), ...o.items.map(r => r.map((c, i) => cell(c, i, false)))], { x, y, w, colW: o.cols, rowH: o.rows, border: { type: 'solid', pt: 0.75, color: C.line } });
      }
    }
  }
  return deck.write({ outputType: 'arraybuffer' });
}

/* 미리보기: 글은 모두 textContent로 넣는다 */
export function toPreview(slides) {
  const pct = (v, of) => `${v / of * 100}%`;
  const pt = v => `${v / (SIZE.w * 72) * 100}cqw`;
  const node = (tag, css, value) => {
    const n = document.createElement(tag);
    Object.assign(n.style, css);
    for (const [i, part] of String(value ?? '').split(/(○{2,})/).entries()) if (part) n.append(i % 2 ? Object.assign(document.createElement('mark'), { textContent: part }) : part);
    return n;
  };
  return slides.map((s, i) => {
    const page = node('div', { background: `#${s.bg || C.white}` });
    page.className = 'slide';
    page.setAttribute('role', 'group');
    page.setAttribute('aria-label', `${i + 1}쪽`);
    for (const o of s.shapes) {
      const css = { left: pct(o.x, SIZE.w), top: pct(o.y, SIZE.h), width: pct(o.w, SIZE.w), height: pct(o.h, SIZE.h) };
      if (o.t === 'box') page.append(node('div', { ...css, background: `#${o.fill}`, opacity: 1 - (o.clear || 0) / 100, border: o.line ? `1px solid #${o.line}` : '' }));
      if (o.t === 'image') page.append(Object.assign(node('img', css), { src: o.src, alt: '' }));
      if (o.t === 'text') {
        const n = node('div', { ...css, color: `#${o.color}`, fontSize: pt(o.size), fontWeight: o.bold ? 700 : 400, justifyContent: { center: 'center', right: 'flex-end' }[o.align] || 'flex-start', textAlign: o.align || 'left', alignItems: o.top ? 'flex-start' : 'center' });
        n.append(node('span', {}, o.value));
        n.className = 'say';
        n.replaceChildren(n.lastChild);
        page.append(n);
      }
      if (o.t === 'table') {
        const tb = node('table', { ...css, fontSize: pt(o.size) });
        const row = (r, k, tag) => { const tr = node('tr', { height: pct(o.rows[k], o.h) }); tr.append(...r.map((c, j) => node(tag === 'th' || j ? tag : 'th', tag === 'th' ? { background: `#${C.navy}`, color: '#fff', width: pct(o.cols[j], o.w) } : j ? {} : { background: `#${C.lilac}`, color: `#${C.navy}` }, c))); return tr; };
        tb.append(row(o.head, 0, 'th'), ...o.items.map((r, k) => row(r, k + 1, 'td')));
        page.append(tb);
      }
    }
    return page;
  });
}
