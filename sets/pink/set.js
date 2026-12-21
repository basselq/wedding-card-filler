/* Dusty Pink set: the Sage Greenery layouts with the same art recoloured to dusty pink.
   Cards, sizes and gaps come from the sage set (load sets/sage/set.js first), so layout fixes there apply here too.
   Only the art (sets/pink/assets), the text colours and the unlock code differ. */
(function (G) {
  'use strict';
  const WF = G.WF; const base = WF.sets.sage;
  if (!base) throw new Error('Load sets/sage/set.js before sets/pink/set.js');
  const set = Object.assign({}, base, {
    id: 'pink', name: 'Dusty Pink',
    ink: '#74404d', // small sans text, rules, tick boxes, QR code: deep rose, about 8:1 contrast on white
    inkSerif: '#8a4a5a', // headings and names (serif), the colour Bassel approved in the Table One test
    paper: '#ffffff',
    // the app page itself (buttons, step numbers, focus rings) in rose instead of sage; white on the accent is about 6.5:1
    ui: { ink: '#4f3a40', muted: '#7d6a6f', line: '#e8dde0', accent: '#8a4a5a', accent2: '#f6ecee', focus: '#e3c9cf', placeholder: '#a8979b' },
    // SHA-256 of the unlock code printed in the buyer's instructions PDF (code in filling-app/unlock-code-pink.txt)
    unlockHash: '74a0b35cbe2303744e4540c2a57f72eae3dea58df97b3618db7b229c3bd9581a',
  });
  WF.registerSet(set);
})(typeof globalThis !== 'undefined' ? globalThis : this);
