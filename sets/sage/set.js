/* Sage greenery set: design data only (art, fonts, sizes, text styles, gaps).
   A new set copies this file, swaps the art and fonts, and tunes sizes and gaps. */
(function (G) {
  'use strict';
  const WF = G.WF; const IN = 72, MM = 72 / 25.4;
  const S = 'serif500', S6 = 'serif600', SI = 'serif500i', N = 'sans400', NI = 'sans400i';
  const couple = (d) => [d.name1, d.name2].filter(Boolean).join(' & ');
  const date = (d, r) => WF.fmtDate(d.date, 'long', r);

  // map a rectangle drawn on the 5x7 reference onto a page where the corner frame art is scaled to cover it
  const coverMargin = (ref, x0, y0, x1, y1) => (size) => {
    const k = Math.max(size.w / ref.w, size.h / ref.h);
    const X0 = size.w / 2 + (x0 - ref.w / 2) * k, X1 = size.w / 2 + (x1 - ref.w / 2) * k;
    const Y0 = size.h / 2 + (y0 - ref.h / 2) * k, Y1 = size.h / 2 + (y1 - ref.h / 2) * k;
    return { l: X0, r: size.w - X1, t: Y0, b: size.h - Y1 };
  };
  const even = (m) => (size, s) => ({ l: m * s, r: m * s, t: m * s, b: m * s });

  const US = 'us', INTL = 'intl';
  const sz = (id, label, region, w, h, extra) => Object.assign({ id, label, region, w, h }, extra || {});
  const P5x7 = [sz('5x7', '5 x 7 in', US, 5 * IN, 7 * IN), sz('a5', 'A5 (148 x 210 mm)', INTL, 148 * MM, 210 * MM)];

  const set = {
    id: 'sage', name: 'Sage Greenery', ink: '#4a5a45', paper: '#ffffff',
    fonts: { serif500: 'CormorantGaramond-500', serif600: 'CormorantGaramond-600', serif500i: 'CormorantGaramond-500i',
      sans400: 'Montserrat-400', sans400i: 'Montserrat-400i', sans500: 'Montserrat-500' },
    watermarkFont: 'sans500',
    // SHA-256 of the unlock code printed in the buyer's instructions PDF
    unlockHash: '4a7e68a64788d74d6dabd81ded98f77e2f0b478a63b93bfda6385e4e78f57fea',
    sample: {
      name1: 'Amelia', name2: 'James', full1: 'Amelia Hart', full2: 'James Whitmore',
      date: '2027-06-12', time: '16:00', venue: 'The Glenwood Estate', address: '123 Garden Road', city: 'Edmonton, Alberta',
      website: 'www.ameliaandjames.com', rsvpBy: '2027-05-01',
    },
    shared: [
      { key: 'name1', label: 'First name (partner 1)' }, { key: 'name2', label: 'First name (partner 2)' },
      { key: 'full1', label: 'Full name (partner 1)' }, { key: 'full2', label: 'Full name (partner 2)' },
      { key: 'date', label: 'Wedding date', type: 'date' }, { key: 'time', label: 'Ceremony time', type: 'time' },
      { key: 'venue', label: 'Venue' }, { key: 'address', label: 'Street address' }, { key: 'city', label: 'City and region' },
      { key: 'website', label: 'Wedding website (optional)' }, { key: 'rsvpBy', label: 'Reply by', type: 'date' },
    ],
    cards: [],
  };

  // ---------- Invitation ----------
  set.cards.push({
    id: 'invitation', name: 'Invitation', group: 'Invitation suite', assets: ['cornerFrame'], sizes: P5x7,
    fields: [
      { key: 'host', label: 'Opening line', def: 'Together with their families' },
      { key: 'n1', label: 'First name line', auto: (d) => d.full1 || d.name1 }, { key: 'join', label: 'Joining word', def: 'and' },
      { key: 'n2', label: 'Second name line', auto: (d) => d.full2 || d.name2 },
      { key: 'invite', label: 'Invitation line', def: 'invite you to celebrate their marriage', type: 'textarea' },
      { key: 'when', label: 'Date line', auto: (d, r) => WF.fmtDate(d.date, 'weekday', r) },
      { key: 'time', label: 'Time line', auto: (d, r) => WF.fmtTime(d.time, 'words', r) },
      { key: 'venue', label: 'Venue line', auto: (d) => d.venue }, { key: 'city', label: 'Place line', auto: (d) => d.city },
      { key: 'closing', label: 'Closing line', def: 'Dinner and dancing to follow' },
    ],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      return WF.layoutSingle(env, d, size, opts, {
        ref: { w: 360, h: 504 }, layers: [{ id: 'cornerFrame', mode: 'cover' }],
        margin: coverMargin({ w: 360, h: 504 }, 82, 112, 278, 378),
        items: () => [
          { k: 'text', text: v('host'), font: N, size: 7, track: 0.22, upper: true, maxW: 196, lh: 1.7 },
          { k: 'text', text: v('n1'), font: S, size: 28, maxW: 196, fit: 'shrinkThenWrap', minScale: 0.7, lh: 1.05, gap: 16 },
          { k: 'text', text: v('join'), font: SI, size: 15, gap: 8 },
          { k: 'text', text: v('n2'), font: S, size: 28, maxW: 196, fit: 'shrinkThenWrap', minScale: 0.7, lh: 1.05, gap: 8 },
          { k: 'text', text: v('invite'), font: N, size: 8, maxW: 186, lh: 1.7, gap: 15 },
          { k: 'text', text: v('when'), font: S6, size: 14, maxW: 196, fit: 'shrinkThenWrap', gap: 15 },
          { k: 'text', text: v('time'), font: N, size: 8, maxW: 196, lh: 1.7, gap: 6 },
          { k: 'text', text: v('venue'), font: S6, size: 14, maxW: 196, fit: 'shrinkThenWrap', gap: 15 },
          { k: 'text', text: v('city'), font: N, size: 7, track: 0.2, upper: true, maxW: 196, lh: 1.7, gap: 6 },
          { k: 'text', text: v('closing'), font: SI, size: 12, maxW: 196, gap: 15 },
        ],
      });
    },
  });

  // ---------- Details card ----------
  const sec = (i, h, b, sample) => [{ key: 's' + i + 'h', label: 'Section ' + i + ' heading', def: h }, { key: 's' + i + 'b', label: 'Section ' + i + ' text', type: 'textarea', def: typeof b === 'string' ? b : undefined, auto: typeof b === 'function' ? b : undefined, sample: !!sample }];
  set.cards.push({
    id: 'details', name: 'Details card', group: 'Invitation suite', assets: ['garlandSmall', 'sprigSmall'],
    sizes: [sz('a2', '4.25 x 5.5 in (A2)', US, 4.25 * IN, 5.5 * IN), sz('a6', 'A6 (105 x 148 mm)', INTL, 105 * MM, 148 * MM)],
    fields: [{ key: 'title', label: 'Title', def: 'The Details' },
      ...sec(1, 'Ceremony & Reception', (d, r) => [[WF.fmtDate(d.date, 'weekday', r), WF.fmtTime(d.time, 'short', r)].filter(Boolean).join(' at '), d.venue, [d.address, d.city].filter(Boolean).join(', ')].filter(Boolean).join('\n')),
      ...sec(2, 'Accommodations', (d, r) => 'A room block is held at The Riverside Hotel.\nPlease book by ' + (WF.fmtDate(d.rsvpBy, 'long', r) || 'May 1') + '.', true),
      ...sec(3, 'Dress Code', 'Garden formal'),
      ...sec(4, 'Wedding Website', (d) => d.website || '')],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      const items = [{ k: 'art', id: 'garlandSmall', w: 236 }, { k: 'text', text: v('title'), font: S, size: 25, maxW: 250, fit: 'shrink', gap: 16 }];
      let first = true;
      for (let i = 1; i <= 4; i++) {
        const h = v('s' + i + 'h'), b = v('s' + i + 'b');
        if (!b.trim()) continue; // a heading with nothing under it is left off
        items.push({ k: 'text', text: h, font: S6, size: 12, maxW: 240, fit: 'shrinkThenWrap', gap: first ? 17 : 15 });
        items.push({ k: 'text', text: b, font: N, size: 7.25, lh: 1.6, maxW: 236, gap: h.trim() ? 5 : (first ? 17 : 15) });
        first = false;
      }
      items.push({ k: 'art', id: 'sprigSmall', w: 92, gap: 17 });
      return WF.layoutSingle(env, d, size, opts, { ref: { w: 306, h: 396 }, margin: even(22), items: () => items });
    },
  });

  // ---------- RSVP ----------
  set.cards.push({
    id: 'rsvp', name: 'RSVP card', group: 'Invitation suite', assets: ['sprigSmall'],
    sizes: [sz('3.5x5', '3.5 x 5 in', US, 3.5 * IN, 5 * IN), sz('a6', 'A6 (105 x 148 mm)', INTL, 105 * MM, 148 * MM)],
    fields: [{ key: 'title', label: 'Title', def: 'RSVP' },
      { key: 'by', label: 'Reply line', auto: (d, r) => d.rsvpBy ? 'Kindly reply by ' + WF.fmtDate(d.rsvpBy, 'long', r) : 'Kindly reply' },
      { key: 'nameLabel', label: 'Name label', def: 'Name(s)' }, { key: 'yes', label: 'Accept option', def: 'Joyfully accepts' },
      { key: 'no', label: 'Decline option', def: 'Regretfully declines' }, { key: 'count', label: 'Guest count label', def: 'Number attending' },
      { key: 'qr', label: 'QR code link (leave empty for no QR code)', auto: (d) => d.website ? (/^https?:/.test(d.website) ? d.website : 'https://' + d.website) : '' },
      { key: 'note', label: 'Note under the QR code', type: 'textarea', auto: (d) => d.website ? 'Scan to reply online or visit\n' + d.website : '' }],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      const items = [
        { k: 'art', id: 'sprigSmall', w: 112 },
        { k: 'text', text: v('title'), font: S, size: 26, maxW: 210, fit: 'shrink', gap: 14 },
        { k: 'text', text: v('by'), font: N, size: 7.5, maxW: 210, gap: 8 },
        v('nameLabel').trim() ? { k: 'fill', label: v('nameLabel'), font: N, size: 7.5, lineW: 128, gap: 22 } : null,
        { k: 'checks', options: [v('yes'), v('no')], font: N, size: 7.5, box: 7, gapX: 7, rowGap: 7, gap: 18 },
        v('count').trim() ? { k: 'fill', label: v('count'), font: N, size: 7.5, lineW: 40, gap: 18 } : null,
        v('qr').trim() ? { k: 'qr', data: v('qr').trim(), size: 50, color: env.ink, gap: 20 } : null,
        { k: 'text', text: v('note'), font: N, size: 6.5, lh: 1.6, maxW: 210, gap: v('qr').trim() ? 9 : 20 },
      ].filter(Boolean);
      return WF.layoutSingle(env, d, size, opts, { ref: { w: 252, h: 360 }, margin: even(20), items: () => items });
    },
  });

  // ---------- Save the date ----------
  set.cards.push({
    id: 'savedate', name: 'Save the date', group: 'Before the wedding', assets: ['cornerFrame', 'cornerSpraySmall', 'garlandSmall'], photo: true,
    sizes: [...P5x7, sz('phone', 'Phone image (1080 x 1920 px)', 'any', 360, 640, { png: 3, allowBleed: false })],
    fields: [{ key: 'label', label: 'Top line', def: 'Save the date' }, { key: 'names', label: 'Names', auto: couple },
      { key: 'date', label: 'Date', auto: date }, { key: 'place', label: 'Place', auto: (d) => d.city },
      { key: 'note', label: 'Note', def: 'Formal invitation to follow' }],
    build(env, d, size, opts) {
      const card = this; const r = size.region === 'any' ? (d.region || US) : size.region;
      const v = (k) => WF.fieldValue(card, d, k, r);
      const phone = size.id === 'phone';
      const ph = WF.hasPhoto(d, card.id);
      if (ph) {
        // photo layout: the buyer's photo across the top, a sprig and the same lines underneath
        const pH = phone ? 380 : 300;
        return WF.layoutSingle(env, d, size, opts, {
          ref: { w: 360, h: phone ? 640 : 504 }, photo: { ph, h: pH, edge: { id: 'garlandSmall', w: 250 } },
          margin: (z, s) => ({ l: 30 * s, r: 30 * s, t: (pH + 40) * s, b: (phone ? 36 : 22) * s }),
          items: () => [
            { k: 'text', text: v('label'), font: N, size: 9, track: 0.35, upper: true, maxW: 290 },
            { k: 'text', text: v('names'), font: S, size: 34, maxW: 290, fit: 'shrinkThenWrap', minScale: 0.7, lh: 1.05, gap: 11 },
            { k: 'rule', w: 36, lw: 0.75, gap: 12 },
            { k: 'text', text: v('date'), font: S6, size: 21, maxW: 290, fit: 'shrink', gap: 12 },
            { k: 'text', text: v('place'), font: N, size: 8, track: 0.25, upper: true, maxW: 290, gap: 7 },
            { k: 'text', text: v('note'), font: NI, size: 9, maxW: 290, gap: 12 },
          ],
        });
      }
      return WF.layoutSingle(env, d, size, opts, {
        ref: { w: 360, h: phone ? 640 : 504 },
        layers: phone ? [{ id: 'cornerSpraySmall', anchor: 'tl', wFrac: 0.62 }, { id: 'cornerSpraySmall', anchor: 'br', wFrac: 0.62, rot180: true }] : [{ id: 'cornerFrame', mode: 'cover' }],
        margin: phone ? (s2) => ({ l: 40, r: 40, t: 215, b: 215 }) : coverMargin({ w: 360, h: 504 }, 66, 146, 294, 370),
        items: () => [
          { k: 'text', text: v('label'), font: N, size: 10, track: 0.35, upper: true, maxW: 228 },
          { k: 'text', text: v('names'), font: S, size: 37, maxW: 228, fit: 'shrinkThenWrap', minScale: 0.7, lh: 1.05, gap: 13 },
          { k: 'rule', w: 39, lw: 0.75, gap: 14 },
          { k: 'text', text: v('date'), font: S6, size: 24, maxW: 228, fit: 'shrink', gap: 14 },
          { k: 'text', text: v('place'), font: N, size: 8.5, track: 0.25, upper: true, maxW: 228, gap: 8 },
          { k: 'text', text: v('note'), font: NI, size: 9.5, maxW: 228, gap: 15 },
        ],
      });
    },
  });

  const POSTERS = [sz('24x36', '24 x 36 in', US, 24 * IN, 36 * IN), sz('18x24', '18 x 24 in', US, 18 * IN, 24 * IN),
    sz('16x20', '16 x 20 in', US, 16 * IN, 20 * IN), sz('11x14', '11 x 14 in', US, 11 * IN, 14 * IN),
    sz('a1', 'A1 (594 x 841 mm)', INTL, 594 * MM, 841 * MM), sz('a2p', 'A2 poster (420 x 594 mm)', INTL, 420 * MM, 594 * MM),
    sz('a3', 'A3 (297 x 420 mm)', INTL, 297 * MM, 420 * MM)];

  // ---------- Welcome sign ----------
  set.cards.push({
    id: 'welcome', name: 'Welcome sign', group: 'Wedding day', assets: ['cornerSpray'],
    sizes: POSTERS,
    fields: [{ key: 'welcome', label: 'Big word', def: 'Welcome' }, { key: 'line', label: 'Small line', def: 'to the wedding of' },
      { key: 'names', label: 'Names', auto: couple }, { key: 'date', label: 'Date', auto: date }],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      return WF.layoutSingle(env, d, size, opts, {
        ref: { w: 1728, h: 2592 },
        // on squarer signs (16 x 20, 11 x 14, A3) the corners shrink a little so they reach no further down the page than on 2:3
        layers: (z) => { const f = 0.5645 * Math.sqrt(Math.min(1, (2 / 3) / (z.w / z.h))); return [{ id: 'cornerSpray', anchor: 'tl', wFrac: f }, { id: 'cornerSpray', anchor: 'br', wFrac: f, rot180: true }]; },
        margin: (size2, s) => ({ l: 150 * s, r: 150 * s, t: 690 * s, b: 690 * s }),
        items: () => [
          { k: 'text', text: v('welcome'), font: S, size: 247, maxW: 1400, fit: 'shrink' },
          { k: 'text', text: v('line'), font: N, size: 52, track: 0.3, upper: true, maxW: 1400, gap: 62 },
          { k: 'text', text: v('names'), font: S, size: 172, maxW: 1400, fit: 'shrinkThenWrap', minScale: 0.6, lh: 1.05, gap: 70 },
          { k: 'rule', w: 210, lw: 3.75, gap: 75 },
          { k: 'text', text: v('date'), font: S6, size: 90, maxW: 1400, fit: 'shrink', gap: 75 },
        ],
      });
    },
  });

  // ---------- Menu ----------
  const course = (i, label, a, ad, b, bd) => [
    { key: 'c' + i + 'label', label: 'Course ' + i + ' name', def: label },
    { key: 'c' + i + 'a', label: 'Course ' + i + ' dish', def: a, sample: !!a }, { key: 'c' + i + 'ad', label: 'Course ' + i + ' dish description', def: ad, sample: !!ad },
    { key: 'c' + i + 'b', label: 'Course ' + i + ' second choice (optional)', def: b, sample: !!b }, { key: 'c' + i + 'bd', label: 'Course ' + i + ' second choice description', def: bd, sample: !!bd }];
  set.cards.push({
    id: 'menu', name: 'Menu', group: 'Wedding day', assets: ['garlandSmall', 'sprigSmall'],
    sizes: [sz('4x9', '4 x 9 in', US, 4 * IN, 9 * IN), sz('dl', 'DL (99 x 210 mm)', INTL, 99 * MM, 210 * MM)],
    fields: [{ key: 'title', label: 'Title', def: 'Dinner' },
      { key: 'sub', label: 'Line under the title', auto: (d, r) => [couple(d), WF.fmtDate(d.date, 'dots', r)].filter(Boolean).join('  ·  ') },
      ...course(1, 'To Start', 'Roasted Beet Salad', 'goat cheese, candied pecans, citrus dressing', '', ''),
      ...course(2, 'Main Course', 'Herb-Crusted Chicken', 'roasted garlic potatoes, seasonal vegetables', 'Wild Mushroom Risotto', 'parmesan, fresh thyme'),
      ...course(3, 'Dessert', 'Wedding Cake', 'vanilla bean sponge with lemon curd', '', ''),
      ...course(4, '', '', '', '', ''),
      { key: 'or', label: 'Word between choices', def: 'or' }],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      const items = [{ k: 'art', id: 'garlandSmall', w: 232 },
        { k: 'text', text: v('title'), font: S, size: 36, maxW: 230, fit: 'shrink', gap: 24 },
        { k: 'text', text: v('sub'), font: N, size: 6.5, track: 0.22, upper: true, maxW: 230, gap: 9 }];
      for (let i = 1; i <= 4; i++) {
        const L = v('c' + i + 'label'), a = v('c' + i + 'a'); if (!L.trim() && !a.trim()) continue;
        items.push({ k: 'text', text: L, font: SI, size: 13, maxW: 230, gap: 46 });
        items.push({ k: 'text', text: a, font: S6, size: 15, maxW: 230, fit: 'shrinkThenWrap', gap: L.trim() ? 8 : 46 });
        items.push({ k: 'text', text: v('c' + i + 'ad'), font: N, size: 7, lh: 1.6, maxW: 210, gap: 5 });
        const b = v('c' + i + 'b');
        if (b.trim()) {
          items.push({ k: 'text', text: v('or'), font: SI, size: 10.5, gap: 9 });
          items.push({ k: 'text', text: b, font: S6, size: 15, maxW: 230, fit: 'shrinkThenWrap', gap: 9 });
          items.push({ k: 'text', text: v('c' + i + 'bd'), font: N, size: 7, lh: 1.6, maxW: 210, gap: 5 });
        }
      }
      items.push({ k: 'art', id: 'sprigSmall', w: 100, gap: 46 });
      return WF.layoutSingle(env, d, size, opts, { ref: { w: 288, h: 648 }, margin: even(24), items: () => items });
    },
  });

  // ---------- Place and escort cards ----------
  set.cards.push({
    id: 'place', name: 'Place & escort cards', group: 'Wedding day', assets: ['sprigSmall'], needsGuests: true,
    sizes: [sz('3.5x2', '3.5 x 2 in, 10 on US Letter', US, 3.5 * IN, 2 * IN, { card: { w: 3.5 * IN, h: 2 * IN }, sheet: { w: 8.5 * IN, h: 11 * IN, cols: 2, rows: 5 } }),
      sz('tent', '3.5 x 2 in folded tent, 4 on US Letter', US, 3.5 * IN, 4 * IN, { fold: true, card: { w: 3.5 * IN, h: 2 * IN }, sheet: { w: 8.5 * IN, h: 11 * IN, cols: 2, rows: 2 } }),
      sz('90x50', '90 x 50 mm, 10 on A4', INTL, 90 * MM, 50 * MM, { card: { w: 90 * MM, h: 50 * MM }, sheet: { w: 210 * MM, h: 297 * MM, cols: 2, rows: 5 } }),
      sz('tent90', '90 x 50 mm folded tent, 4 on A4', INTL, 90 * MM, 100 * MM, { fold: true, card: { w: 90 * MM, h: 50 * MM }, sheet: { w: 210 * MM, h: 297 * MM, cols: 2, rows: 2 } })],
    fields: [],
    options: [{ key: 'showTable', label: 'Show the table on each card (escort cards)', def: true },
      { key: 'showMeal', label: 'Show the meal choice', def: false },
      { key: 'perPage', label: 'One card per page (for a print shop)', def: false }],
    build(env, d, size, opts) {
      const card = this; const showT = WF.optValue(card, d, 'showTable'), showM = WF.optValue(card, d, 'showMeal');
      const o = Object.assign({}, opts, { perPage: opts.perPage || WF.optValue(card, d, 'perPage') });
      return WF.layoutSheets(env, d, size, o, {
        ref: { w: 252, h: 144 }, margin: even(10),
        list: (dd) => dd.guests || [],
        items: (g) => [
          { k: 'art', id: 'sprigSmall', w: 144 },
          { k: 'text', text: g.name, font: S, size: 24, maxW: 210, fit: 'shrinkThenWrap', minScale: 0.62, lh: 1.0, gap: 11.5 },
          showT && g.table ? { k: 'text', text: WF.tableLabel(g.table), font: N, size: 7, track: 0.23, upper: true, maxW: 220, fit: 'shrink', gap: 9.4 } : null,
          showM && g.meal ? { k: 'text', text: g.meal, font: NI, size: 6.75, maxW: 220, fit: 'shrink', gap: showT && g.table ? 5 : 9.4 } : null,
        ].filter(Boolean),
      });
    },
  });

  // ---------- Table numbers ----------
  set.cards.push({
    id: 'tables', name: 'Table numbers', group: 'Wedding day', assets: ['wreath'],
    sizes: [sz('4x6', '4 x 6 in', US, 4 * IN, 6 * IN), sz('5x7', '5 x 7 in', US, 5 * IN, 7 * IN),
      sz('a6', 'A6 (105 x 148 mm)', INTL, 105 * MM, 148 * MM), sz('a5', 'A5 (148 x 210 mm)', INTL, 148 * MM, 210 * MM)],
    fields: [{ key: 'count', label: 'Number of tables (used when there is no guest list)', def: '12' }],
    build(env, d, size, opts) {
      const card = this;
      let labels = WF.tablesFromGuests(d.guests || []).map((t) => t.label);
      if (!labels.length) { const n = Math.min(150, Math.max(1, parseInt(WF.fieldValue(card, d, 'count'), 10) || 1)); labels = Array.from({ length: n }, (_, i) => WF.tableLabel(i + 1)); }
      return labels.flatMap((lab, i) => opts.onlyPage != null && i !== opts.onlyPage ? [{ W: size.w + 2 * (opts.bleed || 0), H: size.h + 2 * (opts.bleed || 0), ops: [], name: lab }] : WF.layoutSingle(env, d, size, opts, {
        ref: { w: 288, h: 432 }, margin: even(16), name: lab,
        items: () => [{ k: 'frame', id: 'wreath', w: 255.6, margin: 10,
          inner: [{ k: 'text', text: /^Table /.test(lab) ? lab.replace(/^Table /, 'Table\n') : lab, font: S, size: 40, lh: 1.1, maxW: 140, fit: 'wrap', inkV: true }] }],
      }));
    },
  });

  // ---------- Seating chart ----------
  set.cards.push({
    id: 'seating', name: 'Seating chart', group: 'Wedding day', assets: ['garland', 'sprig'], needsGuests: true,
    sizes: POSTERS,
    fields: [{ key: 'title', label: 'Title', def: 'Please find your seat' },
      { key: 'sub', label: 'Line under the title', auto: (d, r) => [couple(d), date(d, r)].filter(Boolean).join('  ·  ') }],
    options: [{ key: 'sortNames', label: 'Sort names A to Z within each table', def: false }],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      const sortN = WF.optValue(card, d, 'sortNames');
      return WF.layoutSeating(env, d, size, opts, {
        ref: { w: 1728, h: 2592 }, margin: even(112),
        header: () => [{ k: 'art', id: 'garland', w: 1275 },
          { k: 'text', text: v('title'), font: S, size: 120, maxW: 1450, fit: 'shrink', gap: 42 },
          { k: 'text', text: v('sub'), font: N, size: 39, track: 0.25, upper: true, maxW: 1450, fit: 'shrink', gap: 24 }],
        footer: () => [{ k: 'art', id: 'sprig', w: 450 }],
        gapHead: 100, gapFoot: 100,
        tables: (dd) => WF.tablesFromGuests(dd.guests || []).map((t) => ({ label: t.label, names: sortN ? [...t.names].sort((a, b) => a.localeCompare(b)) : t.names })),
        grid: { headFont: S6, headSize: 51, nameFont: N, nameSize: 31.5, nameLh: 1.55, headGap: 22, rowGap: 72, colPad: 18, maxK: 1.5 },
      });
    },
  });

  // ---------- Thank-you card ----------
  set.cards.push({
    id: 'thanks', name: 'Thank-you card', group: 'After the wedding', assets: ['wreath', 'garlandSmall'], sizes: P5x7, photo: true,
    fields: [{ key: 'title', label: 'Big words (in the wreath, or under the photo)', def: 'Thank\nyou', type: 'textarea' },
      { key: 'msg', label: 'Message', type: 'textarea', def: 'Thank you for celebrating with us.\nYour love and support mean the world to us.' },
      { key: 'signoff', label: 'Sign-off', def: 'With love,' }, { key: 'names', label: 'Names', auto: couple }],
    build(env, d, size, opts) {
      const card = this; const v = (k) => WF.fieldValue(card, d, k, size.region);
      const ph = WF.hasPhoto(d, card.id);
      if (ph) {
        // photo layout: the photo across the top, the big words on one line underneath
        return WF.layoutSingle(env, d, size, opts, {
          ref: { w: 360, h: 504 }, photo: { ph, h: 280, edge: { id: 'garlandSmall', w: 250 } },
          margin: (z, s) => ({ l: 30 * s, r: 30 * s, t: 320 * s, b: 24 * s }),
          items: () => [
            { k: 'text', text: v('title').replace(/\s*\n\s*/g, ' '), font: S, size: 36, maxW: 290, fit: 'shrinkThenWrap', minScale: 0.7, lh: 1.05 },
            { k: 'text', text: v('msg'), font: N, size: 8.5, lh: 1.7, maxW: 290, gap: 16 },
            { k: 'text', text: v('signoff'), font: NI, size: 8.5, maxW: 290, gap: 12 },
            { k: 'text', text: v('names'), font: S, size: 20, maxW: 290, fit: 'shrinkThenWrap', gap: 7 },
          ],
        });
      }
      return WF.layoutSingle(env, d, size, opts, {
        ref: { w: 360, h: 504 }, margin: even(30),
        items: () => [
          { k: 'frame', id: 'wreath', w: 247.5, margin: 8, inner: [{ k: 'text', text: v('title'), font: S, size: 37.5, lh: 1.0, maxW: 130, inkV: true }] },
          { k: 'text', text: v('msg'), font: N, size: 9, lh: 1.7, maxW: 290, gap: 25 },
          { k: 'text', text: v('signoff'), font: NI, size: 9, maxW: 290, gap: 16 },
          { k: 'text', text: v('names'), font: S, size: 22.5, maxW: 290, fit: 'shrinkThenWrap', gap: 8 },
        ],
      });
    },
  });

  WF.registerSet(set);
})(typeof globalThis !== 'undefined' ? globalThis : this);
