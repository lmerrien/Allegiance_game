// Accessoires de table (spec doc 25, §3): vue oblique à 70° (K = cos 70°), lumière du sud-ouest, ombres vers le nord-est.
// Chaque accessoire est dessiné autour de son origine locale (0,0); window.TableProps = { defs, items:[{id,x,y,svg}] }
// où (x,y) est la position dans la planche de référence 1000 px de large (rangée d'objets à y≈1052–1064), objets à l'échelle .88.
(function () {
  'use strict';
  const f1 = v => v.toFixed(1);
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const TK = 0.342, TC = { lea: '#7B4A2B', leaD: '#55301A', leaL: '#A8744A', pap: '#E9D9A6', papL: '#F4E8C2', papD: '#CDB67C', met: '#9A9EA3', metD: '#5E6166', metL: '#D0D4D8', br: '#C89B3C', brD: '#7E5A1C', brL: '#EFD27E', red: '#A3322A', wood: '#8B5E34', woodD: '#5C3B1E', woodL: '#B38250' };
  const rrD = (cx, cy, w, h, rot = 0, r = 0) => {
    const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), pts = []; const hw = w / 2 - r, hh = h / 2 - r;
    [[hw, hh, 0], [-hw, hh, 90], [-hw, -hh, 180], [hw, -hh, 270]].forEach(([qx, qy, a0]) => { const n = r > 0 ? 5 : 1; for (let i = 0; i < (r > 0 ? n : 1); i++) { const t = (a0 + (r > 0 ? i * 90 / (n - 1) : 0)) * Math.PI / 180; pts.push(r > 0 ? [qx + r * Math.cos(t), qy + r * Math.sin(t)] : [qx + (w / 2 - hw) * Math.sign(qx || 1) * 0, qy]); } });
    if (!r) { pts.length = 0; pts.push([-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]); }
    return 'M' + pts.map(([x, y]) => f1(cx + x * c - y * s) + ' ' + f1(cy + x * s + y * c)).join('L') + 'Z';
  };
  const circD = (cx, cy, r) => `M${f1(cx - r)} ${f1(cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const blobD = (cx, cy, r, seed) => { const q = rng(seed), p1 = q() * 6, p2 = q() * 6, pts = []; for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2, rr = r * (1 + 0.07 * Math.sin(7 * t + p1) + 0.05 * Math.sin(3 * t + p2)); pts.push(f1(cx + rr * Math.cos(t)) + ' ' + f1(cy + rr * Math.sin(t))); } return 'M' + pts.join('L') + 'Z'; };
  function prism(d, h, top, wall, z0 = 0, st = '#2A1A0C', sw = 0.7) {
    const base = z0 * TK, wh = h * TK, n = Math.max(1, Math.ceil(wh / 1.2)); let s = '';
    for (let k = 0; k <= n; k++) s += `<path d="${d}" fill-rule="evenodd" transform="translate(0 ${f1(-base - wh * k / n)})" fill="${wall}"${k == 0 ? ` stroke="${st}" stroke-width="${sw}" stroke-linejoin="round"` : ''}/>`;
    s += `<path d="${d}" fill-rule="evenodd" transform="translate(0 ${f1(-base - wh)})" fill="${top}" stroke="${st}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    s += `<path d="${d}" fill-rule="evenodd" transform="translate(0 ${f1(-base - wh)})" fill="url(#tlit)"/>`; return s;
  }
  const tshadow = (items) => {
    let a = '', c = ''; for (const [d, h] of items) { const dx = h * 0.8, dy = -h * 0.74, n = Math.max(4, Math.ceil(h * 1.1 / 2)); for (let k = 0; k <= n; k++) a += `<path d="${d}" fill-rule="evenodd" transform="translate(${f1(dx * k / n)} ${f1(dy * k / n)})"/>`; c += `<path d="${d}" fill-rule="evenodd" transform="translate(2 -2)"/>`; }
    return `<g fill="#0C0805" opacity=".5" filter="url(#tsb)">${a}</g><g fill="#0C0805" opacity=".7" filter="url(#tsc)">${c}</g>`;
  };
  const wv = (x, y, n, c = '#3B2A18', op = .5, w = .8) => `<path d="M${x} ${y}q3 -1.2 6 0${'t6 0'.repeat(n)}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${op}"/>`;
  const SHDp = 'M 4 4 H 36 V 22 C 36 33 28 39 20 43 C 12 39 4 33 4 22 Z';

  function pBook() {
    const D = rrD(0, 0, 84, 108, 0, 4), Di = rrD(0, 0, 76, 100, 0, 2); let s = tshadow([[D, 30]]);
    s += prism(D, 4, TC.leaD, TC.leaD, 0) + prism(Di, 14, TC.pap, TC.papD, 4, '#7A6234', .6);
    for (let z = 6; z < 18; z += 3) s += `<path d="M-37 ${f1(50 - z * TK)}H37" stroke="#A28A52" stroke-width=".5"/>`;
    s += prism(D, 4, TC.lea, TC.leaD, 18);
    s += `<g transform="translate(0 ${f1(-22 * TK)})"><rect x="-42" y="-54" width="13" height="108" fill="${TC.leaD}" opacity=".7"/><rect x="-24" y="-48" width="62" height="96" rx="1" fill="none" stroke="${TC.leaL}" stroke-width="1" stroke-dasharray="3 2.4"/>`
      + `<path d="M42 -54 h-14 l14 14z M42 54 h-14 l14 -14z" fill="${TC.met}" stroke="${TC.metD}" stroke-width=".7"/>`
      + `<g transform="translate(-11 -23) scale(1.02)"><path d="${SHDp}" fill="#DDB85C" stroke="#3A220F" stroke-width="1.4" transform="translate(-9 0)"/><path d="M 11 4 H 27 V 22 C 27 33 19 39 11 43 Z" fill="#B98F3A"/><path d="M -4 30 L 11 17 L 26 30 V 37 L 11 24 L -4 37 Z" fill="${TC.red}" stroke="#3A220F" stroke-width=".8"/></g></g>`;
    s += `<path d="M22 ${f1(54 - 4 * TK)}v14l-4 -4l-4 4v-14z" fill="${TC.red}" stroke="#5E1410" stroke-width=".6" transform="translate(0 ${f1(-2)})"/>`; return s;
  }
  function pChest() {
    const D = rrD(0, 0, 100, 62, 0, 3), Dl = rrD(0, 0, 106, 68, 0, 4); let s = tshadow([[Dl, 56]]);
    s += prism(D, 34, TC.wood, TC.woodD, 0);
    for (const z of [11, 22]) s += `<path d="M-50 ${f1(31 - z * TK)}H50" stroke="#3F2812" stroke-width=".7" opacity=".8"/>`;
    for (const x of [-34, 24]) s += `<rect x="${x}" y="${f1(31 - 34 * TK)}" width="10" height="${f1(34 * TK)}" fill="${TC.metD}" stroke="#2A1A0C" stroke-width=".6"/>`;
    s += `<rect x="-8" y="${f1(31 - 26 * TK)}" width="16" height="${f1(15 * TK + 2)}" rx="1.5" fill="${TC.br}" stroke="${TC.brD}" stroke-width=".7"/><circle cx="0" cy="${f1(31 - 20 * TK)}" r="1.4" fill="#2A1A0C"/>`;
    s += prism(Dl, 14, TC.woodL, '#9A6B3C', 34);
    for (const x of [-37, 25]) s += `<rect x="${x}" y="${f1(34 - 48 * TK)}" width="12" height="${f1(14 * TK)}" fill="${TC.met}" stroke="#2A1A0C" stroke-width=".6"/>`;
    s += `<g transform="translate(0 ${f1(-48 * TK)})">` + [-22, -8, 8, 22].map(y => `<path d="M-52 ${y}H52" stroke="${TC.wood}" stroke-width=".8" opacity=".8"/>`).join('')
      + [-37, 25].map(x => `<rect x="${x}" y="-34" width="12" height="68" fill="${TC.met}" stroke="#2A1A0C" stroke-width=".6"/>` + [-28, 0, 28].map(y => `<circle cx="${x + 6}" cy="${y}" r="1.3" fill="${TC.metL}"/>`).join('')).join('') + `</g>`;
    for (const [cx, cy, n] of [[40, -14, 4], [31, 6, 2], [42, 12, 1]]) for (let i = 0; i < n; i++) s += prism(circD(cx, cy, 7), 2.4, i == n - 1 ? TC.brL : TC.br, TC.brD, 48 + i * 2.4, TC.brD, .5);
    return s;
  }
  function pPile() {
    const r = rng(4); let s = tshadow([[rrD(0, 0, 70, 92, 0, 0), 18]]); let dx = 0, dy = 0, rot = 0;
    for (let i = 0; i < 8; i++) { dx = (r() - .5) * 5; dy = (r() - .5) * 5; rot = (r() - .5) * 10; s += prism(rrD(dx, dy, 66, 88, rot, 0), 1.8, i == 7 ? TC.papL : (i % 2 ? TC.pap : '#E2D09A'), TC.papD, i * 1.8, '#7A6234', .5); }
    s += `<g transform="translate(${f1(dx)} ${f1(dy - 14.4 * TK)}) rotate(${f1(rot)})">` + [0, 1, 2, 3, 4, 5, 6, 7].map(i => wv(-26, -34 + i * 8.4, i < 6 ? 7 : 3)).join('') + `<circle cx="18" cy="30" r="8" fill="#8A261F" stroke="#5E1410" stroke-width=".8"/><circle cx="18" cy="30" r="5" fill="${TC.red}" stroke="#5E1410" stroke-width=".7"/><ellipse cx="15.5" cy="27" rx="2.6" ry="1.4" fill="#D8736A"/></g>`; return s;
  }
  function pScroll() {
    let s = tshadow([[rrD(0, 0, 92, 26, -16, 6), 22]]);
    s += `<g transform="translate(-52 -42)"><g transform="rotate(-16 52 40)"><rect x="9" y="26" width="84" height="26" rx="5" fill="url(#tscg)" stroke="#6B5530" stroke-width="1"/>`
      + `<ellipse cx="93" cy="39" rx="5" ry="13" fill="${TC.pap}" stroke="#6B5530" stroke-width="1"/><ellipse cx="93" cy="39" rx="2.6" ry="8" fill="none" stroke="#6B5530" stroke-width=".8"/><ellipse cx="93.2" cy="39" rx=".9" ry="3.4" fill="#6B5530"/><path d="M 9 26 Q 3 39 9 52" fill="none" stroke="#6B5530" stroke-width="1"/>`
      + `<rect x="44" y="25" width="11" height="28" rx="2" fill="#8A261F" stroke="#5E1410" stroke-width=".9"/><path d="M 46 27 V 51" stroke="#C9564C" stroke-width="1.6" fill="none"/>`
      + `<path d="M 46 52 L 41 68 L 47 65 L 50 71 L 52 53 Z" fill="#8A261F" stroke="#5E1410" stroke-width=".9"/><circle cx="50" cy="52" r="8.5" fill="${TC.red}" stroke="#5E1410" stroke-width="1"/><circle cx="50" cy="52" r="5" fill="none" stroke="#5E1410" stroke-width=".9"/><ellipse cx="47" cy="48.5" rx="3" ry="1.6" fill="#D8736A"/></g></g>`; return s;
  }
  function pChron() {
    const Db = rrD(0, 0, 128, 84, 0, 3), Dl = rrD(-31, 0, 58, 76, 0, 1.5), Dr = rrD(31, 0, 58, 76, 0, 1.5); let s = tshadow([[Db, 16]]);
    s += prism(Db, 4, TC.leaD, TC.leaD, 0) + prism(Dl, 8, TC.pap, TC.papD, 4, '#7A6234', .6) + prism(Dr, 8, TC.papL, TC.papD, 4, '#7A6234', .6);
    for (let z = 6; z < 12; z += 2.5) s += `<path d="M-60 ${f1(38 - z * TK)}H-2M2 ${f1(38 - z * TK)}H60" stroke="#A28A52" stroke-width=".5"/>`;
    s += `<g transform="translate(0 ${f1(-12 * TK)})"><rect x="-9" y="-38" width="9" height="76" fill="#5A4320" opacity=".30"/><rect x="0" y="-38" width="7" height="76" fill="#5A4320" opacity=".2"/>`
      + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => wv(-56, -30 + i * 7.6, 7) + wv(8, -30 + i * 7.6, 7)).join('') + `</g>`;
    s += `<path d="M-3 ${f1(38 - 12 * TK)}l3 24l3 -24z" fill="${TC.red}" stroke="#5E1410" stroke-width=".6"/>`; return s;
  }
  function pMagn() {
    const c = [-20, -8], R = 27, a = 40 * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), at = d => [c[0] + d * ca, c[1] + d * sa];
    const hc = at(R + 22), fc = at(R + 3), Dh = rrD(hc[0], hc[1], 46, 11, 40, 4), Df = rrD(fc[0], fc[1], 12, 14, 40, 2), Dr = circD(c[0], c[1], R) + circD(c[0], c[1], R - 6.5);
    let s = tshadow([[Dh, 10], [Dr, 14]]);
    s += prism(Dh, 8, TC.wood, TC.woodD, 0) + prism(Df, 9, TC.br, TC.brD, 0, TC.brD, .7) + prism(Dr, 9, TC.br, TC.brD, 0, TC.brD, .8);
    s += `<g transform="translate(0 ${f1(-9 * TK)})"><circle cx="${c[0]}" cy="${c[1]}" r="${R - 6.5}" fill="rgba(205,228,232,.30)"/><circle cx="${c[0]}" cy="${c[1]}" r="${R - 0.8}" fill="none" stroke="${TC.brD}" stroke-width=".7"/><path d="M${c[0] - 14} ${c[1] - 8}A17 17 0 0 1 ${c[0] - 4} ${c[1] - 17}" fill="none" stroke="#fff" stroke-width="2.4" opacity=".8" stroke-linecap="round"/><path d="M${c[0] - 22} ${c[1] - 14}A26 26 0 0 1 ${c[0] - 6} ${c[1] - 25}" fill="none" stroke="${TC.brL}" stroke-width="2" opacity=".9" stroke-linecap="round"/></g>`; return s;
  }
  function pSeal() {
    const W = blobD(-14, 8, 26, 5); let s = tshadow([[W, 5], [circD(40, -12, 15), 52]]);
    s += prism(W, 5, '#B8332A', '#7E1F1A', 0, '#5E1410', .8);
    s += `<g transform="translate(-14 ${f1(8 - 5 * TK)})"><circle r="17" fill="none" stroke="#7E1F1A" stroke-width="1.1" opacity=".85"/><circle r="14.5" fill="none" stroke="#D8736A" stroke-width=".6" opacity=".6"/><g transform="translate(-8 -9.5) scale(.46)"><path d="${SHDp}" fill="#8A261F" stroke="#5E1410" stroke-width="2"/><path d="M 5 30 L 20 17 L 35 30 V 37 L 20 24 L 5 37 Z" fill="#D8736A" opacity=".8"/></g></g>`;
    s += prism(circD(40, -12, 15), 8, TC.br, TC.brD, 0, TC.brD, .8) + prism(circD(40, -12, 10.5), 38, TC.woodL, TC.woodD, 8, '#3F2812', .8) + prism(circD(40, -12, 13), 4, TC.brL, TC.brD, 46, TC.brD, .5); return s;
  }
  // [id, dessin, x, y] dans la planche de référence (1000 px de large); l'ordre = ordre gauche -> droite
  const TPROPS = [['book', pBook, 95, 1052], ['chest', pChest, 240, 1062], ['pile', pPile, 386, 1052], ['chron', pChron, 546, 1064], ['scroll', pScroll, 704, 1054], ['magn', pMagn, 832, 1060], ['seal', pSeal, 925, 1056]];
  const defs = `<filter id="tsb" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><filter id="tsc" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
<radialGradient id="tlit" cx="30%" cy="76%" r="90%"><stop offset="0" stop-color="#fff" stop-opacity="0.26"/><stop offset=".4" stop-color="#fff" stop-opacity="0.04"/><stop offset="1" stop-color="#000" stop-opacity="0.16"/></radialGradient>
<linearGradient id="tscg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CDB67C"/><stop offset=".3" stop-color="#F4E8C2"/><stop offset=".65" stop-color="#E9D9A6"/><stop offset="1" stop-color="#9C8650"/></linearGradient>`;
  window.TableProps = { defs, REF_W: 1000, SCALE: 0.88, items: TPROPS.map(([id, fn, x, y]) => ({ id, x, y, svg: fn() })) };
})();
