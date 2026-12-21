/* Wedding card filler: core engine (fonts, measuring, layout, data helpers).
   Plain script: attaches to globalThis.WF so it runs from file://, a static host, or Node. */
(function (G) {
  'use strict';
  const WF = (G.WF = G.WF || {});
  WF.assets = WF.assets || {};
  WF.fontData = WF.fontData || {};
  WF.fonts = WF.fonts || {};
  WF.sets = WF.sets || {};
  WF.base = WF.base || '';

  WF.registerAsset = (id, url, meta) => { WF.assets[id] = { url, meta }; };
  WF.registerFontData = (name, b64) => { WF.fontData[name] = b64; };
  WF.registerSet = (set) => { WF.sets[set.id] = set; };

  // ---------- loading ----------
  const isNode = typeof window === 'undefined';
  const loaded = {};
  WF.loadScript = function (src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((res, rej) => {
      if (isNode) { try { require(require('path').resolve(WF.base, src)); res(); } catch (e) { rej(e); } return; }
      const s = document.createElement('script');
      s.src = WF.base + src; s.onload = () => res(); s.onerror = () => rej(new Error('Could not load ' + src));
      document.head.appendChild(s);
    });
    return loaded[src];
  };
  function b64ToBytes(b64) {
    if (isNode) return new Uint8Array(Buffer.from(b64, 'base64'));
    const bin = atob(b64); const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  WF.b64ToBytes = b64ToBytes;
  WF.assetBytes = (id) => b64ToBytes(WF.assets[id].url.split(',')[1]);

  WF.ensureFonts = async function (set) {
    for (const [key, file] of Object.entries(set.fonts)) {
      if (WF.fonts[key]) continue;
      await WF.loadScript('fonts/' + file + '.js');
      const bytes = b64ToBytes(WF.fontData[file]);
      WF.fonts[key] = { file, bytes, fk: G.fontkit.create(bytes), cache: new Map() };
    }
  };
  WF.ensureAssets = async function (set, ids) {
    for (const id of ids) {
      const full = set.id + '/' + id;
      if (!WF.assets[full]) await WF.loadScript('sets/' + set.id + '/assets/' + id + '.js');
    }
  };

  // ---------- text measuring ----------
  // ligatures off: the PDF writer and the measuring code must use exactly the same glyphs
  WF.FEATURES = { liga: false, clig: false, dlig: false, hlig: false };
  // All positions are in points, y grows downward. A run's ink box is relative to (start x, baseline).
  function shape(fontKey, size, text, track) {
    const F = WF.fonts[fontKey];
    if (!F) throw new Error('Font not loaded: ' + fontKey);
    const ck = size + '|' + (track || 0) + '|' + text;
    if (F.cache.has(ck)) return F.cache.get(ck);
    const fk = F.fk, k = size / fk.unitsPerEm, t = (track || 0) * size;
    const chars = track ? Array.from(text) : [text];
    const glyphs = []; let x = 0; const missing = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    chars.forEach((ch, ci) => {
      const run = fk.layout(ch, WF.FEATURES).glyphs;
      for (const g of run) {
        if (g.id === 0) missing.push(ch);
        const bb = g.bbox;
        if (bb && isFinite(bb.minX) && bb.maxX > bb.minX) {
          x0 = Math.min(x0, x + bb.minX * k); x1 = Math.max(x1, x + bb.maxX * k);
          y0 = Math.min(y0, -bb.maxY * k); y1 = Math.max(y1, -bb.minY * k);
        }
        x += g.advanceWidth * k;
      }
      if (track && ci < chars.length - 1) x += t;
    });
    if (x0 === Infinity) { x0 = 0; x1 = 0; y0 = 0; y1 = 0; }
    const r = { width: x, ink: { x0, x1, y0, y1 }, missing };
    F.cache.set(ck, r);
    return r;
  }
  WF.shape = shape;
  WF.missingGlyphs = function (fontKey, text) {
    const F = WF.fonts[fontKey]; const out = new Set();
    for (const ch of Array.from(text || '')) {
      if (ch.trim() === '') continue;
      const g = F.fk.layout(ch, WF.FEATURES).glyphs; if (g.some((x) => x.id === 0)) out.add(ch);
    }
    return [...out];
  };

  function greedy(fontKey, size, words, track, maxW) {
    const out = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (!cur || shape(fontKey, size, t, track).width <= maxW) cur = t;
      else { out.push(cur); cur = w; }
    }
    out.push(cur); return out;
  }
  // wrap each paragraph to maxW, then even out the lines (no lone short word on the last line)
  function wrapWords(fontKey, size, text, track, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); continue; }
      let lines = greedy(fontKey, size, words, track, maxW);
      if (lines.length > 1 && isFinite(maxW)) {
        let lo = maxW * 0.4, hi = maxW;
        for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (greedy(fontKey, size, words, track, mid).length <= lines.length) hi = mid; else lo = mid; }
        lines = greedy(fontKey, size, words, track, hi);
      }
      out.push(...lines);
    }
    return out;
  }

  // Lay out a text item: returns lines with widths and the block's ink box (relative to first baseline, x centred at 0)
  function layoutText(it, s) {
    let text = it.text == null ? '' : String(it.text);
    if (it.upper) text = text.toUpperCase();
    let size = it.size * s; const track = it.track || 0;
    const maxW = it.maxW ? it.maxW * s : Infinity;
    const fit = it.fit || 'wrap';
    const minSize = size * (it.minScale || 0.6);
    const widest = (lines, sz) => Math.max(...lines.map((l) => shape(it.font, sz, l, track).width));
    let lines = text.split('\n');
    if (fit === 'shrink' || fit === 'shrinkThenWrap') {
      while (widest(lines, size) > maxW && size > minSize) size = Math.max(minSize, size * 0.98);
      if (widest(lines, size) > maxW && fit === 'shrinkThenWrap') {
        lines = wrapWords(it.font, size, text, track, maxW);
        // a name in three or more lines reads badly: allow it a little smaller to stay on two
        let sz = size;
        while (lines.length > 2 && sz > minSize * 0.8) { sz *= 0.97; const l2 = wrapWords(it.font, sz, text, track, maxW); if (l2.length <= 2) { lines = l2; size = sz; break; } }
      }
    } else if (fit === 'wrap') {
      lines = wrapWords(it.font, size, text, track, maxW);
    }
    if (it.maxLines && lines.length > it.maxLines) {
      // shrink until it fits in maxLines
      let sz = size;
      while (lines.length > it.maxLines && sz > minSize * 0.8) { sz *= 0.97; lines = wrapWords(it.font, sz, text, track, maxW); }
      size = sz;
    }
    const lh = (it.lh || 1.25) * size;
    const fk = WF.fonts[it.font].fk; const capH = fk.capHeight / fk.unitsPerEm * size;
    let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    const L = lines.map((str, i) => {
      const sh = shape(it.font, size, str, track);
      const base = i * lh;
      const startX = it.align === 'left' ? 0 : -sh.width / 2;
      if (str.trim()) {
        // vertical box runs from cap height to baseline (descenders hang below), so every card in a
        // set lines up the same whatever letters the names contain
        if (it.inkV) { y0 = Math.min(y0, base + sh.ink.y0); y1 = Math.max(y1, base + sh.ink.y1); }
        else { y0 = Math.min(y0, base - capH); y1 = Math.max(y1, base); }
        x0 = Math.min(x0, startX + sh.ink.x0); x1 = Math.max(x1, startX + sh.ink.x1);
      }
      return { str, base, startX, width: sh.width };
    });
    if (y0 === Infinity) { y0 = 0; y1 = 0; x0 = 0; x1 = 0; }
    return { lines: L, size, track, font: it.font, ink: { x0, x1, y0, y1 } };
  }
  WF.layoutText = layoutText;

  function textOps(lt, cx, firstBase, color, extra) {
    return lt.lines.filter((l) => l.str.trim()).map((l) => Object.assign({
      t: 'text', font: lt.font, size: lt.size, track: lt.track, str: l.str,
      x: cx + l.startX, y: firstBase + l.base, color,
    }, extra || {}));
  }

  // ---------- stack items ----------
  // Each item measures to {w, h, draw(cx, top) -> ops}; top/h are the ink box.
  const ITEM = {};
  ITEM.text = (it, s, env) => {
    const lt = layoutText(it, s);
    const h = lt.ink.y1 - lt.ink.y0;
    const midX = (lt.ink.x0 + lt.ink.x1) / 2; // centre the ink, not the advance box
    const dx = it.align === 'left' ? 0 : -midX;
    return {
      w: lt.ink.x1 - lt.ink.x0, h, lt,
      draw: (cx, top) => textOps(lt, cx + dx, top - lt.ink.y0, it.color || (env.set && env.set.inkSerif && /^serif/.test(it.font) ? env.set.inkSerif : env.ink), { role: it.role || 'text' }),
    };
  };
  ITEM.rule = (it, s, env) => {
    const w = it.w * s, lw = (it.lw || 0.75) * s;
    return { w, h: lw, draw: (cx, top) => [{ t: 'rect', x: cx - w / 2, y: top, w, h: lw, fill: it.color || env.ink, role: 'rule' }] };
  };
  ITEM.art = (it, s, env) => {
    const A = WF.assets[env.setId + '/' + it.id]; const m = A.meta;
    const w = it.w * s, h = w * m.h / m.w; const ink = m.ink;
    const iw = (ink[2] - ink[0]) * w, ih = (ink[3] - ink[1]) * h;
    return {
      w: iw, h: ih,
      draw: (cx, top) => [{ t: 'img', id: env.setId + '/' + it.id, x: cx - ((ink[0] + ink[2]) / 2) * w, y: top - ink[1] * h, w, h, role: 'art' }],
    };
  };
  ITEM.fill = (it, s, env) => {
    // "Label ________" drawn as text plus a hairline, centred as one unit
    const lt = layoutText({ text: it.label, font: it.font, size: it.size, track: it.track }, s);
    const lineW = it.lineW * s, gap = (it.gapX || 4) * s, lw = (it.lw || 0.6) * s;
    const total = (lt.ink.x1 - lt.ink.x0) + gap + lineW;
    const h = lt.ink.y1 - Math.min(lt.ink.y0, 0);
    return {
      w: total, h: lt.ink.y1 - lt.ink.y0,
      draw: (cx, top) => {
        const left = cx - total / 2; const base = top - lt.ink.y0;
        const ops = textOps(lt, left - lt.ink.x0, base, env.ink, { role: 'text' });
        ops.push({ t: 'rect', x: left + (lt.ink.x1 - lt.ink.x0) + gap, y: base - lw, w: lineW, h: lw, fill: env.ink, role: 'rule' });
        return ops;
      },
    };
  };
  ITEM.checks = (it, s, env) => {
    // tick boxes with labels, left aligned as a group, the group centred
    const box = it.box * s, gapX = (it.gapX || 6) * s, rowGap = (it.rowGap || 8) * s, lw = (it.lw || 0.6) * s;
    const rows = it.options.filter((o) => o && o.trim()).map((o) => layoutText({ text: o, font: it.font, size: it.size, track: it.track, fit: 'none' }, s));
    const rowH = rows.map((r) => Math.max(box, r.ink.y1 - r.ink.y0));
    const w = Math.max(...rows.map((r) => box + gapX + (r.ink.x1 - r.ink.x0)));
    const h = rowH.reduce((a, b) => a + b, 0) + rowGap * (rows.length - 1);
    return {
      w, h,
      draw: (cx, top) => {
        const ops = []; let y = top; const left = cx - w / 2;
        rows.forEach((r, i) => {
          const th = r.ink.y1 - r.ink.y0; const rh = rowH[i];
          const by = y + (rh - box) / 2; // box centred on the row
          ops.push({ t: 'rect', x: left + lw / 2, y: by + lw / 2, w: box - lw, h: box - lw, stroke: env.ink, lw, role: 'rule' });
          const tTop = y + (rh - th) / 2;
          ops.push(...textOps(r, left + box + gapX - r.ink.x0, tTop - r.ink.y0, env.ink, { role: 'text' }));
          y += rh + rowGap;
        });
        return ops;
      },
    };
  };
  ITEM.qr = (it, s, env) => {
    const size = it.size * s;
    if (!it.data || typeof G.qrcode !== 'function') return { w: 0, h: 0, draw: () => [], skip: true };
    const q = G.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(it.data))); q.make();
    const n = q.getModuleCount(); const m = size / n;
    return {
      w: size, h: size,
      draw: (cx, top) => {
        const ops = []; const left = cx - size / 2;
        for (let r = 0; r < n; r++) {
          let c = 0;
          while (c < n) {
            if (!q.isDark(r, c)) { c++; continue; }
            let e = c; while (e < n && q.isDark(r, e)) e++;
            ops.push({ t: 'rect', x: left + c * m, y: top + r * m, w: (e - c) * m + 0.02, h: m + 0.02, fill: it.color || '#000000', role: 'qr' });
            c = e;
          }
        }
        return ops;
      },
    };
  };
  // Wreath (or any frame art with an opening): inner items centred in the opening with equal gaps
  ITEM.frame = (it, s, env) => {
    const id = env.setId + '/' + it.id; const A = WF.assets[id]; const m = A.meta;
    const art = ITEM.art({ id: it.id, w: it.w }, s, env);
    const W = it.w * s, H = W * m.h / m.w;
    const mask = getMask(id);
    // every card in a set puts its words at the same spot: the centre that balances a typical two-line label
    if (!mask.anchor) mask.anchor = placeInMask(mask, 0.34 * mask.w, 0.29 * mask.w, 0);
    const marg = it.margin ? it.margin * s / W * mask.w : 0;
    // search only near that centre, so every label sits in about the same place but still has even room
    const near = { x0: mask.anchor.cx - 0.07 * mask.w, x1: mask.anchor.cx + 0.07 * mask.w, y0: mask.anchor.cy - 0.06 * mask.w, y1: mask.anchor.cy + 0.06 * mask.w };
    let inner, f = 1, pos = null;
    for (let tries = 0; tries < 40; tries++) {
      inner = measureStack(it.inner, s * f, env);
      pos = placeInMask(mask, inner.w / W * mask.w, inner.h / W * mask.w, marg, near);
      if (pos) break;
      f *= 0.96;
    }
    if (!pos) pos = mask.anchor;
    return {
      w: art.w, h: art.h, innerScale: f,
      draw: (cx, top) => {
        const ops = art.draw(cx, top);
        const imgX = ops[0].x, imgY = ops[0].y;
        const icx = imgX + pos.cx / mask.w * W, icy = imgY + pos.cy / mask.w * W;
        const io = drawStack(inner, icx, icy - inner.h / 2);
        ops.push(...io.map((o) => Object.assign(o, { inFrame: true })));
        return ops;
      },
    };
  };
  const masks = {};
  function getMask(id) {
    if (masks[id]) return masks[id];
    const mm = WF.assets[id].meta.mask; const bytes = b64ToBytes(mm.bits);
    const w = mm.w, h = mm.h; const a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = (bytes[i >> 3] >> (7 - (i & 7))) & 1;
    // distance to nearest ink in each direction, per cell (inclusive)
    const BIG = 1e6;
    const left = new Float32Array(w * h), right = new Float32Array(w * h), up = new Float32Array(w * h), down = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      let last = -BIG; for (let x = 0; x < w; x++) { if (a[y * w + x]) last = x; left[y * w + x] = x - last; }
      last = BIG; for (let x = w - 1; x >= 0; x--) { if (a[y * w + x]) last = x; right[y * w + x] = last - x; }
    }
    for (let x = 0; x < w; x++) {
      let last = -BIG; for (let y = 0; y < h; y++) { if (a[y * w + x]) last = y; up[y * w + x] = y - last; }
      last = BIG; for (let y = h - 1; y >= 0; y--) { if (a[y * w + x]) last = y; down[y * w + x] = last - y; }
    }
    return (masks[id] = { w, h, a, left, right, up, down });
  }
  // room around a bw x bh box centred at (cx, cy), or null if the box touches ink
  function gapsAt(M, cx, cy, bw, bh) {
    const { w, h } = M; const x0 = Math.floor(cx - bw / 2), x1 = Math.ceil(cx + bw / 2), y0 = Math.floor(cy - bh / 2), y1 = Math.ceil(cy + bh / 2);
    if (x0 < 1 || y0 < 1 || x1 >= w - 1 || y1 >= h - 1) return null;
    let L = 1e9, R = 1e9, T = 1e9, B = 1e9;
    for (let y = y0; y <= y1; y++) { const l = M.left[y * w + x1]; if (l <= x1 - x0) return null; L = Math.min(L, l - (x1 - x0)); R = Math.min(R, M.right[y * w + x1]); }
    for (let x = x0; x <= x1; x++) { T = Math.min(T, M.up[y0 * w + x]); B = Math.min(B, M.down[y1 * w + x]); }
    return { L, R, T, B };
  }
  // find centre (mask px) for a bw x bh box with balanced gaps; null if it does not fit
  function placeInMask(M, bw, bh, margin, near) {
    const { w, h } = M; let best = null; const CAP = near ? w : w * 0.35;
    const step = near ? 0.5 : 1;
    const X0 = near ? near.x0 : w * 0.25, X1 = near ? near.x1 : w * 0.75, Y0 = near ? near.y0 : h * 0.25, Y1 = near ? near.y1 : h * 0.75;
    for (let cy = Y0; cy <= Y1; cy += step) {
      const y0 = Math.floor(cy - bh / 2), y1 = Math.ceil(cy + bh / 2);
      if (y0 < 1 || y1 >= h - 1) continue;
      for (let cx = X0; cx <= X1; cx += step) {
        const x0 = Math.floor(cx - bw / 2), x1 = Math.ceil(cx + bw / 2);
        if (x0 < 1 || x1 >= w - 1) continue;
        let L = 1e9, R = 1e9, T = 1e9, B = 1e9, ok = true;
        for (let y = y0; y <= y1; y++) {
          const l = M.left[y * w + x1]; if (l <= x1 - x0) { ok = false; break; }
          L = Math.min(L, l - (x1 - x0)); R = Math.min(R, M.right[y * w + x1]);
        }
        if (!ok) continue;
        for (let x = x0; x <= x1; x++) { T = Math.min(T, M.up[y0 * w + x]); B = Math.min(B, M.down[y1 * w + x]); }
        L = Math.min(L, CAP); R = Math.min(R, CAP); T = Math.min(T, CAP); B = Math.min(B, CAP);
        if (Math.min(L, R, T, B) < margin) continue;
        const score = Math.abs(L - R) + Math.abs(T - B) - 0.01 * Math.min(L, R, T, B);
        if (!best || score < best.score) best = { score, cx, cy, L, R, T, B };
      }
    }
    return best;
  }
  WF._placeInMask = placeInMask; WF._getMask = getMask;

  // measure a list of items with gaps (gap = ink-to-ink space before the item, in ref pt)
  function measureStack(items, s, env) {
    const out = []; let h = 0, w = 0;
    for (const it of items) {
      if (!it || it.skip) continue;
      if (it.k === 'text' && (it.text == null || String(it.text).trim() === '')) continue;
      const m = ITEM[it.k](it, s, env);
      if (m.skip) continue;
      const gap = out.length ? (it.gap || 0) * s : 0;
      out.push({ m, gap, it }); h += gap + m.h; w = Math.max(w, m.w);
    }
    return { parts: out, h, w, s };
  }
  function drawStack(st, cx, top) {
    const ops = []; let y = top; const boxes = [];
    for (const p of st.parts) {
      y += p.gap;
      ops.push(...p.m.draw(cx, y));
      boxes.push({ top: y, bottom: y + p.m.h, k: p.it.k });
      y += p.m.h;
    }
    ops.boxes = boxes;
    return ops;
  }
  // Fit a stack into a region (shrinks everything evenly if too tall or wide), centred vertically in it
  WF.stackInRegion = function (items, s, env, region) {
    let f = 1, st;
    for (let i = 0; i < 40; i++) {
      st = measureStack(items, s * f, env);
      if (st.h <= region.h + 0.01 && st.w <= region.w + 0.01) break;
      f *= 0.97;
    }
    const top = region.y + (region.h - st.h) / 2;
    const ops = drawStack(st, region.x + region.w / 2, top);
    return { ops, fit: f, h: st.h, top, boxes: ops.boxes, region };
  };
  WF.measureStack = measureStack; WF.drawStack = drawStack; WF.ITEM = ITEM;

  // ---------- page art ----------
  WF.artOps = function (env, layers, page, s) {
    const ops = [];
    for (const L of layers) {
      const id = env.setId + '/' + L.id; const m = WF.assets[id].meta;
      if (L.mode === 'cover') {
        const B = page.bleedBox; const sc = Math.max(B.w / m.w, B.h / m.h); const w = m.w * sc, h = m.h * sc;
        ops.push({ t: 'img', id, x: B.x + (B.w - w) / 2, y: B.y + (B.h - h) / 2, w, h, role: 'bg' });
        continue;
      }
      let w = (L.wFrac ? L.wFrac * page.w : L.w * s);
      const inset = (L.inset || 0) * s; // inset of the image box from the trim edge
      const b = (L.anchor === 'tl' || L.anchor === 'br') && inset <= 0 ? page.bleed : 0; // edge art runs into the bleed
      w += b; const h = w * m.h / m.w;
      let x, y;
      if (L.anchor === 'tl') { x = inset - b; y = inset - b; }
      else if (L.anchor === 'br') { x = page.w - w - inset + b; y = page.h - h - inset + b; }
      else if (L.anchor === 'top') { x = (page.w - w) / 2; y = inset; }
      else if (L.anchor === 'bottom') { x = (page.w - w) / 2; y = page.h - h - inset; }
      ops.push({ t: 'img', id, x: page.x + x, y: page.y + y, w, h, rot180: !!L.rot180, role: 'bg' });
    }
    return ops;
  };

  // ---------- buyer's photo ----------
  // A photo the buyer chose stays on their device: the app registers it as an asset ('photo/...') in memory.
  // ph = { id, w, h, fx, fy, zoom }: fx/fy (0..1) is the point of the photo kept in the middle of the frame, zoom >= 1.
  // frame = { x, y, w, h } in points. The photo covers the frame and is clipped to it.
  WF.photoOps = function (ph, frame, role) {
    const sc = Math.max(frame.w / ph.w, frame.h / ph.h) * Math.max(1, ph.zoom || 1);
    const W = ph.w * sc, H = ph.h * sc;
    const fx = ph.fx == null ? 0.5 : ph.fx, fy = ph.fy == null ? 0.4 : ph.fy;
    const x = Math.min(frame.x, Math.max(frame.x + frame.w - W, frame.x + frame.w / 2 - fx * W));
    const y = Math.min(frame.y, Math.max(frame.y + frame.h - H, frame.y + frame.h / 2 - fy * H));
    return { ops: [{ t: 'img', id: ph.id, x, y, w: W, h: H, clip: { x: frame.x, y: frame.y, w: frame.w, h: frame.h }, role: role || 'bg' }], pxPerPt: 1 / sc };
  };
  WF.hasPhoto = (d, cardId) => { const ph = d && d.photos && d.photos[cardId]; return ph && WF.assets[ph.id] ? ph : null; };

  // ---------- words, dates, times ----------
  const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  WF.numberWords = function (n) {
    n = Math.floor(n);
    if (n < 0) return String(n);
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + WF.numberWords(n % 100) : '');
    return String(n);
  };
  WF.tableLabel = function (v) {
    const t = String(v == null ? '' : v).trim();
    if (/^\d+$/.test(t)) return 'Table ' + WF.numberWords(parseInt(t, 10));
    const m = t.match(/^table\s*(\d+)$/i); if (m) return 'Table ' + WF.numberWords(parseInt(m[1], 10));
    return t;
  };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function parseDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return { y: +m[1], mo: +m[2], d: +m[3], wd: d.getUTCDay() };
  }
  WF.fmtDate = function (iso, style, region) {
    const p = parseDate(iso); if (!p) return '';
    const intl = region === 'intl'; const pad = (n) => String(n).padStart(2, '0');
    switch (style) {
      case 'weekday': return intl ? `${DAYS[p.wd]}, ${p.d} ${MONTHS[p.mo - 1]} ${p.y}` : `${DAYS[p.wd]}, ${MONTHS[p.mo - 1]} ${p.d}, ${p.y}`;
      case 'dots': return intl ? `${pad(p.d)}.${pad(p.mo)}.${p.y}` : `${pad(p.mo)}.${pad(p.d)}.${p.y}`;
      default: return intl ? `${p.d} ${MONTHS[p.mo - 1]} ${p.y}` : `${MONTHS[p.mo - 1]} ${p.d}, ${p.y}`;
    }
  };
  const HOURW = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  WF.fmtTime = function (hhmm, style, region) {
    const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); if (!m) return '';
    const H = +m[1], M = +m[2];
    if (style === 'words') {
      const part = H === 12 && M === 0 ? 'noon' : H < 12 ? 'in the morning' : H < 17 ? 'in the afternoon' : 'in the evening';
      if (H === 12 && M === 0) return 'at twelve o\'clock noon';
      const h12 = HOURW[H % 12], next = HOURW[(H + 1) % 12];
      let t;
      if (M === 0) t = `${h12} o'clock`;
      else if (M === 15) t = `quarter past ${h12}`;
      else if (M === 30) t = `half past ${h12}`;
      else if (M === 45) t = `quarter to ${next}`;
      else t = `${h12} ${WF.numberWords(M).toLowerCase()}`;
      return `at ${t} ${part}`;
    }
    const h = H % 12 === 0 ? 12 : H % 12; const ap = H < 12 ? 'AM' : 'PM';
    return region === 'intl' ? `${h}:${String(M).padStart(2, '0')} ${ap.toLowerCase()}` : `${h}:${String(M).padStart(2, '0')} ${ap}`;
  };

  // ---------- guest lists ----------
  WF.parseCSV = function (text) {
    text = String(text).replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/)[0] || '';
    const delim = (firstLine.match(/\t/g) || []).length > 0 ? '\t' : (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  };
  // minimal .xlsx reader (first sheet, values only) using fflate
  WF.parseXLSX = function (bytes) {
    const files = G.fflate.unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    const txt = (p) => (files[p] ? G.fflate.strFromU8(files[p]) : null);
    const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
    const tText = (xml) => { let out = ''; xml.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (_, t) => { out += unesc(t); }); return out; };
    const shared = [];
    const ss = txt('xl/sharedStrings.xml');
    if (ss) ss.replace(/<si>([\s\S]*?)<\/si>/g, (_, si) => { shared.push(tText(si)); });
    // sheets in workbook order; the first one that looks like a guest list wins, else the first sheet
    const paths = [];
    const wb = txt('xl/workbook.xml'), rels = txt('xl/_rels/workbook.xml.rels');
    if (wb && rels) {
      wb.replace(/<sheet\b[^>]*r:id="([^"]+)"/g, (_, id) => {
        const re = new RegExp('<Relationship\\b[^>]*Id="' + id + '"[^>]*Target="([^"]+)"');
        const re2 = new RegExp('<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="' + id + '"');
        const t = re.exec(rels) || re2.exec(rels);
        if (t) paths.push(t[1].startsWith('/') ? t[1].slice(1) : 'xl/' + t[1].replace(/^\.\//, ''));
      });
    }
    if (!paths.length) paths.push('xl/worksheets/sheet1.xml');
    let firstRows = null;
    for (const pth of paths) {
      const sh = txt(pth); if (!sh) continue;
      const rows = readSheet(sh);
      if (!firstRows) firstRows = rows;
      const hi = rows.findIndex((r) => r.some((c) => /^((guest|full|first)\s*)?name$|^guest$/i.test(String(c).trim())));
      if (hi >= 0) return rows.slice(hi);
    }
    if (!firstRows) throw new Error('No worksheet found in this file');
    return firstRows;
    function readSheet(sh) {
    const rows = [];
    sh.replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, (_, rowXml) => {
      const row = [];
      rowXml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (_, attrs, inner) => {
        const ref = /r="([A-Z]+)\d+"/.exec(attrs); const type = /t="([^"]+)"/.exec(attrs);
        let col = row.length;
        if (ref) { col = 0; for (const ch of ref[1]) col = col * 26 + (ch.charCodeAt(0) - 64); col -= 1; }
        let v = '';
        if (inner) {
          if (type && type[1] === 'inlineStr') v = tText(inner);
          else {
            const vm = /<v>([\s\S]*?)<\/v>/.exec(inner); v = vm ? unesc(vm[1]) : '';
            if (type && type[1] === 's') v = shared[+v] || '';
          }
        }
        row[col] = v;
      });
      for (let i = 0; i < row.length; i++) if (row[i] == null) row[i] = '';
      rows.push(row);
    });
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
    }
  };
  // rows -> [{name, table, meal}], with header detection
  WF.guestsFromRows = function (rows) {
    if (!rows.length) return { guests: [], note: 'The list is empty.' };
    const head = rows[0].map((c) => String(c).trim().toLowerCase());
    const find = (re) => head.findIndex((h) => re.test(h));
    let iName = find(/^(guest\s*)?(full\s*)?name$|guest|^name/), iFirst = find(/first/), iLast = find(/last|surname|family/),
      iTable = find(/table/), iMeal = find(/meal|entr[eé]e|menu|dinner|choice/);
    const hasHeader = [iName, iFirst, iLast, iTable, iMeal].some((i) => i >= 0);
    let data = rows;
    if (hasHeader) data = rows.slice(1);
    else { iName = 0; iTable = rows[0].length > 1 ? 1 : -1; iMeal = rows[0].length > 2 ? 2 : -1; }
    if (iName >= 0 && (iName === iFirst || iName === iLast)) iName = -1;
    const guests = [];
    for (const r of data) {
      const g = (i) => (i >= 0 && r[i] != null ? String(r[i]).replace(/\s+/g, ' ').trim().normalize('NFC') : '');
      let name = iName >= 0 ? g(iName) : [g(iFirst), g(iLast)].filter(Boolean).join(' ');
      if (!name || /^example\b/i.test(name)) continue; // the template's sample row
      let table = g(iTable).replace(/\.0+$/, '');
      guests.push({ name, table, meal: g(iMeal) });
    }
    const seen = new Map(); for (const g of guests) seen.set(g.name.toLowerCase(), (seen.get(g.name.toLowerCase()) || 0) + 1);
    const dupes = [...seen.entries()].filter(([, n]) => n > 1).map(([k]) => guests.find((g) => g.name.toLowerCase() === k).name);
    return { guests, dupes, note: hasHeader ? '' : 'No header row found, so column 1 was read as the name and column 2 as the table.' };
  };
  WF.tablesFromGuests = function (guests) {
    const order = []; const by = new Map();
    for (const g of guests) {
      const key = g.table || '';
      if (!key) continue;
      if (!by.has(key)) { by.set(key, []); order.push(key); }
      by.get(key).push(g.name);
    }
    const num = (k) => { const m = /^(?:table\s*)?(\d+)$/i.exec(k); return m ? +m[1] : null; };
    order.sort((a, b) => {
      const na = num(a), nb = num(b);
      if (na != null && nb != null) return na - nb;
      if (na != null) return 1; if (nb != null) return -1; // named tables (e.g. Head Table) first
      return 0;
    });
    return order.map((k) => ({ key: k, label: WF.tableLabel(k), names: by.get(k) }));
  };

  // ---------- page building ----------
  // page: W,H full size (with bleed); x,y,w,h the trim box; bleedBox the full page
  WF.makePage = function (w, h, bleed) {
    const b = bleed || 0;
    return { W: w + 2 * b, H: h + 2 * b, x: b, y: b, w, h, bleed: b, bleedBox: { x: 0, y: 0, w: w + 2 * b, h: h + 2 * b } };
  };
  WF.watermarkOps = function (pw, ph, env) {
    const font = env.watermarkFont || 'sans500';
    const size = Math.min(pw, ph) * 0.16; const str = 'SAMPLE';
    const sh = shape(font, size, str, 0.1); const a = 30 * Math.PI / 180;
    const cx = pw / 2, cy = ph / 2; const w = sh.width; const hm = (sh.ink.y0 + sh.ink.y1) / 2;
    // start point so that the rotated text's centre lands on the page centre
    const x = cx - Math.cos(a) * w / 2 + Math.sin(a) * hm;
    const y = cy + Math.sin(a) * w / 2 + Math.cos(a) * hm;
    return [{ t: 'text', font, size, track: 0.1, str, x, y, color: '#4a5a45', opacity: 0.22, rot: 30, role: 'watermark' }];
  };

  // Build all pages for one card. Returns [{w,h,ops,name,trim}]
  WF.buildCard = async function (set, cardId, sizeId, data, opts) {
    opts = opts || {};
    const card = set.cards.find((c) => c.id === cardId);
    const size = card.sizes.find((z) => z.id === sizeId);
    await WF.ensureFonts(set);
    await WF.ensureAssets(set, card.assets);
    const env = { setId: set.id, ink: set.ink, region: size.region, set, card, size, opts, watermarkFont: set.watermarkFont };
    const pages = card.build(env, data, size, opts);
    for (const p of pages) {
      if (opts.locked) p.ops.push(...WF.watermarkOps(p.W, p.H, env));
    }
    return pages;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
