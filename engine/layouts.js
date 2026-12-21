/* Layout builders shared by every card set. A set supplies design data (art, fonts, sizes, gaps);
   these functions turn it into pages of draw ops. */
(function (G) {
  'use strict';
  const WF = G.WF;
  const IN = 72, MM = 72 / 25.4;
  WF.IN = IN; WF.MM = MM;

  WF.scaleFor = (size, ref) => Math.min(size.w / ref.w, size.h / ref.h);

  // value of a card field: buyer's text if given, otherwise the automatic default
  WF.fieldValue = function (card, d, key, region) {
    const f = card.fields.find((x) => x.key === key);
    const own = d.cards && d.cards[card.id] && d.cards[card.id][key];
    if (own != null && String(own).trim() !== '') return String(own);
    if (!f) return '';
    if (typeof f.auto === 'function') return f.auto(d, region) || '';
    return f.def == null ? '' : f.def;
  };
  WF.optValue = function (card, d, key) {
    const o = (card.options || []).find((x) => x.key === key);
    const own = d.cards && d.cards[card.id] && d.cards[card.id]['opt:' + key];
    return own != null ? own : o ? o.def : undefined;
  };

  // one page: background art layers + a centred stack of items
  WF.layoutSingle = function (env, d, size, opts, spec) {
    const s = WF.scaleFor(size, spec.ref);
    const page = WF.makePage(size.w, size.h, opts.bleed && size.allowBleed !== false ? opts.bleed : 0);
    const layers = typeof spec.layers === 'function' ? spec.layers(size) : spec.layers || [];
    const ops = WF.artOps(env, layers, page, s);
    // buyer's photo across the top of the card, into the bleed on three sides; spec.photo.h is its height below the trim top
    let photo = null;
    if (spec.photo) {
      const B = page.bleedBox, h = spec.photo.h * s;
      const r = WF.photoOps(spec.photo.ph, { x: B.x, y: B.y, w: B.w, h: page.y - B.y + h }, 'bg');
      ops.push(...r.ops); photo = { pxPerPt: r.pxPerPt, out: size.png || 0 };
      // the set's art laid across the photo's lower edge, so the photo sits inside the design
      if (spec.photo.edge) {
        const E = spec.photo.edge, id = env.setId + '/' + E.id, m = WF.assets[id].meta;
        const w = E.w * s, hh = w * m.h / m.w, cy = page.y + h + (E.dy || 0) * s;
        ops.push({ t: 'img', id, x: page.x + (page.w - w) / 2, y: cy - hh / 2, w, h: hh, role: 'bg' });
      }
    }
    const m = spec.margin(size, s); // {t,r,b,l} in pt from trim edge
    const region = { x: page.x + m.l, y: page.y + m.t, w: page.w - m.l - m.r, h: page.h - m.t - m.b };
    const items = spec.items(d, size.region, size);
    const st = WF.stackInRegion(items, s, env, region);
    ops.push(...st.ops);
    return [{ W: page.W, H: page.H, ops, trim: page, bleed: page.bleed, fit: st.fit, photo, name: spec.name || env.card.id, check: { kind: 'single', region, boxes: st.boxes } }];
  };

  // small cards (place cards) laid out on sheets with crop marks, or one per page
  WF.layoutSheets = function (env, d, size, opts, spec) {
    const list = spec.list(d);
    const s = WF.scaleFor(size.card, spec.ref);
    const pages = []; let cells = [];
    // folded tent cards: each piece is printed flat at twice the height; the design sits on the lower half,
    // which faces the guest once the piece is folded across the middle; the upper half is the blank back
    const fold = !!size.fold, flatH = size.card.h * (fold ? 2 : 1);
    const one = (entry, page, ox, oy0) => {
      const oy = oy0 + (fold ? size.card.h : 0);
      const ops = WF.artOps(env, spec.layers || [], { x: ox, y: oy, w: size.card.w, h: size.card.h, bleed: page.bleed, bleedBox: page.bleedBox }, s);
      const m = spec.margin(size.card, s);
      const region = { x: ox + m.l, y: oy + m.t, w: size.card.w - m.l - m.r, h: size.card.h - m.t - m.b };
      const st = WF.stackInRegion(spec.items(entry, d, size.region), s, env, region);
      cells.push({ x: ox, y: oy, w: size.card.w, h: size.card.h, region, boxes: st.boxes, fit: st.fit, name: entry.name });
      return ops.concat(st.ops);
    };
    const skip = (i) => opts.onlyPage != null && i !== opts.onlyPage; // preview draws only the page on screen
    if (opts.perPage) {
      for (const e of list) {
        const page = WF.makePage(size.card.w, flatH, opts.bleed || 0);
        if (skip(pages.length)) { pages.push({ W: page.W, H: page.H, ops: [], name: e.name }); continue; }
        cells = [];
        pages.push({ W: page.W, H: page.H, ops: one(e, page, page.x, page.y), trim: page, bleed: page.bleed, name: e.name, check: { kind: 'cells', cells } });
      }
      return pages;
    }
    const sh = size.sheet; const cols = sh.cols, rows = sh.rows, per = cols * rows;
    const gw = cols * size.card.w, gh = rows * flatH;
    const mx = (sh.w - gw) / 2, my = (sh.h - gh) / 2;
    for (let i = 0; i < Math.max(1, list.length); i += per) {
      const page = WF.makePage(sh.w, sh.h, 0); const ops = []; cells = [];
      if (skip(pages.length)) { pages.push({ W: page.W, H: page.H, ops, name: 'sheet' + (pages.length + 1) }); continue; }
      list.slice(i, i + per).forEach((e, j) => {
        const c = j % cols, r = Math.floor(j / cols);
        ops.push(...one(e, page, mx + c * size.card.w, my + r * flatH));
      });
      // crop marks in the margins, in line with every cut
      const mk = { color: '#9a9a9a', lw: 0.4 }; const a = 6, b = Math.min(24, Math.min(mx, my) - 4);
      for (let c = 0; c <= cols; c++) {
        const x = mx + c * size.card.w;
        ops.push({ t: 'line', x1: x, y1: my - a, x2: x, y2: my - b, ...mk, role: 'mark' }, { t: 'line', x1: x, y1: my + gh + a, x2: x, y2: my + gh + b, ...mk, role: 'mark' });
      }
      for (let r = 0; r <= rows; r++) {
        const y = my + r * flatH;
        ops.push({ t: 'line', x1: mx - a, y1: y, x2: mx - b, y2: y, ...mk, role: 'mark' }, { t: 'line', x1: mx + gw + a, y1: y, x2: mx + gw + b, y2: y, ...mk, role: 'mark' });
      }
      // fold marks: dashed ticks in the side margins, level with each fold
      if (fold) for (let r = 0; r < rows; r++) {
        const y = my + r * flatH + size.card.h, fk = { ...mk, dash: [2, 2] };
        ops.push({ t: 'line', x1: mx - a, y1: y, x2: mx - b, y2: y, ...fk, role: 'mark' }, { t: 'line', x1: mx + gw + a, y1: y, x2: mx + gw + b, y2: y, ...fk, role: 'mark' });
      }
      pages.push({ W: page.W, H: page.H, ops, name: 'sheet' + (pages.length + 1), check: { kind: 'cells', cells } });
    }
    return pages;
  };

  // seating chart: header stack, a grid of tables, a footer item; everything shrinks together to fit
  WF.layoutSeating = function (env, d, size, opts, spec) {
    const s = WF.scaleFor(size, spec.ref);
    const page = WF.makePage(size.w, size.h, opts.bleed ? opts.bleed : 0);
    const ops = WF.artOps(env, spec.layers || [], page, s);
    const m = spec.margin(size, s);
    const R = { x: page.x + m.l, y: page.y + m.t, w: page.w - m.l - m.r, h: page.h - m.t - m.b };
    const head = WF.measureStack(spec.header(d, size.region), s, env);
    const foot = WF.measureStack(spec.footer(d, size.region), s, env);
    const tables = spec.tables(d);
    const gapHead = spec.gapHead * s, gapFoot = spec.gapFoot * s;
    const gridH = R.h - head.h - foot.h - gapHead - gapFoot;
    const g = spec.grid;
    // measure one table block at scale k; a name too wide for its column is made smaller on its own
    const nf = WF.fonts[g.nameFont].fk; const capN = nf.capHeight / nf.unitsPerEm;
    const block = (t, k, colW) => {
      const mw = colW ? (colW - 2 * g.colPad * s * k) / (s * k) : undefined;
      return WF.measureStack([
        { k: 'text', text: t.label, font: g.headFont, size: g.headSize, fit: 'shrinkThenWrap', minScale: 0.7, maxW: mw, lh: 1.05 },
        ...t.names.map((nm, i) => ({ k: 'text', text: nm, font: g.nameFont, size: g.nameSize, fit: 'shrinkThenWrap', minScale: 0.75, maxW: mw, lh: 1.15,
          gap: i ? g.nameSize * (g.nameLh - capN) : g.headGap })),
      ], s * k, env);
    };
    let best = null;
    const n = tables.length;
    const hf = WF.fonts[g.headFont].fk; const capH = hf.capHeight / hf.unitsPerEm * g.headSize * s;
    const capNs = capN * g.nameSize * s, step = g.nameSize * (g.nameLh - capN) * s;
    const pre = tables.map((t) => ({ hw: WF.shape(g.headFont, g.headSize * s, t.label, 0).width, nw: t.names.map((nm) => WF.shape(g.nameFont, g.nameSize * s, nm, 0).width) }));
    for (let cols = 1; cols <= Math.min(8, Math.max(1, n)); cols++) {
      const rows = Math.ceil(n / cols);
      let lo = 0.1, hi = 1.6;
      // quick height model (names scale with k; one too wide shrinks, or wraps to a second line)
      const fits = (k) => {
        const colW = R.w / cols, avail = colW - 2 * g.colPad * s * k; let H = 0;
        for (let r = 0; r < rows; r++) {
          let rh = 0;
          for (let c = 0; c < cols && r * cols + c < n; c++) {
            const P = pre[r * cols + c];
            const hl = P.hw * k > avail ? (P.hw * k * 0.7 > avail ? 2 : 1) : 1;
            let h = capH * k + (hl - 1) * g.headSize * 1.05 * s * k + g.headGap * s * k;
            P.nw.forEach((w, i) => { h += (i ? step * k : 0) + capNs * k; if (w * k * 0.75 > avail) h += g.nameSize * 1.15 * s * k; });
            rh = Math.max(rh, h);
          }
          H += rh + (r ? g.rowGap * s * k : 0);
        }
        return H <= gridH;
      };
      if (!fits(lo)) continue;
      for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
      // above full size (maxK > 1), grow only while nearly every name and heading still fits its column unshrunk,
      // so a short list gets bigger type without long names shrinking to odd sizes beside their neighbours
      const colW0 = R.w / cols, kw = [];
      for (const P of pre) { kw.push(colW0 / (P.hw + 2 * g.colPad * s)); for (const w of P.nw) kw.push(colW0 / (w + 2 * g.colPad * s)); }
      kw.sort((a, b) => a - b);
      const kEven = Math.max(1, kw[Math.floor(kw.length * 0.1)] || 1);
      const k = Math.min(lo, g.maxK || 1, kEven);
      // prefer the larger type (rounded, so near-equal options tie); on a tie prefer the column count
      // that suits the page shape, then fewer empty slots in the last row
      const target = Math.sqrt(n * (R.w / gridH) * 1.5);
      const score = Math.round(k * 20) / 20 * 1000 - Math.abs(cols - target) * 10 - (cols * rows - n);
      if (!best || score > best.score) best = { cols, rows, k, score };
    }
    if (!best) best = { cols: Math.ceil(Math.sqrt(n)) || 1, rows: Math.ceil(n / (Math.ceil(Math.sqrt(n)) || 1)), k: 0.2 };
    const { cols, rows, k } = best;
    const blocks = tables.map((t) => block(t, k, R.w / cols));
    const rowH = []; for (let r = 0; r < rows; r++) rowH.push(Math.max(...blocks.slice(r * cols, r * cols + cols).map((b) => b.h)));
    const gridUsed = rowH.reduce((a, b) => a + b, 0) + g.rowGap * s * k * (rows - 1);
    // header, grid and footer as one centred block with fixed gaps
    const total = head.h + gapHead + gridUsed + gapFoot + foot.h;
    let y = R.y + (R.h - total) / 2;
    const topY = y; const hb = WF.drawStack(head, R.x + R.w / 2, y); ops.push(...hb); y += head.h + gapHead;
    const colBoxes = [];
    const colW = R.w / cols;
    for (let r = 0; r < rows; r++) {
      const inRow = Math.min(cols, n - r * cols);
      const x0 = R.x + (R.w - inRow * colW) / 2; // centre a short last row
      for (let c = 0; c < inRow; c++) {
        const bo = WF.drawStack(blocks[r * cols + c], x0 + c * colW + colW / 2, y); ops.push(...bo);
        colBoxes.push({ r, c, cx: x0 + c * colW + colW / 2, top: y, h: blocks[r * cols + c].h });
      }
      y += rowH[r] + g.rowGap * s * k;
    }
    y += -g.rowGap * s * k + gapFoot;
    const fb = WF.drawStack(foot, R.x + R.w / 2, y); ops.push(...fb);
    return [{ W: page.W, H: page.H, ops, trim: page, bleed: page.bleed, name: 'seating', grid: { cols, rows, k },
      nameSize: g.nameSize * s * k, check: { kind: 'seating', region: R, head: hb.boxes, foot: fb.boxes, cols: colBoxes, gapHead, gapFoot, rowGap: g.rowGap * s * k, top: topY, total } }];
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
