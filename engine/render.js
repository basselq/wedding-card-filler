/* Renderers for the draw ops made by core.js: PDF (pdf-lib) and canvas (preview, PNG). */
(function (G) {
  'use strict';
  const WF = G.WF;
  const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  // pages: [{W,H,ops}] in points, y down. Returns Uint8Array.
  WF.toPDF = async function (pages, meta) {
    const P = G.PDFLib; const doc = await P.PDFDocument.create();
    doc.registerFontkit(G.fontkit);
    if (meta && meta.title) doc.setTitle(meta.title);
    doc.setCreator('Wedding card filler'); doc.setProducer('Wedding card filler');
    const fonts = {}, imgs = {};
    const font = async (k) => fonts[k] || (fonts[k] = await doc.embedFont(WF.fonts[k].bytes, { subset: false, features: WF.FEATURES }));
    const img = async (id) => imgs[id] || (imgs[id] = await (/^data:image\/jpe?g/.test(WF.assets[id].url) ? doc.embedJpg(WF.assetBytes(id)) : doc.embedPng(WF.assetBytes(id))));
    for (const pg of pages) {
      const page = doc.addPage([pg.W, pg.H]);
      if (pg.trim && pg.bleed) {
        page.setTrimBox(pg.trim.x, pg.H - pg.trim.y - pg.trim.h, pg.trim.w, pg.trim.h);
        page.setBleedBox(0, 0, pg.W, pg.H);
      }
      for (const o of pg.ops) {
        if (o.t === 'img') {
          const im = await img(o.id);
          if (o.clip) {
            const c = o.clip;
            page.pushOperators(P.pushGraphicsState(), P.rectangle(c.x, pg.H - c.y - c.h, c.w, c.h), P.clip(), P.endPath());
            page.drawImage(im, { x: o.x, y: pg.H - o.y - o.h, width: o.w, height: o.h });
            page.pushOperators(P.popGraphicsState());
          } else if (o.rot180) page.drawImage(im, { x: o.x + o.w, y: pg.H - o.y, width: o.w, height: o.h, rotate: P.degrees(180) });
          else page.drawImage(im, { x: o.x, y: pg.H - o.y - o.h, width: o.w, height: o.h });
        } else if (o.t === 'text') {
          const f = await font(o.font); const c = P.rgb(...hex(o.color));
          const base = { size: o.size, font: f, color: c, opacity: o.opacity == null ? 1 : o.opacity };
          if (o.rot) base.rotate = P.degrees(o.rot);
          if (!o.track) { page.drawText(o.str, Object.assign({ x: o.x, y: pg.H - o.y }, base)); continue; }
          // tracked text: one character at a time, same advances as the measuring code
          let x = 0; const a = (o.rot || 0) * Math.PI / 180;
          for (const ch of Array.from(o.str)) {
            page.drawText(ch, Object.assign({ x: o.x + Math.cos(a) * x, y: pg.H - o.y + Math.sin(a) * x }, base));
            x += WF.shape(o.font, o.size, ch, 0).width + o.track * o.size;
          }
        } else if (o.t === 'rect') {
          const opt = { x: o.x, y: pg.H - o.y - o.h, width: o.w, height: o.h };
          if (o.fill) opt.color = P.rgb(...hex(o.fill));
          if (o.stroke) { opt.borderColor = P.rgb(...hex(o.stroke)); opt.borderWidth = o.lw; }
          page.drawRectangle(opt);
        } else if (o.t === 'line') {
          page.drawLine({ start: { x: o.x1, y: pg.H - o.y1 }, end: { x: o.x2, y: pg.H - o.y2 }, thickness: o.lw, color: P.rgb(...hex(o.color)), dashArray: o.dash || undefined });
        }
      }
    }
    return doc.save();
  };

  // ---------- canvas ----------
  const imgCache = {};
  async function loadImg(id) {
    if (imgCache[id]) return imgCache[id];
    const url = WF.assets[id].url;
    if (typeof window === 'undefined') { const { loadImage } = require('@napi-rs/canvas'); imgCache[id] = await loadImage(Buffer.from(url.split(',')[1], 'base64')); }
    else imgCache[id] = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    return imgCache[id];
  }
  const pathCache = new Map();
  function drawRun(ctx, fontKey, size, str, x, y) {
    const fk = WF.fonts[fontKey].fk; const k = size / fk.unitsPerEm; let cx = x;
    for (const g of fk.layout(str, WF.FEATURES).glyphs) {
      let fn = pathCache.get(fontKey + ':' + g.id);
      if (!fn) { fn = g.path.toFunction(); pathCache.set(fontKey + ':' + g.id, fn); }
      ctx.save(); ctx.translate(cx, y); ctx.scale(k, -k); ctx.beginPath(); fn(ctx); ctx.fill(); ctx.restore();
      cx += g.advanceWidth * k;
    }
  }
  // draw one page onto a 2D context at `scale` px per point
  WF.drawPage = async function (ctx, pg, scale, bg) {
    ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = bg || '#ffffff'; ctx.fillRect(0, 0, pg.W, pg.H);
    for (const o of pg.ops) {
      if (o.t === 'img') {
        const im = await loadImg(o.id);
        if (o.clip) { ctx.save(); ctx.beginPath(); ctx.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); ctx.clip(); ctx.drawImage(im, o.x, o.y, o.w, o.h); ctx.restore(); }
        else if (o.rot180) { ctx.save(); ctx.translate(o.x + o.w, o.y + o.h); ctx.rotate(Math.PI); ctx.drawImage(im, 0, 0, o.w, o.h); ctx.restore(); }
        else ctx.drawImage(im, o.x, o.y, o.w, o.h);
      } else if (o.t === 'text') {
        ctx.save(); ctx.fillStyle = o.color; ctx.globalAlpha = o.opacity == null ? 1 : o.opacity;
        ctx.translate(o.x, o.y); if (o.rot) ctx.rotate(-o.rot * Math.PI / 180);
        if (!o.track) drawRun(ctx, o.font, o.size, o.str, 0, 0);
        else { let x = 0; for (const ch of Array.from(o.str)) { drawRun(ctx, o.font, o.size, ch, x, 0); x += WF.shape(o.font, o.size, ch, 0).width + o.track * o.size; } }
        ctx.restore();
      } else if (o.t === 'rect') {
        if (o.fill) { ctx.fillStyle = o.fill; ctx.fillRect(o.x, o.y, o.w, o.h); }
        if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.lw; ctx.strokeRect(o.x, o.y, o.w, o.h); }
      } else if (o.t === 'line') {
        ctx.strokeStyle = o.color; ctx.lineWidth = o.lw; ctx.setLineDash(o.dash || []); ctx.beginPath(); ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2, o.y2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore();
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
