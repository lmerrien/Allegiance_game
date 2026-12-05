// Pièces de jeu (spec doc 24; fantassin: doc 24b): pion d'armée (1 d) et pion de château (1,5 d), vue oblique à 70°, lumière du sud-ouest, ombres vers le nord-est.
// Les pions sont dessinés en vrai (1 d = 200 px dans le dessin de référence), puis pré-rendus en sprites à quelques échelles (buckets) et
// mis à l'échelle du zoom de la carte: window.Pieces.get(kind, hue, pxPerD) -> {cv, ox, oy, f} (ou null le temps que le sprite se prépare).
// Repère du sprite: origine = centre du pion AU SOL (là où la pièce touche la carte); y vers le bas.
(function () {
  'use strict';
  var K = 0.342;                                    // cos 70°
  var UNIT = { R: 100, T: 50 }, CASTLE = { R: 150, T: 35, N: 10 };
  var BUCKETS = [6, 12, 24, 48, 96, 192];           // px par d des sprites
  var SIMPLE_MAX = 12;                              // en dessous: pas de grain, pas de reflets (silhouette + couleur)

  function hsl(h, s, l) { var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return '#' + [f(0), f(8), f(4)].map(function (v) { return Math.round(v * 255).toString(16).padStart(2, '0'); }).join(''); }
  function palette(h) {
    return { bev: [hsl(h, .55, .88), hsl(h, .5, .62), hsl(h, .5, .34), hsl(h, .55, .12)], wall: [hsl(h, .5, .44), hsl(h, .5, .36), hsl(h, .55, .13)],
      base: hsl(h, .5, .16), top: hsl(h, .45, .5), floor: hsl(h, .45, .44), floorSh: hsl(h, .6, .14), helm: hsl(h, .3, .2), lip: hsl(h, .5, .87) };
  }
  var HELM = 'M-11.0 -41.3 -19.0 -36.8 -26.0 -30.2 -30.3 -23.3 -33.2 -14.2 -33.2 -11.8 -32.7 -11.5 -31.2 -14.2 -29.3 -14.5 -24.3 -20.2 -20.0 -23.2 -28.8 -13.8 -32.2 -6.8 -32.8 -2.8 -31.2 6.3 -28.3 13.0 -25.3 17.5 -20.5 22.8 -18.5 23.3 -19.7 24.2 -19.8 25.7 -17.7 28.3 -15.0 27.8 -6.0 23.0 -9.5 25.8 -16.0 29.0 -18.8 33.2 -19.8 35.8 -19.3 36.2 -15.7 34.7 -10.3 33.8 -2.3 34.5 3.5 36.5 11.0 41.5 15.2 43.5 19.5 44.7 25.5 44.8 25.5 43.7 17.3 31.2 15.3 25.7 16.7 24.0 26.7 16.5 26.3 15.8 24.3 15.2 27.5 14.7 28.0 14.0 27.8 12.0 26.8 11.0 17.7 11.0 15.0 10.2 28.0 9.8 30.0 9.2 31.8 2.5 32.8 -5.0 33.0 -18.3 27.8 -16.2 26.8 -17.5 22.8 -18.8 12.0 -10.0 -1.3 -6.0 -7.7 -4.8 -9.5 0.0 -8.3 1.7 -11.5 0.8 -11.3 -0.2 -9.0 -2.8 -9.0 -4.3 -10.2 -7.2 -11.7 -8.8 -8.2 -6.0 -5.5 -6.2 -1.7 -13.0 8.7 -15.7 16.0 -19.2 20.2 -18.0 21.8 -19.5 20.5 -22.5 17.7 -26.3 13.5 -30.0 10.5 -31.7 12.7 -33.7 15.3 -38.5 2.8 -39.3 7.7 -40.0 10.2 -44.0 10.0 -44.8 5.7 -45.0 -1.2 -44.2Z';

  function defsCommon(p, simple) {
    return '<filter id="bs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>'
      + '<filter id="bc" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>'
      + '<filter id="b3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6"/></filter>'
      + (simple ? '' : '<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0035 0.035" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 0.30  0 0 0 0 0.22  0 0 0 0 0.14  2.6 0 0 0 -1.05"/></filter>')
      + '<linearGradient id="bev" x1="0.1" y1="0.95" x2="0.9" y2="0.05"><stop offset="0" stop-color="' + p.bev[0] + '"/><stop offset=".3" stop-color="' + p.bev[1] + '"/><stop offset=".65" stop-color="' + p.bev[2] + '"/><stop offset="1" stop-color="' + p.bev[3] + '"/></linearGradient>'
      + '<linearGradient id="wl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + p.wall[0] + '"/><stop offset=".45" stop-color="' + p.wall[1] + '"/><stop offset="1" stop-color="' + p.wall[2] + '"/></linearGradient>'
      + '<linearGradient id="gold" x1="0.1" y1="0.95" x2="0.9" y2="0.05"><stop offset="0" stop-color="#FFF0B8"/><stop offset=".35" stop-color="#D9AB48"/><stop offset=".7" stop-color="#9A6E22"/><stop offset="1" stop-color="#5E4012"/></linearGradient>'
      + '<radialGradient id="spec" cx="32%" cy="74%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity="0.30"/><stop offset=".35" stop-color="#fff" stop-opacity="0.05"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
  }
  function svgWrap(vb, b, body) {
    var w = Math.max(1, Math.round(vb[2] * b / 200)), h = Math.max(1, Math.round(vb[3] * b / 200));
    return { w: w, h: h, ox: -vb[0] * w / vb[2], oy: -vb[1] * h / vb[3], svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + vb.join(' ') + '">' + body + '</svg>' };
  }
  // capsule = enveloppe de l'empreinte balayée vers le NE de l'épaisseur t (dx = t·0.707, dy = −t·0.667)
  function capsule(R, t) {
    var dx = t * 0.707, dy = -t * 0.667, d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d, f = function (v) { return v.toFixed(2); };
    return '<circle cx="0" cy="0" r="' + R + '"/><circle cx="' + f(dx) + '" cy="' + f(dy) + '" r="' + R + '"/><path d="M' + f(nx * R) + ' ' + f(ny * R) + 'L' + f(dx + nx * R) + ' ' + f(dy + ny * R) + 'L' + f(dx - nx * R) + ' ' + f(dy - ny * R) + 'L' + f(-nx * R) + ' ' + f(-ny * R) + 'Z"/>';
  }

  // ---- le fantassin (doc 24b): hoplite de bois tourné (casque, bouclier rond, lance) debout sur le pion standard ----
  var SX = 0.707, SY = -0.667, FS = 1.38, KV = 0.75;        // ombre vers le NE; échelle de la figure; échelle verticale de la figure seule
  function hull(c1, r1, c2, r2) {
    var dx = c2[0] - c1[0], dy = c2[1] - c1[1], L = Math.hypot(dx, dy), f = function (v) { return v.toFixed(2); };
    if (L <= Math.abs(r1 - r2) + 1e-6) { var c = r1 >= r2 ? c1 : c2, r = Math.max(r1, r2);
      return 'M' + f(c[0] - r) + ' ' + f(c[1]) + 'A' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(c[0] + r) + ' ' + f(c[1]) + 'A' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(c[0] - r) + ' ' + f(c[1]) + 'Z'; }
    var th = Math.atan2(dy, dx), ph = Math.acos((r1 - r2) / L), a1 = th + ph, a2 = th - ph;
    var pt = function (c, r, a) { return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; };
    var P1 = pt(c1, r1, a1), Q1 = pt(c2, r2, a1), P2 = pt(c1, r1, a2), Q2 = pt(c2, r2, a2), L2 = ph > Math.PI / 2 ? 1 : 0, L1 = 1 - L2;
    return 'M' + f(P1[0]) + ' ' + f(P1[1]) + 'L' + f(Q1[0]) + ' ' + f(Q1[1]) + 'A' + f(r2) + ' ' + f(r2) + ' 0 ' + L2 + ' 0 ' + f(Q2[0]) + ' ' + f(Q2[1])
      + 'L' + f(P2[0]) + ' ' + f(P2[1]) + 'A' + f(r1) + ' ' + f(r1) + ' 0 ' + L1 + ' 0 ' + f(P1[0]) + ' ' + f(P1[1]) + 'Z';
  }
  function woodDefs(h) {
    return '<linearGradient id="wbody" x1="0.1" y1="0.9" x2="0.9" y2="0.1"><stop offset="0" stop-color="#EBC48C"/><stop offset=".5" stop-color="#C8935A"/><stop offset="1" stop-color="#8E5E30"/></linearGradient>'
      + '<radialGradient id="wtop" cx="0.35" cy="0.68" r="0.8"><stop offset="0" stop-color="#F3D2A0"/><stop offset=".6" stop-color="#D4A064"/><stop offset="1" stop-color="#A06A38"/></radialGradient>'
      + '<radialGradient id="whead" cx="0.33" cy="0.7" r="0.85"><stop offset="0" stop-color="#F0CD98"/><stop offset=".55" stop-color="#C08A52"/><stop offset="1" stop-color="#7C4F26"/></radialGradient>'
      + '<radialGradient id="whelm" cx="0.33" cy="0.7" r="0.9"><stop offset="0" stop-color="#D2A672"/><stop offset=".55" stop-color="#9A6A36"/><stop offset="1" stop-color="#5E3A1A"/></radialGradient>'
      + '<linearGradient id="whelmd" x1="0.1" y1="0.9" x2="0.9" y2="0.1"><stop offset="0" stop-color="#B98550"/><stop offset="1" stop-color="#6A4220"/></linearGradient>'
      + '<radialGradient id="shf" cx="0.33" cy="0.7" r="0.9"><stop offset="0" stop-color="' + hsl(h, .72, .76) + '"/><stop offset=".6" stop-color="' + hsl(h, .55, .6) + '"/><stop offset="1" stop-color="' + hsl(h, .5, .42) + '"/></radialGradient>';
  }
  function figure(h, simple) {      // coordonnées (x,y,z) relatives au centre du dessus du pion; z vers le haut
    var f1 = function (v) { return v.toFixed(1); }, F = FS;
    var S = function (x, y, z) { return [F * x, F * y - KV * F * z]; }, SH = function (x, y, z) { return [F * x + SX * F * z, F * y + SY * F * z]; };
    var EDG = simple ? '' : ' stroke="#5E3A1A" stroke-opacity=".5" stroke-width=".9"';
    var sh = '', o = '';
    sh += '<path d="' + hull(SH(0, 0, 0), 34 * F, SH(0, 0, 62), 24 * F) + '"/><path d="' + hull(SH(0, 0, 62), 24 * F, SH(0, 0, 86), 17 * F) + '"/><path d="' + hull(SH(0, 0, 76), 15 * F, SH(0, 0, 86), 17 * F) + '"/>';
    var a = SH(40, 26, 0), bb = SH(40, 26, 118);
    sh += '<path d="M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(bb[0]) + ' ' + f1(bb[1]) + '" stroke="#14100A" stroke-width="' + f1(5 * F) + '" stroke-linecap="round" fill="none"/>';
    var e = SH(-30, 17, 32), rr = 32 * F;
    sh += '<circle r="1" transform="matrix(' + [rr, 0, SX * rr, SY * rr, e[0], e[1]].map(function (v) { return v.toFixed(2); }).join(' ') + ')"/>';
    o += '<g clip-path="url(#tc)"><g opacity="0.36" filter="url(#b3)" fill="#14100A">' + sh + '</g><circle cx="3" cy="-3" r="' + f1(34 * F) + '" fill="#14100A" opacity="0.5" filter="url(#bc)"/></g>';
    var x0 = S(40, 26, 0), x1 = S(40, 26, 118), w = F;
    o += '<ellipse cx="' + f1(x0[0] + 2) + '" cy="' + f1(x0[1] + 1) + '" rx="7" ry="3.5" fill="#14100A" opacity=".55" filter="url(#bc)"/>';
    var ln = function (dx, dy, wd, c) { return '<path d="M' + f1(x0[0] + dx) + ' ' + f1(x0[1] + dy) + 'L' + f1(x1[0] + dx) + ' ' + f1(x1[1]) + '" stroke="' + c + '" stroke-width="' + f1(wd * w) + '" stroke-linecap="round" fill="none"/>'; };
    o += ln(0, 0, 6, '#6A4220') + ln(-.5, 0, 3.6, '#B98550') + ln(-1.6, -1, 1.3, '#EBC48C');
    var hx = x1[0], hy = x1[1], hd = function (sg, c) {
      return '<path d="M' + f1(hx) + ' ' + f1(hy - 22.2) + 'L' + f1(hx + sg * 16.5) + ' ' + f1(hy - .6) + 'L' + f1(hx + sg * 5.1) + ' ' + f1(hy - 4.2) + 'L' + f1(hx + sg * 5.1) + ' ' + f1(hy + 1.5) + 'L' + f1(hx) + ' ' + f1(hy + 1.5) + 'Z" fill="' + c + '" stroke="#5E3A1A" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="round"/>'; };
    o += hd(-1, '#EBC48C') + hd(1, '#B98550');
    var c0 = S(0, 0, 0), c62 = S(0, 0, 62);
    o += '<path d="' + hull(c0, 34 * F, c62, 24 * F) + '" fill="url(#wbody)"' + EDG + '/>';
    o += '<circle cx="' + f1(c62[0]) + '" cy="' + f1(c62[1]) + '" r="' + f1(24 * F) + '" fill="url(#wtop)"' + EDG + '/>';
    var g1 = S(25, 0, 52), g2 = S(38, 26, 52), hh = S(40, 26, 52);
    o += '<path d="' + hull(g1, 7.5 * F, g2, 6 * F) + '" fill="url(#wbody)"' + EDG + '/>';
    o += '<circle cx="' + f1(hh[0]) + '" cy="' + f1(hh[1]) + '" r="' + f1(6.5 * F) + '" fill="url(#whead)"' + EDG + '/>';
    var hc = S(0, 0, 76), bm = S(0, 0, 74), d = S(0, 0, 86);
    o += '<circle cx="' + f1(hc[0]) + '" cy="' + f1(hc[1]) + '" r="' + f1(15 * F) + '" fill="url(#whead)"' + EDG + '/>';
    o += '<circle cx="' + f1(bm[0]) + '" cy="' + f1(bm[1]) + '" r="' + f1(21 * F) + '" fill="url(#whelmd)" stroke="#4A2C14" stroke-opacity=".6" stroke-width=".9"/>';
    o += '<circle cx="' + f1(d[0]) + '" cy="' + f1(d[1]) + '" r="' + f1(17 * F) + '" fill="url(#whelm)" stroke="#4A2C14" stroke-opacity=".55" stroke-width=".9"/>';
    o += '<path d="M' + f1(d[0]) + ' ' + f1(d[1] - 16 * F) + 'V' + f1(d[1] + 16 * F) + '" stroke="#5E3A1A" stroke-width="' + f1(2.2 * F) + '" opacity=".55" stroke-linecap="round"/>';
    if (!simple) o += '<path d="M' + f1(d[0] - 1.8 * F) + ' ' + f1(d[1] - 13 * F) + 'V' + f1(d[1] + 10 * F) + '" stroke="#EBC48C" stroke-width="1.2" opacity=".6" stroke-linecap="round"/>';
    var sc = S(-30, 17, 32), rx = 32 * F, ry = 32 * F * KV, el = function (cx, cy, x, y, extra) { return '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + f1(x) + '" ry="' + f1(y) + '" ' + extra + '/>'; };
    o += el(sc[0] + 3, sc[1] - 4.5, rx, ry, 'fill="#6A4220"');
    o += el(sc[0], sc[1], rx, ry, 'fill="url(#wbody)" stroke="#5E3A1A" stroke-opacity=".6" stroke-width=".9"');
    o += el(sc[0], sc[1], rx * .8, ry * .8, 'fill="url(#shf)"');
    o += el(sc[0], sc[1], rx * .8, ry * .8, 'fill="none" stroke="' + hsl(h, .5, .3) + '" stroke-width="1.3" opacity=".7"');
    o += el(sc[0] - .5, sc[1] - .5, rx * .26, ry * .26, 'fill="url(#whead)" stroke="#5E3A1A" stroke-opacity=".6" stroke-width=".9"');
    return o;
  }

  function unitSVG(p, b, simple, h) {
    var R = UNIT.R, wh = UNIT.T * K, ty = -wh;
    var s = '<defs>' + defsCommon(p, simple) + woodDefs(h) + '<clipPath id="tc"><circle r="94"/></clipPath></defs>';
    s += '<g opacity="0.34" filter="url(#bs)" fill="#14100A">' + capsule(R, UNIT.T) + '</g>';
    s += '<circle cx="4.5" cy="-4.5" r="' + R + '" fill="#14100A" opacity="0.6" filter="url(#bc)"/>';
    s += '<circle cx="0" cy="0" r="' + R + '" fill="' + p.base + '"/>';
    s += '<path d="M-' + R + ' ' + ty.toFixed(2) + ' V0 A' + R + ' ' + R + ' 0 0 0 ' + R + ' 0 V' + ty.toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 -' + R + ' ' + ty.toFixed(2) + 'Z" fill="url(#wl)"/>';
    s += '<g transform="translate(0 ' + ty.toFixed(2) + ')">';
    s += '<circle r="' + R + '" fill="url(#bev)"/><circle r="94" fill="' + p.top + '"/>';
    if (!simple) s += '<g clip-path="url(#tc)"><rect x="-110" y="-110" width="220" height="220" filter="url(#grain)" opacity="0.4" transform="rotate(-14)"/></g>';
    if (!simple) s += '<circle r="94" fill="url(#spec)"/>';
    s += figure(h, simple);
    s += '</g>';
    return svgWrap([-128, -178, 292, 296], b, s);
  }

  function castleSVG(p, b, simple) {
    var R = CASTLE.R, wh = CASTLE.T * K, hTop = -wh, floorY = -CASTLE.T * 0.25 * K;     // sommet (−12) et plancher des créneaux (−3)
    var notches = ''; for (var i = 0; i < CASTLE.N; i++) notches += '<use href="#n" transform="rotate(' + (i * 360 / CASTLE.N) + ')"/>';
    var s = '<defs>' + defsCommon(p, simple)
      + '<rect id="n" x="-17" y="-165" width="34" height="65" rx="1.5"/><g id="nt">' + notches + '</g>'
      + '<mask id="cm" maskUnits="userSpaceOnUse" x="-260" y="-320" width="520" height="520"><rect x="-260" y="-320" width="520" height="520" fill="#fff"/><use href="#nt" transform="translate(0 ' + hTop.toFixed(2) + ')" fill="#000"/></mask>'
      + '<mask id="fm" maskUnits="userSpaceOnUse" x="-260" y="-320" width="520" height="520"><rect x="-260" y="-320" width="520" height="520" fill="#000"/><use href="#nt" transform="translate(0 ' + floorY.toFixed(2) + ')" fill="#fff"/></mask>'
      + '<clipPath id="fcl"><circle cx="0" cy="' + floorY.toFixed(2) + '" r="' + R + '"/></clipPath><clipPath id="tcb"><circle cx="0" cy="' + hTop.toFixed(2) + '" r="' + R + '"/></clipPath><clipPath id="tct"><circle cx="0" cy="' + hTop.toFixed(2) + '" r="141"/></clipPath></defs>';
    var circ = function (cy) { return '<circle cx="0" cy="' + cy + '" r="' + R + '"'; };
    var top = hTop.toFixed(2);
    // ombre portée: empreinte balayée vers le NE (3 disques au sol + copies percées de créneaux), puis ombre de contact
    s += '<g opacity="0.34" filter="url(#bs)" fill="#14100A">' + circ(0) + '/>' + circ(-2.92) + ' transform="translate(3.1 0)"/>' + circ(-5.84) + ' transform="translate(6.2 0)"/>';
    [[6.18, 6.13], [9.27, 3.21], [12.36, 0.29], [15.45, -2.63], [18.54, -5.55], [21.63, -8.47], [24.75, -11.38]].forEach(function (t) { s += '<g transform="translate(' + t[0] + ' ' + t[1] + ')">' + circ(top) + ' mask="url(#cm)"/></g>'; });
    s += '</g><circle cx="4.5" cy="-4.5" r="' + R + '" fill="#14100A" opacity="0.6" filter="url(#bc)"/>';
    // paroi: dalle pleine en bas (3 px), puis copies du disque percé de créneaux empilées jusqu'au sommet
    s += '<g fill="url(#wl)">' + circ(0) + '/>' + circ(-1.5) + '/>' + circ(-3) + '/>';
    [12, 10, 8, 6, 4, 2].forEach(function (d) { s += '<g transform="translate(0 ' + d + ')">' + circ(top) + ' mask="url(#cm)"/></g>'; });
    s += '</g>';
    // plancher des créneaux (75 % de la hauteur): dalle à 25 %
    s += '<g clip-path="url(#fcl)"><g mask="url(#fm)"><rect x="-160" y="-162" width="320" height="320" fill="' + p.floor + '"/>'
      + '<g filter="url(#b3)" opacity="0.7"><g transform="translate(18.6 -8.5)">' + circ(top) + ' fill="' + p.floorSh + '" mask="url(#cm)"/></g></g>';
    if (!simple) s += '<rect x="-150" y="-153" width="300" height="300" filter="url(#grain)" opacity="0.35" transform="rotate(-14 0 ' + floorY.toFixed(2) + ')"/>';
    s += '</g></g>';
    // dessus: biseau + face plane percés de créneaux
    s += '<g mask="url(#cm)">' + circ(top) + ' fill="url(#bev)"/><circle cx="0" cy="' + top + '" r="141" fill="' + p.top + '"/>';
    if (!simple) s += '<g clip-path="url(#tct)"><rect x="-150" y="-162" width="300" height="300" filter="url(#grain)" opacity="0.4" transform="rotate(-14 0 ' + top + ')"/></g>';
    if (!simple) s += circ(top) + ' fill="url(#spec)"/><ellipse cx="-80" cy="73" rx="70" ry="30" fill="#fff" opacity="0.14" filter="url(#bs)" transform="rotate(30 -80 73)"/>';
    s += '</g>';
    return svgWrap([-178, -196, 383, 361], b, s);
  }

  var cache = new Map(), MAXC = 600;
  function bucketFor(sd) { for (var i = 0; i < BUCKETS.length; i++) if (BUCKETS[i] * 1.15 >= sd) return BUCKETS[i]; return BUCKETS[BUCKETS.length - 1]; }
  var Pieces = {
    UNIT_D: 1, CASTLE_D: 1.5, UNIT_LIFT: UNIT.T * K / 200, CASTLE_LIFT: CASTLE.T * K / 200,   // hauteur du dessus au-dessus du sol, en d
    onReady: null,
    get: function (kind, hue, sd) {
      var b = bucketFor(sd), key = kind + '|' + Math.round(hue * 10) + '|' + b, e = cache.get(key);
      if (e && e.cv) { e.t = Date.now(); return { cv: e.cv, ox: e.ox, oy: e.oy, f: sd / b }; }
      if (e) return null;                                   // déjà en préparation
      e = { cv: null, t: Date.now() }; cache.set(key, e);
      if (cache.size > MAXC) { var ks = Array.from(cache.keys()); for (var i = 0; i < ks.length / 2; i++) cache.delete(ks[i]); }
      var simple = b <= SIMPLE_MAX, sp = kind === 'castle' ? castleSVG(palette(hue), b, simple) : unitSVG(palette(hue), b, simple, hue);
      var img = new Image();
      img.onload = function () { var cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h; cv.getContext('2d').drawImage(img, 0, 0, sp.w, sp.h); e.cv = cv; e.ox = sp.ox; e.oy = sp.oy; if (Pieces.onReady) Pieces.onReady(); };
      img.onerror = function () { cache.delete(key); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sp.svg);
      return null;
    },
    svg: function (kind, hue, b) { var simple = b <= SIMPLE_MAX; return (kind === 'castle' ? castleSVG(palette(hue), b, simple) : unitSVG(palette(hue), b, simple, hue)).svg; }   // pour les tests
  };
  window.Pieces = Pieces;
})();
