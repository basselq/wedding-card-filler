/* Page logic: form, guest list, preview and downloads. Runs entirely in the browser. */
(function () {
  'use strict';
  const WF = window.WF;
  const params = new URLSearchParams(location.search);
  const set = WF.sets[params.get('set') || 'sage'] || WF.sets.sage;
  const KEY = 'wf:' + set.id;
  const $ = (id) => document.getElementById(id);

  // ---------- state ----------
  const blank = () => ({ details: Object.assign({}, set.sample), guests: [], cards: {}, region: 'us', card: set.cards[0].id, size: {}, bleed: false, page: 0, sample: true, photos: {} });
  let st = blank();
  try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved && saved.details) st = Object.assign(blank(), saved); } catch (e) { /* ignore */ }
  let unlocked = false;
  try { unlocked = localStorage.getItem(KEY + ':unlocked') === set.unlockHash; } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full or blocked */ } };

  const card = () => set.cards.find((c) => c.id === st.card);
  const sizesFor = (c) => c.sizes.filter((z) => z.region === st.region || z.region === 'any');
  // the chosen size may belong to either region (the menu lists both); with none chosen, the first size of the current region
  const size = () => { const c = card(); const own = c.sizes.find((z) => z.id === st.size[c.id]); const list = sizesFor(c);
    return own && (own.region === st.region || own.region === 'any') ? own : list[0]; };
  const data = () => Object.assign({}, st.details, { guests: st.guests, cards: st.cards, region: st.region, photos: st.photos || {} });
  const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ---------- unlock ----------
  function showUnlock() {
    $('unlockState').textContent = unlocked ? 'Unlocked' : 'Sample mode';
    $('unlockState').className = 'pill' + (unlocked ? ' ok' : '');
    $('unlockForm').hidden = unlocked;
    $('unlockMsg').textContent = unlocked ? 'Your downloads are free of the SAMPLE mark.' : 'Your code is in the PDF you downloaded from Etsy. Until you enter it, downloads carry a SAMPLE mark.';
  }
  $('unlockForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const h = WF.sha256(WF.normCode($('unlockCode').value));
    if (h === set.unlockHash) { unlocked = true; try { localStorage.setItem(KEY + ':unlocked', h); } catch (er) { /* ignore */ } showUnlock(); refresh(); }
    else { $('unlockMsg').textContent = 'That code doesn\u2019t match. Check the code in your Etsy download and try again.'; }
  });

  // ---------- shared fields ----------
  function input(f, value, placeholder, onInput) {
    const wrap = document.createElement('label'); wrap.className = 'lab';
    wrap.appendChild(document.createTextNode(f.label));
    let el;
    if (f.type === 'textarea') { el = document.createElement('textarea'); el.rows = Math.min(5, Math.max(2, String(placeholder || value || '').split('\n').length)); }
    else { el = document.createElement('input'); el.type = f.type || 'text'; }
    el.value = value || ''; if (placeholder != null) el.placeholder = placeholder;
    el.addEventListener('input', () => onInput(el.value));
    wrap.appendChild(el); return wrap;
  }
  function buildShared() {
    const box = $('sharedFields'); box.innerHTML = '';
    for (const f of set.shared) box.appendChild(input(f, st.details[f.key], '', (v) => { st.details[f.key] = v; save(); renderCardFields(true); refresh(); }));
  }

  // ---------- guests ----------
  function setGuests(rows, source) {
    const res = WF.guestsFromRows(rows);
    st.guests = res.guests; save();
    const msgs = [];
    if (res.note) msgs.push(res.note);
    msgs.push(`${res.guests.length} guests read from ${source}.`);
    const noTable = res.guests.filter((g) => !g.table).length;
    if (noTable) msgs.push(`${noTable} guest${noTable > 1 ? 's have' : ' has'} no table, so they are left off the seating chart and table numbers.`);
    if (res.dupes && res.dupes.length) msgs.push(`Listed twice: ${res.dupes.slice(0, 5).join(', ')}${res.dupes.length > 5 ? ' and more' : ''}. Each copy gets its own card.`);
    let bad = []; try { bad = res.guests.filter((g) => WF.missingGlyphs('serif500', g.name).length); } catch (e) { /* fonts still loading */ }
    if (bad.length) msgs.push(`The card font can't print the letters in ${bad.slice(0, 4).map((g) => g.name).join(', ')}${bad.length > 4 ? ` and ${bad.length - 4} more` : ''}; those letters would print as empty boxes.`);
    $('guestMsg').textContent = msgs.join(' ');
    showGuests(); refresh();
  }
  function showGuests() {
    $('guestCount').textContent = st.guests.length ? `(${st.guests.length})` : '';
    const t = WF.tablesFromGuests(st.guests);
    $('guestTables').textContent = t.length ? t.map((x) => `${x.label}: ${x.names.length}`).join('  ·  ') : '';
  }
  $('guestFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      let text = null;
      if (!/\.xlsx$/i.test(f.name)) {
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
        catch (er) { text = new TextDecoder('windows-1252').decode(buf); } // older Excel saves CSV this way
      }
      const rows = text == null ? WF.parseXLSX(buf) : WF.parseCSV(text);
      setGuests(rows, f.name);
    } catch (er) { $('guestMsg').textContent = 'That file could not be read. Save it as .xlsx or .csv and try again. (' + er.message + ')'; }
    e.target.value = '';
  });
  let pasteT;
  $('guestPaste').addEventListener('input', () => { clearTimeout(pasteT); pasteT = setTimeout(() => { const v = $('guestPaste').value; if (v.trim()) setGuests(WF.parseCSV(v), 'the pasted list'); }, 400); });
  $('templateBtn').addEventListener('click', async () => {
    try {
      await WF.loadScript('templates/guest-list-template.js');
      await download(new Blob([WF.b64ToBytes(WF.guestTemplate)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'guest-list-template.xlsx');
    } catch (e) { await download(new Blob(['\uFEFFName,Table,Meal\n'], { type: 'text/csv' }), 'guest-list-template.csv'); }
  });
  $('sampleGuestsBtn').addEventListener('click', () => {
    const names = ['Amelia Hartwell', 'James Okafor', 'Sofia Rahimi', 'Noah Chen', 'Margaret Ellington-Whitfield', 'Liam Patel', 'Yasmin Haddad', 'Ethan Brooks', 'Olivia Dubois', 'Lucas Moreau', 'Zoë Müller', 'Mateo García'];
    setGuests([['Name', 'Table'], ...names.map((n, i) => [n, String(Math.floor(i / 4) + 1)])], 'the sample list');
  });

  // ---------- card picker and fields ----------
  function buildCards() {
    const box = $('cardList'); box.innerHTML = '';
    for (const c of set.cards) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = c.name; b.className = c.id === st.card ? 'on' : ''; b.setAttribute('aria-pressed', c.id === st.card ? 'true' : 'false');
      b.addEventListener('click', () => { st.card = c.id; st.page = 0; save(); buildCards(); buildSizes(); renderCardFields(); refresh(); });
      box.appendChild(b);
    }
    document.querySelectorAll('.seg button').forEach((b) => { b.classList.toggle('on', b.dataset.region === st.region); b.setAttribute('aria-checked', b.dataset.region === st.region ? 'true' : 'false'); });
  }
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => { st.region = b.dataset.region; save(); buildCards(); buildSizes(); renderCardFields(true); refresh(); }));
  // every size of the card, grouped US / International / Phone; picking one from the other group switches the region
  // (which also sets the date style and the default sizes for the other cards)
  function buildSizes() {
    const c = card(); const sel = $('sizeSel'); sel.innerHTML = '';
    for (const [reg, label] of [['us', 'US sizes'], ['intl', 'International sizes'], ['any', 'Phone']]) {
      const list = c.sizes.filter((z) => z.region === reg); if (!list.length) continue;
      const g = document.createElement('optgroup'); g.label = label;
      for (const z of list) { const o = document.createElement('option'); o.value = z.id; o.textContent = z.label; g.appendChild(o); }
      sel.appendChild(g);
    }
    sel.value = size().id;
  }
  $('sizeSel').addEventListener('change', () => {
    const c = card(); const z = c.sizes.find((x) => x.id === $('sizeSel').value); if (!z) return;
    st.size[st.card] = z.id; st.page = 0;
    if (z.region !== 'any' && z.region !== st.region) { st.region = z.region; buildCards(); renderCardFields(true); }
    save(); refresh();
  });
  function renderCardFields(placeholdersOnly) {
    const c = card(); const d = data(); const region = size().region === 'any' ? st.region : size().region;
    const box = $('cardFields');
    if (placeholdersOnly && box.dataset.card === c.id) {
      box.querySelectorAll('[data-key]').forEach((el) => { const f = c.fields.find((x) => x.key === el.dataset.key); el.placeholder = autoText(f, d, region); });
      return;
    }
    box.innerHTML = ''; box.dataset.card = c.id;
    st.cards[c.id] = st.cards[c.id] || {};
    for (const f of c.fields) {
      const w = input(f, st.cards[c.id][f.key], autoText(f, d, region), (v) => { st.cards[c.id][f.key] = v; save(); refresh(); });
      w.querySelector('input,textarea').dataset.key = f.key; box.appendChild(w);
    }
    photoControls(c);
    const ob = $('cardOptions'); ob.innerHTML = '';
    for (const o of c.options || []) {
      const l = document.createElement('label'); l.className = 'chk';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = WF.optValue(c, d, o.key);
      cb.addEventListener('change', () => { st.cards[c.id]['opt:' + o.key] = cb.checked; save(); refresh(); });
      l.appendChild(cb); l.appendChild(document.createTextNode(' ' + o.label)); ob.appendChild(l);
    }
    if (c.needsGuests && !st.guests.length) $('guestStep').open = true;
  }
  // ---------- buyer's photo (save the date, thank-you card) ----------
  // The photo is read and shrunk in this browser and kept on this device; it is never uploaded.
  const PHOTO_MAX = 2400; let photoSeq = 0; const photoUnsaved = {};
  const photoKey = (cid) => KEY + ':photo:' + cid;
  // photos live in IndexedDB (room for several megabytes, unlike localStorage); if it is unavailable they last until the page closes
  const idb = (mode, fn) => new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no indexedDB'));
    const rq = indexedDB.open('wedding-card-photos', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('photos');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => { const db = rq.result; const tx = db.transaction('photos', mode); const r = fn(tx.objectStore('photos')); tx.oncomplete = () => { db.close(); res(r && r.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; };
  });
  const photoGet = (cid) => idb('readonly', (os) => os.get(photoKey(cid)));
  const photoPut = (cid, url) => idb('readwrite', (os) => os.put(url, photoKey(cid)));
  const photoDel = (cid) => idb('readwrite', (os) => os.delete(photoKey(cid))).catch(() => {});
  function registerPhoto(cid, url, w, h) { const id = 'photo/' + set.id + '/' + cid + '/' + (++photoSeq); WF.registerAsset(id, url, { w, h }); return id; }
  async function restorePhotos() {
    st.photos = st.photos || {};
    for (const cid of Object.keys(st.photos)) {
      const ph = st.photos[cid];
      if (ph && ph.id && WF.assets[ph.id]) continue; // still in memory
      let url = null; try { url = await photoGet(cid); } catch (e) { /* ignore */ }
      if (!url || !ph || !ph.w) { delete st.photos[cid]; continue; }
      ph.id = registerPhoto(cid, url, ph.w, ph.h);
    }
  }
  async function readPhoto(file) {
    let src;
    try { src = await createImageBitmap(file); }
    catch (e) {
      src = await new Promise((res, rej) => { const i = new Image(); const u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('unreadable')); }; i.src = u; });
    }
    const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
    if (!w0 || !h0) throw new Error('unreadable');
    const k = Math.min(1, PHOTO_MAX / Math.max(w0, h0)); const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
    return { url: cv.toDataURL('image/jpeg', 0.9), w, h };
  }
  function photoControls(c) {
    const box = $('photoBox'); box.innerHTML = ''; box.hidden = !c.photo; if (!c.photo) return;
    const ph = st.photos && st.photos[c.id];
    const row = document.createElement('div'); row.className = 'row';
    const lab = document.createElement('label'); lab.className = 'btn'; lab.textContent = ph ? 'Change photo' : 'Add a photo';
    const fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/jpeg,image/png,image/webp,image/*'; fi.hidden = true; lab.appendChild(fi); row.appendChild(lab);
    if (ph) { const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn ghost'; rm.textContent = 'Remove photo'; rm.addEventListener('click', () => { delete st.photos[c.id]; photoDel(c.id); save(); photoControls(c); refresh(); }); row.appendChild(rm); }
    box.appendChild(row);
    const hint = document.createElement('p'); hint.className = 'hint';
    hint.textContent = ph ? 'Move and zoom the photo so faces sit well above the leaves along its bottom edge.' + (photoUnsaved[c.id] ? ' This browser can\u2019t keep the photo, so add it again if you come back later.' : '')
      : 'Optional: add a photo (JPG or PNG) for a photo version of this card. It stays on this device and is never uploaded.';
    box.appendChild(hint);
    const msg = document.createElement('p'); msg.className = 'msg warn'; msg.id = 'photoMsg'; box.appendChild(msg);
    fi.addEventListener('change', async () => {
      const f = fi.files[0]; if (!f) return; msg.textContent = 'Reading the photo…';
      try {
        const r = await readPhoto(f);
        st.photos = st.photos || {};
        st.photos[c.id] = { id: registerPhoto(c.id, r.url, r.w, r.h), w: r.w, h: r.h, fx: 0.5, fy: 0.4, zoom: 1 };
        photoUnsaved[c.id] = false;
        save(); photoControls(c); refresh();
        try { await photoPut(c.id, r.url); } catch (e) { photoUnsaved[c.id] = true; photoControls(c); }
      } catch (e) { msg.textContent = 'This photo couldn\u2019t be read here. Try a JPG or PNG (on an iPhone, share it as "Most Compatible", or take a screenshot of it).'; }
    });
    if (!ph) return;
    const sl = (label, val, min, max, set1) => {
      const l = document.createElement('label'); l.className = 'lab'; l.textContent = label;
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.value = val; r.setAttribute('aria-label', label);
      r.addEventListener('input', () => { set1(+r.value); save(); refresh(); }); l.appendChild(r); box.appendChild(l);
    };
    sl('Move left or right', Math.round(ph.fx * 100), 0, 100, (v) => { ph.fx = v / 100; });
    sl('Move up or down', Math.round(ph.fy * 100), 0, 100, (v) => { ph.fy = v / 100; });
    sl('Zoom', Math.round((ph.zoom || 1) * 100), 100, 300, (v) => { ph.zoom = v / 100; });
  }
  function autoText(f, d, region) { return typeof f.auto === 'function' ? (f.auto(d, region) || '') : (f.def || ''); }

  // ---------- preview ----------
  let pages = [], job = 0, timer;
  function refresh() { clearTimeout(timer); timer = setTimeout(draw, 180); }
  async function build(c, z, opts) { return WF.buildCard(set, c.id, z.id, data(), Object.assign({ locked: !unlocked, bleed: st.bleed ? (z.region === 'intl' ? 3 * WF.MM : 9) : 0 }, opts || {})); }
  async function draw() {
    const my = ++job; const c = card(), z = size();
    $('busy').hidden = false; $('pngBtn').hidden = !z.png; $('bleed').disabled = z.allowBleed === false;
    try {
      const p = await build(c, z, { onlyPage: st.page || 0 });
      if (my !== job) return;
      pages = p; st.page = Math.min(st.page || 0, pages.length - 1);
      const pg = pages[st.page];
      const cv = $('preview'); const maxW = Math.max(280, (cv.parentElement.clientWidth || 600) - 34), maxH = Math.max(360, window.innerHeight * 0.68);
      const k = Math.min(maxW / pg.W, maxH / pg.H); const dpr = window.devicePixelRatio || 1;
      cv.style.width = Math.round(pg.W * k) + 'px'; cv.style.height = Math.round(pg.H * k) + 'px';
      cv.width = Math.round(pg.W * k * dpr); cv.height = Math.round(pg.H * k * dpr);
      await WF.drawPage(cv.getContext('2d'), pg, k * dpr, set.paper);
      if (pg.bleed) { const ctx = cv.getContext('2d'); ctx.save(); ctx.scale(k * dpr, k * dpr); ctx.strokeStyle = '#d33'; ctx.setLineDash([4, 3]); ctx.lineWidth = 0.6; ctx.strokeRect(pg.trim.x, pg.trim.y, pg.trim.w, pg.trim.h); ctx.restore(); }
      $('previewTitle').textContent = `${c.name} · ${z.label}`;
      cv.setAttribute('aria-label', `Preview of the ${c.name.toLowerCase()}, ${z.label}` + (pages.length > 1 ? `, page ${st.page + 1} of ${pages.length}` : ''));
      $('pageNo').textContent = pages.length > 1 ? `${st.page + 1} of ${pages.length}` : '';
      $('prevPg').hidden = $('nextPg').hidden = pages.length < 2;
      $('warn').textContent = warnings(c, pages);
    } catch (e) { console.error(e); $('warn').textContent = 'Something went wrong drawing this card: ' + e.message; }
    finally { if (my === job) $('busy').hidden = true; }
  }
  function warnings(c, pgs) {
    const w = [];
    if (c.needsGuests && !st.guests.length) w.push('Add your guest list (step 2) to fill this card.');
    const missText = new Set();
    for (const p of pgs) for (const o of p.ops) if (o.t === 'text' && o.role !== 'watermark' && WF.missingGlyphs(o.font, o.str).length) missText.add(o.str);
    if (missText.size) w.push(`These lines have letters the font can't print, which would show as empty boxes: ${[...missText].slice(0, 4).join(', ')}${missText.size > 4 ? ' and more' : ''}.`);
    if (pgs[0] && pgs[0].fit && pgs[0].fit < 0.9) w.push('There is a lot of text, so everything on this card was made smaller to fit. Shorter lines will look better.');
    if (pgs[0] && pgs[0].nameSize && pgs[0].nameSize < 14) w.push(`With this many guests the names are small (${pgs[0].nameSize.toFixed(0)} pt, about ${(pgs[0].nameSize / 72 * 0.7 * 25.4).toFixed(1)} mm tall). A bigger poster size will make them easier to read.`);
    const ph = pgs[0] && pgs[0].photo;
    if (ph) {
      if (ph.out) { if (ph.pxPerPt < ph.out * 0.66) w.push('The photo is small for a phone image, so it may look soft. A larger original will look sharper.'); }
      else if (ph.pxPerPt * 72 < 150) w.push(`The photo is small for this size (about ${Math.round(ph.pxPerPt * 72)} dpi), so it may print blurry. Use the original photo, not one sent through a chat app, or zoom out.`);
    }
    const left = sampleLeft(c);
    if (left.length) w.push(`Still the sample wording: ${left.join(', ')}. Change ${left.length > 1 ? 'these' : 'this'} before you print.`);
    return w.join(' ');
  }
  // details still matching the sample couple, and sample text (menu dishes, hotel) never changed
  function sampleLeft(c) {
    const out = [];
    const used = new Set(['name1', 'name2', 'date']);
    if (/invitation|details|rsvp/.test(c.id)) ['full1', 'full2', 'time', 'venue', 'address', 'city', 'website', 'rsvpBy'].forEach((k) => used.add(k));
    if (c.id === 'savedate') used.add('city');
    for (const f of set.shared) if (used.has(f.key) && st.details[f.key] && st.details[f.key] === set.sample[f.key]) out.push(f.label.replace(/ \(optional\)/i, '').toLowerCase());
    const own = st.cards[c.id] || {};
    for (const f of c.fields) if (f.sample && !(own[f.key] || '').trim()) out.push(f.label.replace(/ \(optional\)/i, '').toLowerCase());
    return out.slice(0, 6);
  }
  $('prevPg').addEventListener('click', () => { if (st.page > 0) { st.page--; draw(); } });
  $('nextPg').addEventListener('click', () => { if (st.page < pages.length - 1) { st.page++; draw(); } });
  $('bleed').checked = st.bleed;
  $('bleed').addEventListener('change', () => { st.bleed = $('bleed').checked; save(); refresh(); });
  window.addEventListener('resize', refresh);

  // ---------- downloads ----------
  // Inside a Claude page, files go through Claude's save prompt; on any normal web host, a plain download link.
  let dlCap = null;
  const dlReady = (window.claude && typeof window.claude.use === 'function')
    ? Promise.resolve(window.claude.use('downloads')).then((d) => { dlCap = d; return d; }).catch(() => null)
    : Promise.resolve(null);
  const DL_MSG = {
    declined: 'The download was cancelled.',
    rate_limited: 'A save prompt is already open. Finish that one, then try again.',
    host_unavailable: 'This app can\u2019t save files here. Open this page in Chrome or on a computer to download it.',
    too_large: 'This file is too big to save here. Try one card at a time.',
  };
  async function download(blob, name) {
    const inClaude = window.claude && typeof window.claude.use === 'function';
    const d = dlCap || (inClaude ? await Promise.race([dlReady, new Promise((r) => setTimeout(() => r(null), 8000))]) : null);
    if (d) {
      try { await d.save({ filename: name, data: blob }); $('warn').textContent = ''; }
      catch (e) { $('warn').textContent = DL_MSG[e && e.code] || 'The file could not be saved here. Try opening this page in a browser on a computer.'; }
      return;
    }
    if (inClaude) $('warn').textContent = 'Saving files isn\u2019t available in this view. Open the page in a browser on a computer to download.';
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  const baseName = () => [slug(st.details.name1), slug(st.details.name2)].filter(Boolean).join('-') || 'wedding';
  async function pdfFor(c, z) {
    const p = await build(c, z);
    return { bytes: await WF.toPDF(p, { title: `${c.name} (${z.label})` }), name: `${baseName()}_${c.id}_${z.id}${unlocked ? '' : '_SAMPLE'}.pdf` };
  }
  async function busy(fn) { $('busy').hidden = false; document.body.classList.add('working'); try { await fn(); } catch (e) { console.error(e); $('warn').textContent = 'The download failed: ' + e.message; } finally { $('busy').hidden = true; document.body.classList.remove('working'); } }
  $('pdfBtn').addEventListener('click', () => busy(async () => { const r = await pdfFor(card(), size()); await download(new Blob([r.bytes], { type: 'application/pdf' }), r.name); }));
  $('pngBtn').addEventListener('click', () => busy(async () => {
    const z = size(); const p = await build(card(), z, { bleed: 0 }); const pg = p[0];
    const cv = document.createElement('canvas'); cv.width = Math.round(pg.W * z.png); cv.height = Math.round(pg.H * z.png);
    await WF.drawPage(cv.getContext('2d'), pg, z.png, set.paper);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png'));
    await download(b, `${baseName()}_${card().id}_phone${unlocked ? '' : '_SAMPLE'}.png`);
  }));
  $('allBtn').addEventListener('click', () => busy(async () => {
    const files = {};
    for (const c of set.cards) {
      if (c.needsGuests && !st.guests.length) continue;
      for (const z of sizesFor(c)) { if (z.png) continue; const r = await pdfFor(c, z); files[r.name] = r.bytes; }
    }
    const zip = window.fflate.zipSync(files, { level: 0 });
    await download(new Blob([zip], { type: 'application/zip' }), `${baseName()}_all-cards${unlocked ? '' : '_SAMPLE'}.zip`);
  }));
  $('saveBtn').addEventListener('click', () => download(new Blob([JSON.stringify({ set: set.id, saved: new Date().toISOString(), state: Object.assign({}, st, { photos: undefined }) }, null, 1)], { type: 'application/json' }), `${baseName()}_card-details.json`));
  $('loadFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); if (!j.state || !j.state.details) throw new Error('not a saved details file');
      const b = blank(); for (const k of Object.keys(b)) if (Object.prototype.hasOwnProperty.call(j.state, k) && k !== '__proto__') b[k] = j.state[k];
      st = b; save(); init();
    }
    catch (er) { $('warn').textContent = 'That file could not be opened: ' + er.message; }
    e.target.value = '';
  });
  let resetArmed = 0;
  $('resetBtn').addEventListener('click', () => {
    if (Date.now() - resetArmed > 5000) { resetArmed = Date.now(); $('resetBtn').textContent = 'Tap again to clear everything'; setTimeout(() => { $('resetBtn').textContent = 'Start over'; }, 5000); return; }
    resetArmed = 0; $('resetBtn').textContent = 'Start over';
    for (const cid of Object.keys(st.photos || {})) photoDel(cid);
    st = blank(); save(); init();
  });

  WF.ensureFonts(set).then(() => { if (st.guests.length) showGuests(); });
  // ---------- design picker (each design has its own unlock code; details carry over the first time) ----------
  (function () {
    const sel = $('setSel'); if (!sel) return;
    const ids = Object.keys(WF.sets);
    if (ids.length < 2) { sel.closest('label').hidden = true; return; }
    for (const id of ids) { const o = document.createElement('option'); o.value = id; o.textContent = WF.sets[id].name; sel.appendChild(o); }
    sel.value = set.id;
    sel.addEventListener('change', () => {
      const id = sel.value; if (!WF.sets[id] || id === set.id) return;
      try { if (!localStorage.getItem('wf:' + id)) localStorage.setItem('wf:' + id, JSON.stringify(st)); } catch (e) { /* ignore */ }
      const q = new URLSearchParams(location.search); q.set('set', id); location.search = q.toString();
    });
  })();
  function init() {
    // page colours follow the design (set.ui: CSS variable name -> colour); sage uses the defaults in style.css
    for (const [k, v] of Object.entries(set.ui || {})) document.documentElement.style.setProperty('--' + k, v);
    $('setName').textContent = set.name; document.title = set.name + ' wedding cards: fill in your details';
    // photos come back from storage a moment later; until then the cards show without them
    const had = Object.keys(st.photos || {}).length;
    if (had) restorePhotos().then(() => { save(); renderCardFields(); refresh(); });
    showUnlock(); buildShared(); showGuests(); buildCards(); buildSizes(); renderCardFields(); $('bleed').checked = st.bleed; refresh();
  }
  init();
})();
