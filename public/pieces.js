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
      + '<filter id="bu" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>'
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
  function woodDefs(h, fh) {
    var fc = fh == null ? h : fh, fw = palette(fc).wall;
    return '<linearGradient id="wbody" x1="0.1" y1="0.9" x2="0.9" y2="0.1"><stop offset="0" stop-color="#EBC48C"/><stop offset=".5" stop-color="#C8935A"/><stop offset="1" stop-color="#8E5E30"/></linearGradient>'
      + '<radialGradient id="wtop" cx="0.35" cy="0.68" r="0.8"><stop offset="0" stop-color="#F3D2A0"/><stop offset=".6" stop-color="#D4A064"/><stop offset="1" stop-color="#A06A38"/></radialGradient>'
      + '<radialGradient id="whead" cx="0.33" cy="0.7" r="0.85"><stop offset="0" stop-color="#F0CD98"/><stop offset=".55" stop-color="#C08A52"/><stop offset="1" stop-color="#7C4F26"/></radialGradient>'
      + '<radialGradient id="whelm" cx="0.33" cy="0.7" r="0.9"><stop offset="0" stop-color="#D2A672"/><stop offset=".55" stop-color="#9A6A36"/><stop offset="1" stop-color="#5E3A1A"/></radialGradient>'
      + '<linearGradient id="whelmd" x1="0.1" y1="0.9" x2="0.9" y2="0.1"><stop offset="0" stop-color="#B98550"/><stop offset="1" stop-color="#6A4220"/></linearGradient>'
      + '<radialGradient id="shf" cx="0.33" cy="0.7" r="0.9"><stop offset="0" stop-color="' + hsl(fc, .72, .76) + '"/><stop offset=".6" stop-color="' + hsl(fc, .55, .6) + '"/><stop offset="1" stop-color="' + hsl(fc, .5, .42) + '"/></radialGradient>'
      + '<linearGradient id="shbh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + hsl(fc, .6, .68) + '"/><stop offset=".4" stop-color="' + hsl(fc, .48, .47) + '"/><stop offset="1" stop-color="' + hsl(fc, .56, .27) + '"/></linearGradient>'
      + '<linearGradient id="wlf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + fw[0] + '"/><stop offset=".45" stop-color="' + fw[1] + '"/><stop offset="1" stop-color="' + fw[2] + '"/></linearGradient>'
      + '<linearGradient id="swood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E9BF86"/><stop offset=".4" stop-color="#C08650"/><stop offset="1" stop-color="#6E4524"/></linearGradient>'
      + '<linearGradient id="svert" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>';
  }
  // écu héraldique (doc 24b, 7 déc.): contour dans le plan du bouclier (u à droite, v en haut), enroulé autour du corps (profondeur dep).
  // Flanc droit parallèle sur les deux tiers de la hauteur, bas en pointe à flancs arrondis; plus large (UW) et plus bas.
  var UW = 1.37, VS = 1.0, XC = -21, ZC = 42, YS = 28, DEP = 9, HW = 27 * UW;
  var KITE = (function () {
    var bez = function (p0, p1, p2, p3) { var o = []; for (var k = 1; k <= 14; k++) { var t = k / 14; o.push([0, 1].map(function (i) { return Math.pow(1 - t, 3) * p0[i] + 3 * Math.pow(1 - t, 2) * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t * t * t * p3[i]; })); } return o; };
    var pts = [[-27, 37]].concat(bez([-27, 37], [-9, 37], [9, 37], [27, 37]), [[27, 34], [27, -16]], bez([27, -16], [27, -30], [9, -36], [0, -43]), bez([0, -43], [-9, -36], [-27, -30], [-27, -16]), [[-27, 34]]);
    return pts.map(function (q) { return [q[0] * UW, q[1] * VS]; });
  })();
  var dep = function (u) { return DEP * Math.max(0, 1 - Math.pow(u / HW, 2)); };
  // ---- armoiries: une charge simple (16 formes) et une teinte (crème, or, encre), déduites du rang du royaume. La teinte du champ est celle de la bannière. ----
  // Chaque charge: liste de polygones fermés dans un carré de ±20 (u à droite, v en haut); plusieurs polygones = évidés (règle pair-impair).
  var ARC = function (cx, cy, r, n, a0, a1) { var o = []; for (var k = 0; k <= n; k++) { var a = a0 + (a1 - a0) * k / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  var RING = function (cx, cy, r) { return ARC(cx, cy, r, 24, 0, 2 * Math.PI); };
  var STAR = function (n, R, r) { var o = []; for (var k = 0; k < 2 * n; k++) { var a = Math.PI * k / n; o.push([(k % 2 ? r : R) * Math.sin(a), (k % 2 ? r : R) * Math.cos(a)]); } return o; };
  // croissant = cercle de rayon 19 moins un cercle décalé de rayon 16 (arc extérieur, puis arc intérieur parcouru en sens inverse)
  var CRESCENT = function () {
    var ro = 19, ri = 16, cx = 8, cy = 5, N = 48, out = [], inn = [];
    for (var k = 0; k < N; k++) { var a = 2 * Math.PI * k / N, q = [ro * Math.cos(a), ro * Math.sin(a)]; if (Math.hypot(q[0] - cx, q[1] - cy) >= ri) out.push(q); }
    for (var k2 = 0; k2 < N; k2++) { var a2 = 2 * Math.PI * k2 / N, q2 = [cx + ri * Math.cos(a2), cy + ri * Math.sin(a2)]; if (Math.hypot(q2[0], q2[1]) <= ro) inn.push(q2); }
    var d = function (u, v) { return Math.hypot(u[0] - v[0], u[1] - v[1]); };
    // le tableau de l'arc extérieur peut être coupé au passage de 0°: on le recale pour qu'il soit contigu
    for (var t = 0; t < out.length && d(out[out.length - 1], out[0]) < 4; t++) out.push(out.shift());
    var a1 = inn.concat(), a2r = inn.concat().reverse();
    var cost = function (l) { return d(out[out.length - 1], l[0]) + d(l[l.length - 1], out[0]); };
    return out.concat(cost(a1) <= cost(a2r) ? a1 : a2r);
  };
  var CHARGES = [
    { n: 'star', p: [STAR(5, 21, 9)] },
    { n: 'cross', p: [[[-6, 20], [6, 20], [6, 6], [20, 6], [20, -6], [6, -6], [6, -20], [-6, -20], [-6, -6], [-20, -6], [-20, 6], [-6, 6]]] },
    { n: 'saltire', p: [[[-17, 20], [-9, 20], [0, 8], [9, 20], [17, 20], [17, 14], [8, 0], [17, -14], [17, -20], [9, -20], [0, -8], [-9, -20], [-17, -20], [-17, -14], [-8, 0], [-17, 14]]] },
    { n: 'chevron', p: [[[-20, -4], [0, 16], [20, -4], [20, -16], [0, 4], [-20, -16]]] },
    { n: 'crescent', p: [CRESCENT()] },
    { n: 'roundel', p: [RING(0, 0, 15)] },
    { n: 'ring', p: [RING(0, 0, 19)], h: [RING(0, 0, 10)] },
    { n: 'lozenge', p: [[[0, 21], [14, 0], [0, -21], [-14, 0]]] },
    { n: 'bend', p: [[[-20, 12], [-12, 20], [20, -12], [12, -20]]] },
    { n: 'pale', p: [[[-7, 21], [7, 21], [7, -21], [-7, -21]]] },
    { n: 'tower', p: [[[-14, -18], [-14, 10], [-14, 18], [-9, 18], [-9, 12], [-3, 12], [-3, 18], [3, 18], [3, 12], [9, 12], [9, 18], [14, 18], [14, 10], [14, -18], [4, -18], [4, -8], [-4, -8], [-4, -18]]] },
    { n: 'pile', p: [[[-17, 20], [17, 20], [0, -20]]] },
    { n: 'trefoil', p: [RING(0, 11, 8.5), RING(-10, -8, 8.5), RING(10, -8, 8.5)] },
    { n: 'star8', p: [STAR(8, 21, 10)] },
    { n: 'crown', p: [[[-19, -14], [-19, 10], [-9, 0], [0, 16], [9, 0], [19, 10], [19, -14]]] },
    { n: 'sun', p: [RING(0, 0, 9)].concat([0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { var a = Math.PI * k / 4, c = Math.cos(a), s = Math.sin(a); return [[12.5 * c - 4.5 * s, 12.5 * s + 4.5 * c], [22 * c, 22 * s], [12.5 * c + 4.5 * s, 12.5 * s - 4.5 * c]]; })) }
  ];
  // ---- charges ajoutées (7 déc.): p = pleins, h = évidements (enroulement inversé); les pleins peuvent se chevaucher (règle non nulle) ----
  var RECT = function (a, b, c, d) { return [[a, b], [c, b], [c, d], [a, d]]; };
  var ROT = function (poly, deg, cx, cy) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return poly.map(function (q) { var x = q[0] - cx, y = q[1] - cy; return [cx + x * c - y * s, cy + x * s + y * c]; }); };
  var ELL = function (cx, cy, rx, ry, deg) { var o = []; for (var k = 0; k < 28; k++) { var a = 2 * Math.PI * k / 28; o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return deg ? ROT(o, deg, cx, cy) : o; };
  var LINE = function (x1, y1, x2, y2, w) { var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L * w / 2, ny = dx / L * w / 2; return [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]]; };
  var MIR = function (poly) { return poly.map(function (q) { return [-q[0], q[1]]; }); };
  var FEATHER = function (deg) { return ROT(ELL(0, 2, 4.8, 16.5), deg, 0, -16); };
  var BOAR = [[-20, -4], [-20, 0], [-14, 3], [-9, 7], [-5, 11], [-4, 18], [2, 12], [6, 14], [9, 10], [14, 10], [14, 4], [19, 2], [16, -4], [20, -9], [13, -11], [9, -18], [-2, -13], [-8, -10], [-14, -9]];
  CHARGES.push(
    { n: 'tree', p: [ELL(0, 8, 12.5, 12.5), ELL(-9.5, -1, 6.5, 5.5), ELL(9.5, -1, 6.5, 5.5), [[-3, -20], [3, -20], [2.2, -3], [4, 0], [-4, 0], [-2.2, -3]]], h: [LINE(0, -2, 0, 5, 1.1), LINE(0, 5, -5, 10, 1.1), LINE(0, 5, 5, 10, 1.1)] },
    { n: 'rose', p: [0, 1, 2, 3, 4].map(function (k) { var a = Math.PI * 2 * k / 5 + Math.PI / 2; return RING(11.5 * Math.cos(a), 11.5 * Math.sin(a), 8.2); }).concat([RING(0, 0, 9)]), h: [RING(0, 0, 3.6)] },
    { n: 'key', p: [RING(0, 12, 8.5), RECT(-2, -20, 2, 5), RECT(2, -13, 8.5, -9), RECT(2, -20, 7, -16)], h: [RING(0, 12, 3.8)] },
    { n: 'anchor', p: [RING(0, 16, 3.6), RECT(-2, -15, 2, 14), RECT(-8, 7, 8, 11), LINE(-14.5, -2, -13, -6, 4.4), (function () { var o = []; for (var k = 0; k <= 16; k++) { var a = Math.PI * (1.12 + 0.76 * k / 16); o.push([15.5 * Math.cos(a), -3 + 15.5 * Math.sin(a)]); } for (var k2 = 16; k2 >= 0; k2--) { var b = Math.PI * (1.12 + 0.76 * k2 / 16); o.push([11 * Math.cos(b), -3 + 11 * Math.sin(b)]); } return o; })(), [[-20, 1], [-9.5, 0], [-15, 8]], [[20, 1], [9.5, 0], [15, 8]]], h: [RING(0, 16, 1.6)] },
    { n: 'battleaxe', p: [RECT(-1.8, -20, 1.8, 20), [[1.8, 15], [11, 19.5], [17, 14], [18, 3], [12, -3], [1.8, 1]], MIR([[1.8, 15], [11, 19.5], [17, 14], [18, 3], [12, -3], [1.8, 1]])] },
    { n: 'sword', p: [[[-3.2, -8], [-3.2, 14], [0, 21], [3.2, 14], [3.2, -8]], RECT(-10, -12, 10, -8), RECT(-2, -18, 2, -12), RING(0, -19.5, 3.4)] },
    { n: 'wheel', p: [RING(0, 0, 19), RING(0, 0, 5)].concat([0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { return ROT(RECT(-1.5, 3, 1.5, 15), 45 * k, 0, 0); })), h: [RING(0, 0, 14.5)] },
    { n: 'chalice', p: [[[-12, 19], [12, 19], [11, 9], [6, 2.5], [-6, 2.5], [-11, 9]], RECT(-1.8, -9, 1.8, 3), RING(0, -3, 4), [[-10, -20], [10, -20], [7.5, -15], [2, -9], [-2, -9], [-7.5, -15]]] },
    { n: 'crosslet', p: [RECT(-2.6, -18, 2.6, 18), RECT(-18, -2.6, 18, 2.6), RECT(-7, 15, 7, 19), RECT(-7, -19, 7, -15), RECT(15, -7, 19, 7), RECT(-19, -7, -15, 7)] },
    { n: 'bird', p: [[[-20, 4], [-14, 6.5], [-12, 13], [-6, 15], [-1, 11], [5, 9], [12, 3], [20, -6], [20, -11], [10, -8], [3, -9], [-3, -13], [-9, -10], [-13, -3], [-14, 1]], RECT(-5.5, -19, -3.5, -11), RECT(-0.5, -19, 1.5, -11)], h: [RING(-9.5, 10, 1.4)] },
    { n: 'boar', p: [BOAR, [[-15, -6], [-9, -2], [-13, 4], [-15, 1]]], h: [RING(-9, 4.8, 1.7), LINE(-17.5, -3, -9, -5.5, 1.3)] },
    { n: 'gamb', p: [[[-4, -20], [9, -20], [10, -6], [8, 4], [-7, 4], [-7, -8]], ELL(1, 7, 10.5, 6.5), [[-9, 10], [-7, 20], [-3.5, 11]], [[-3, 11], [0.5, 21], [4, 11]], [[3.5, 11], [8, 20], [10, 10]]] },
    { n: 'harp', p: [LINE(-13, 17, 13, 17, 4), LINE(13, 17, 13, -18, 4), LINE(-13, 17, 11, -17, 5), LINE(-6, 17, -6, 7.5, 1.7), LINE(-1, 17, -1, 0.3, 1.7), LINE(4, 17, 4, -7.2, 1.7), LINE(9, 17, 9, -14.5, 1.7)] },
    { n: 'helm', p: [[[-13, -18], [-13, 6], [-9, 14], [-3.5, 19], [3.5, 19], [9, 14], [13, 6], [13, -18]]], h: [RECT(-10, 1.5, 10, 4.8), RECT(-1.2, -13, 1.2, -2), RECT(-8, -9, -5, -5), RECT(5, -9, 8, -5)] },
    { n: 'plume', p: [FEATHER(-27), FEATHER(0), FEATHER(27), RECT(-7, -20, 7, -15.5)] },
    { n: 'grapes', p: [[-10, 9], [0, 9], [10, 9], [-5, 0], [5, 0], [0, -9]].map(function (c) { return RING(c[0], c[1], 5.4); }).concat([RECT(-1.2, 14, 1.2, 20), [[1, 17], [12, 19.5], [8, 12]]]) },
    { n: 'dice', p: [RECT(-15, -15, 15, 15)], h: [[-7.5, 7.5], [7.5, 7.5], [-7.5, -7.5], [7.5, -7.5], [0, 0]].map(function (c) { return RING(c[0], c[1], 2.8); }) }
  );
  // polygones d'une charge, enroulement normalisé (pleins positifs, évidements négatifs): à remplir en règle non nulle
  var area = function (pl) { var a = 0; for (var k = 0; k < pl.length; k++) { var q = pl[k], r = pl[(k + 1) % pl.length]; a += q[0] * r[1] - r[0] * q[1]; } return a; };
  function shapesOf(ch) {
    var fix = function (pl, pos) { return (area(pl) > 0) === pos ? pl : pl.slice().reverse(); };
    return ch.p.map(function (pl) { return fix(pl, true); }).concat((ch.h || []).map(function (pl) { return fix(pl, false); }));
  }
  var TINCT = ['#F6EBCB', '#E8C25A', '#2E2112'];                       // crème, or, encre
  function armsOf(i) { i = i == null || i < 0 ? 0 : i; return { name: CHARGES[i % CHARGES.length].n, charge: CHARGES[i % CHARGES.length], tinct: TINCT[Math.floor(i / CHARGES.length) % TINCT.length] }; }

  // the pennon of a levied army: the plain colour of its vassal, flying from the spear
  function pennon(P, L, H, zt) {
    var top = [], bot = [], N = 14, w = function (u) { return 3.2 * Math.sin(u * 6.6) * u; };
    for (var k = 0; k <= N; k++) { var u = k / N; top.push(P(40 + 2 + L * u, 26, zt + w(u) - H * .10 * u)); bot.push(P(40 + 2 + L * u, 26, zt - H + w(u) + H * .10 * u)); }
    var nt = P(40 + 2 + L * .74, 26, zt - H / 2 + w(.74));
    return 'M' + top.concat([nt], bot.reverse()).map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L') + 'Z';
  }
  function penDefs(v) { return '<linearGradient id="pn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + hsl(v, .62, .60) + '"/><stop offset=".22" stop-color="' + hsl(v, .60, .52) + '"/><stop offset=".45" stop-color="' + hsl(v, .58, .40) + '"/><stop offset=".72" stop-color="' + hsl(v, .62, .58) + '"/><stop offset="1" stop-color="' + hsl(v, .58, .42) + '"/></linearGradient>'; }
  var PL = 72, PH = 38, PZ = 113;
  function figure(h, simple, fh, ai, pv) {
    var flagged = fh != null;      // coordonnées (x,y,z) relatives au centre du dessus du pion; z vers le haut
    var f1 = function (v) { return v.toFixed(1); }, F = FS;
    var S = function (x, y, z) { return [F * x, F * y - KV * F * z]; }, SH = function (x, y, z) { return [F * x + SX * F * z, F * y + SY * F * z]; };
    var EDG = simple ? '' : ' stroke="#5E3A1A" stroke-opacity=".5" stroke-width=".9"';
    var sh = '', o = '';
    sh += '<path d="' + hull(SH(0, 0, 0), 34 * F, SH(0, 0, 62), 24 * F) + '"/><path d="' + hull(SH(0, 0, 62), 24 * F, SH(0, 0, 86), 17 * F) + '"/><path d="' + hull(SH(0, 0, 76), 15 * F, SH(0, 0, 86), 17 * F) + '"/>';
    sh += '<path d="' + hull(SH(0, 0, 74), 21 * F, SH(0, 0, 86), 17 * F) + '"/>';                                   // bord du casque
    var a = SH(40, 26, 0), bb = SH(40, 26, 118);
    sh += '<path d="M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(bb[0]) + ' ' + f1(bb[1]) + '" stroke="#14100A" stroke-width="' + f1(6 * F) + '" stroke-linecap="round" fill="none"/>';   // hampe, aussi large que la lance
    var bl = [[0, 21.45], [-11.96, -.58], [-3.7, 4.06], [-3.7, -1.45], [3.7, -1.45], [3.7, 4.06], [11.96, -.58]];   // fer: lame plate dans le plan vertical y=26
    sh += '<path d="M' + bl.map(function (q) { var t = SH(40 + q[0], 26, 118 + q[1]); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z"/>';
    sh += '<path d="' + hull(SH(25, 0, 52), 7.5 * F, SH(38, 26, 52), 6 * F) + '"/>';                                  // bras
    var hs = SH(40, 26, 52); sh += '<circle cx="' + f1(hs[0]) + '" cy="' + f1(hs[1]) + '" r="' + f1(6.5 * F) + '"/>';   // main
    sh += '<path d="M' + KITE.map(function (q) { var t = SH(XC + q[0], YS + dep(q[0]), ZC + q[1]); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z"/>';
    if (pv != null) sh += '<path d="' + pennon(SH, PL, PH, PZ) + '"/>';
    o += '<g clip-path="url(#tc)"><g opacity="0.34" filter="url(#bu)" fill="#14100A">' + sh + '</g></g>';      // une seule densité d'ombre (24b, 6 déc.)
    var x0 = S(40, 26, 0), x1 = S(40, 26, 118), w = F;
    var ln = function (dx, dy, wd, c) { return '<path d="M' + f1(x0[0] + dx) + ' ' + f1(x0[1] + dy) + 'L' + f1(x1[0] + dx) + ' ' + f1(x1[1]) + '" stroke="' + c + '" stroke-width="' + f1(wd * w) + '" stroke-linecap="round" fill="none"/>'; };
    o += ln(0, 0, 6, '#6A4220') + ln(-.5, 0, 3.6, '#B98550') + ln(-1.6, -1, 1.3, '#EBC48C');
    if (pv != null) { var pd = pennon(S, PL, PH, PZ);
      o += '<path d="' + pd + '" fill="url(#pn)" stroke="#F6EBCB" stroke-width="5" stroke-linejoin="round"/><path d="' + pd + '" fill="url(#pn)" stroke="#2E1B0C" stroke-opacity=".55" stroke-width="1" stroke-linejoin="round"/>'; }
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
    o += '<circle cx="' + f1(bm[0]) + '" cy="' + f1(bm[1]) + '" r="' + f1(21 * F) + '" fill="url(#' + 'wlf' + ')" stroke="#4A2C14" stroke-opacity=".6" stroke-width=".9"/>';
    o += '<circle cx="' + f1(d[0]) + '" cy="' + f1(d[1]) + '" r="' + f1(17 * F) + '" fill="url(#' + 'shf' + ')" stroke="#4A2C14" stroke-opacity=".55" stroke-width=".9"/>';
    o += '<path d="M' + f1(d[0]) + ' ' + f1(d[1] - 16 * F) + 'V' + f1(d[1] + 16 * F) + '" stroke="#5E3A1A" stroke-width="' + f1(2.2 * F) + '" opacity=".55" stroke-linecap="round"/>';
    if (!simple) o += '<path d="M' + f1(d[0] - 1.8 * F) + ' ' + f1(d[1] - 13 * F) + 'V' + f1(d[1] + 10 * F) + '" stroke="#EBC48C" stroke-width="1.2" opacity=".6" stroke-linecap="round"/>';
    var kp = function (dz, k) { return 'M' + KITE.map(function (q) { var t = S(XC + q[0] * k, YS + dep(q[0] * k), ZC + dz + q[1] * k); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z'; };
    var fc = flagged ? fh : h;
    o += '<path d="' + kp(0, 1) + '" fill="#6A4220" transform="translate(3 -2)" stroke="#6A4220" stroke-width="1" stroke-linejoin="round"/>';
    o += '<path d="' + kp(0, 1) + '" fill="url(#swood)" stroke="#5E3A1A" stroke-opacity=".6" stroke-width=".9" stroke-linejoin="round"/>';
    o += '<path d="' + kp(1, .82) + '" fill="url(#shbh)"/><path d="' + kp(0, 1) + '" fill="url(#svert)"/>';
    o += '<path d="' + kp(1, .82) + '" fill="none" stroke="' + hsl(fc, .5, .3) + '" stroke-width="1.3" opacity=".7" stroke-linejoin="round"/>';
    // blason du joueur sur le champ (en attendant le vrai: une étoile), dans le plan du bouclier; v étiré ×1,33 pour annuler la compression verticale de la figure
    var cp = function (pts) { return 'M' + pts.map(function (q) { var t = S(XC + q[0], YS + dep(q[0]), ZC + q[1]); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z'; };
    var ar = armsOf(ai), edge = ar.tinct === '#2E2112' ? '#F6EBCB' : '#5E3A1A';
    var d = shapesOf(ar.charge).map(function (poly) { return cp(poly.map(function (q) { return [q[0], 5 + 1.33 * q[1]]; })); }).join('');
    o += '<path d="' + d + '" fill="' + ar.tinct + '" fill-rule="nonzero" stroke="' + edge + '" stroke-opacity=".7" stroke-width="1" stroke-linejoin="round"/>';
    o += '<path d="' + d + '" fill="url(#svert)" fill-rule="nonzero"/>';
    return { sh: sh, body: o };
  }

  function unitSVG(p, b, simple, h, fh, ai, pv) {
    var R = UNIT.R, wh = UNIT.T * K, ty = -wh;
    var fg = figure(h, simple, fh, ai, pv);
    var s = '<defs>' + defsCommon(p, simple) + woodDefs(h, fh) + (pv == null ? '' : penDefs(pv)) + '<clipPath id="tc"><circle r="94"/></clipPath></defs>';
    // les ombres de la figure continuent sur la table au-delà du pion: tout point est décalé de la hauteur du pion (t·0,707; 17,1 − t·0,667)
    // un seul groupe (opacité .34, flou σ4): pion et figure s'unissent sans surdensité
    s += '<g opacity="0.34" filter="url(#bu)" fill="#14100A">' + capsule(R, UNIT.T) + '<g transform="translate(0 ' + ty.toFixed(2) + ')"><g transform="translate(' + (UNIT.T * SX).toFixed(2) + ' ' + (wh + UNIT.T * SY).toFixed(2) + ')">' + fg.sh + '</g></g></g>';
    s += '<circle cx="4.5" cy="-4.5" r="' + R + '" fill="#14100A" opacity="0.6" filter="url(#bc)"/>';
    s += '<circle cx="0" cy="0" r="' + R + '" fill="' + p.base + '"/>';
    s += '<path d="M-' + R + ' ' + ty.toFixed(2) + ' V0 A' + R + ' ' + R + ' 0 0 0 ' + R + ' 0 V' + ty.toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 -' + R + ' ' + ty.toFixed(2) + 'Z" fill="url(#wl)"/>';
    s += '<g transform="translate(0 ' + ty.toFixed(2) + ')">';
    s += '<circle r="' + R + '" fill="url(#bev)"/><circle r="94" fill="' + p.top + '"/>';
    if (!simple) s += '<g clip-path="url(#tc)"><rect x="-110" y="-110" width="220" height="220" filter="url(#grain)" opacity="0.4" transform="rotate(-14)"/></g>';
    if (!simple) s += '<circle r="94" fill="url(#spec)"/>';
    s += fg.body;
    s += '</g>';
    return svgWrap([-128, -178, 372, 296], b, s);
  }

  // ---- le château (doc 24c): courtine crénelée autour d'une cour en contrebas, porte à herse, donjon rond et fanion ----
  // Gabarit généré par castle_gen.py (projet, doc 24c), origine ramenée au centre du pion AU SOL; couleurs du joueur remplacées à l'exécution.
  var CASTLE_TPL = "<defs><filter id=\"grain\" x=\"0\" y=\"0\" width=\"100%\" height=\"100%\"><feTurbulence type=\"fractalNoise\" baseFrequency=\"0.0035 0.035\" numOctaves=\"3\" seed=\"7\"/><feColorMatrix values=\"0 0 0 0 0.30  0 0 0 0 0.22  0 0 0 0 0.14  2.6 0 0 0 -1.05\"/></filter><filter id=\"bs\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"6\"/></filter><filter id=\"b3\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"2.6\"/></filter><filter id=\"bc\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"2.2\"/></filter><linearGradient id=\"bevb\" x1=\"0.1\" y1=\"0.95\" x2=\"0.9\" y2=\"0.05\"><stop offset=\"0\" stop-color=\"@bev0@\"/><stop offset=\".3\" stop-color=\"@bev1@\"/><stop offset=\".65\" stop-color=\"@bev2@\"/><stop offset=\"1\" stop-color=\"@bev3@\"/></linearGradient><linearGradient id=\"wlb\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"@wall0@\"/><stop offset=\".45\" stop-color=\"@wall1@\"/><stop offset=\"1\" stop-color=\"@wall2@\"/></linearGradient><radialGradient id=\"spec\" cx=\"32%\" cy=\"74%\" r=\"85%\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\"0.30\"/><stop offset=\".35\" stop-color=\"#fff\" stop-opacity=\"0.05\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></radialGradient><mask id=\"mW\" maskUnits=\"userSpaceOnUse\" x=\"90\" y=\"131.19\" width=\"360\" height=\"360\"><path d=\"M270 161.19 A150 150 0 1 1 270 461.19 A150 150 0 1 1 270 161.19 Z M270 197.19 A114 114 0 1 0 270 425.19 A114 114 0 1 0 270 197.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"></g></mask><mask id=\"mP\" maskUnits=\"userSpaceOnUse\" x=\"90\" y=\"131.19\" width=\"360\" height=\"360\"><path d=\"M270 161.19 A150 150 0 1 1 270 461.19 A150 150 0 1 1 270 161.19 Z M270 197.19 A114 114 0 1 0 270 425.19 A114 114 0 1 0 270 197.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(22.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(67.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(112.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(157.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(202.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(247.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(292.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(337.5)\"/></g></mask><mask id=\"mK\" maskUnits=\"userSpaceOnUse\" x=\"184\" y=\"225.19\" width=\"172\" height=\"172\"><path d=\"M270 255.19 A56 56 0 1 1 270 367.19 A56 56 0 1 1 270 255.19 Z M270 279.19 A32 32 0 1 0 270 343.19 A32 32 0 1 0 270 279.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(30)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(90)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(150)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(210)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(270)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(330)\"/></g></mask><g id=\"Lw\"><g mask=\"url(#mW)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"url(#wlb)\"/></g></g><g id=\"Lp\"><g mask=\"url(#mP)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"url(#wlb)\"/></g></g><g id=\"Lk\"><g mask=\"url(#mK)\"><rect x=\"214\" y=\"255.19\" width=\"112\" height=\"112\" fill=\"url(#wlb)\"/></g></g><g id=\"Tw\"><g mask=\"url(#mW)\"><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"142\" fill=\"@top@\"/><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" filter=\"url(#grain)\" opacity=\"0.4\" transform=\"rotate(-14 270 311.19)\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#spec)\"/></g></g><g id=\"Tp\"><g mask=\"url(#mP)\"><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"144\" fill=\"@top@\"/><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" filter=\"url(#grain)\" opacity=\"0.4\" transform=\"rotate(-14 270 311.19)\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#spec)\"/></g></g><g id=\"Tk\"><g mask=\"url(#mK)\"><circle cx=\"270\" cy=\"311.19\" r=\"56\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"51\" fill=\"@top@\"/><rect x=\"214\" y=\"255.19\" width=\"112\" height=\"112\" filter=\"url(#grain)\" opacity=\"0.4\" transform=\"rotate(-14 270 311.19)\"/><circle cx=\"270\" cy=\"311.19\" r=\"56\" fill=\"url(#spec)\"/></g></g><g id=\"Pk\"><g mask=\"url(#mP)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"#14100A\"/></g></g><g id=\"Pw\"><g mask=\"url(#mW)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"#14100A\"/></g></g><clipPath id=\"cf\"><circle cx=\"270\" cy=\"311.19\" r=\"114\"/></clipPath><clipPath id=\"cf2\"><circle cx=\"270\" cy=\"311.19\" r=\"150\"/></clipPath></defs><g transform=\"translate(-270 -330)\"><g opacity=\"0.34\" filter=\"url(#bs)\"><path d=\"M372.93 439.11 L482.52 335.72 A150.00 150.00 0 0 0 276.65 117.51 L167.07 220.89 A150.00 150.00 0 1 0 372.93 439.11 Z\" fill=\"#14100A\"/><path d=\"M347.31 334.05 L502.85 187.31 A56.00 56.00 0 0 0 426.00 105.84 L270.46 252.58 A56.00 56.00 0 1 0 347.31 334.05 Z\" fill=\"#14100A\"/><path d=\"M464.4 146.6 L539.7 75.6\" stroke=\"#14100A\" stroke-width=\"13.2\" stroke-linecap=\"round\" fill=\"none\"/><path d=\"M543.4 78.3 L549.0 78.5 L554.5 78.9 L559.9 79.4 L565.2 79.9 L570.7 80.3 L576.5 80.4 L582.6 80.3 L589.0 79.8 L595.6 79.1 L602.3 78.3 L608.9 77.7 L615.2 77.3 L621.0 77.4 L626.3 78.0 L630.9 79.1 L635.0 80.8 L638.9 82.8 L642.6 84.8 L646.5 86.6 L651.0 88.0 L656.2 88.7 L662.2 88.5 L669.1 87.5 L676.8 85.9 L684.9 83.8 L693.1 81.6 L700.9 79.8 L708.1 78.6 L644.4 104.4 L656.8 127.0 L649.1 128.7 L640.7 131.0 L632.0 133.7 L623.3 136.3 L615.1 138.5 L607.7 140.0 L601.0 140.7 L595.3 140.5 L590.3 139.7 L585.8 138.3 L581.6 136.8 L577.2 135.3 L572.5 134.2 L567.3 133.6 L561.5 133.5 L555.2 133.9 L548.3 134.8 L541.2 136.0 L533.9 137.3 L526.8 138.5 L519.8 139.4 L513.2 140.1 L506.9 140.5 L500.8 140.7 L494.9 140.7 L489.0 140.7 L483.0 140.8 L476.8 141.1 Z\" fill=\"#14100A\"/></g><circle cx=\"274.5\" cy=\"325.5\" r=\"150\" fill=\"#14100A\" opacity=\"0.6\" filter=\"url(#bc)\"/><circle cx=\"270\" cy=\"330.00\" r=\"150\" fill=\"@bev3@\"/><path d=\"M120 311.19 V330.00 A150 150 0 0 0 420 330.00 V311.19 A150 150 0 0 1 120 311.19 Z\" fill=\"url(#wlb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"@floor@\"/><g clip-path=\"url(#cf2)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" filter=\"url(#grain)\" opacity=\"0.45\" transform=\"rotate(-14 270 311.19)\"/></g><g clip-path=\"url(#cf)\"><g opacity=\"0.34\" filter=\"url(#b3)\"><g><use href=\"#Pw\" x=\"0.00\" y=\"0.00\"/><use href=\"#Pw\" x=\"7.07\" y=\"-6.67\"/><use href=\"#Pw\" x=\"14.14\" y=\"-13.34\"/><use href=\"#Pw\" x=\"21.21\" y=\"-20.01\"/><use href=\"#Pw\" x=\"28.28\" y=\"-26.68\"/><use href=\"#Pw\" x=\"35.35\" y=\"-33.35\"/><use href=\"#Pw\" x=\"42.42\" y=\"-40.02\"/><use href=\"#Pw\" x=\"49.49\" y=\"-46.69\"/><use href=\"#Pw\" x=\"56.56\" y=\"-53.36\"/><use href=\"#Pw\" x=\"63.63\" y=\"-60.03\"/><use href=\"#Pw\" x=\"70.70\" y=\"-66.70\"/></g><path d=\"M308.43 351.92 L463.97 205.18 A56.00 56.00 0 0 0 387.11 123.72 L231.57 270.46 A56.00 56.00 0 1 0 308.43 351.92 Z\" fill=\"#14100A\"/></g></g><use href=\"#Lw\" y=\"0.00\"/><use href=\"#Lw\" y=\"-0.99\"/><use href=\"#Lw\" y=\"-1.97\"/><use href=\"#Lw\" y=\"-2.96\"/><use href=\"#Lw\" y=\"-3.95\"/><use href=\"#Lw\" y=\"-4.93\"/><use href=\"#Lw\" y=\"-5.92\"/><use href=\"#Lw\" y=\"-6.91\"/><use href=\"#Lw\" y=\"-7.89\"/><use href=\"#Lw\" y=\"-8.88\"/><use href=\"#Lw\" y=\"-9.87\"/><use href=\"#Lw\" y=\"-10.85\"/><use href=\"#Lw\" y=\"-11.84\"/><use href=\"#Lw\" y=\"-12.83\"/><use href=\"#Lw\" y=\"-13.81\"/><use href=\"#Lw\" y=\"-14.80\"/><use href=\"#Lw\" y=\"-15.78\"/><use href=\"#Lw\" y=\"-16.77\"/><use href=\"#Lw\" y=\"-17.76\"/><use href=\"#Lw\" y=\"-18.74\"/><use href=\"#Lw\" y=\"-19.73\"/><use href=\"#Lw\" y=\"-20.72\"/><use href=\"#Lw\" y=\"-21.70\"/><use href=\"#Lw\" y=\"-22.69\"/><use href=\"#Lw\" y=\"-23.68\"/><use href=\"#Lw\" y=\"-24.66\"/><use href=\"#Lw\" y=\"-25.65\"/><use href=\"#Tw\" y=\"-25.65\"/><g transform=\"translate(0 -25.65)\"><g mask=\"url(#mW)\"><g opacity=\"0.45\" filter=\"url(#bc)\"><use href=\"#Pk\" x=\"0.00\" y=\"0.00\"/><use href=\"#Pk\" x=\"2.95\" y=\"-2.78\"/><use href=\"#Pk\" x=\"5.89\" y=\"-5.56\"/><use href=\"#Pk\" x=\"8.84\" y=\"-8.34\"/><use href=\"#Pk\" x=\"11.78\" y=\"-11.12\"/><use href=\"#Pk\" x=\"14.73\" y=\"-13.90\"/><use href=\"#Pk\" x=\"17.68\" y=\"-16.68\"/></g></g></g><use href=\"#Lp\" y=\"-25.65\"/><use href=\"#Lp\" y=\"-26.60\"/><use href=\"#Lp\" y=\"-27.55\"/><use href=\"#Lp\" y=\"-28.50\"/><use href=\"#Lp\" y=\"-29.45\"/><use href=\"#Lp\" y=\"-30.40\"/><use href=\"#Lp\" y=\"-31.35\"/><use href=\"#Lp\" y=\"-32.30\"/><use href=\"#Lp\" y=\"-33.25\"/><use href=\"#Lp\" y=\"-34.20\"/><use href=\"#Tp\" y=\"-34.20\"/><path d=\"M233.0 479.0 V459.0 A37.0 37.0 0 0 1 307.0 459.0 V479.0 Z\" fill=\"#0E1830\" stroke=\"@lt2@\" stroke-opacity=\".7\" stroke-width=\"4\"/><path d=\"M238.0 479.0 V459.0 A32.0 32.0 0 0 1 302.0 459.0 V479.0 Z\" fill=\"#0B1428\"/><path d=\"M214 244.50 V311.19 A56 56 0 0 0 326 311.19 V244.50 A56 56 0 0 1 214 244.50 Z\" fill=\"url(#wlb)\" stroke=\"@bev3@\" stroke-opacity=\".45\" stroke-width=\".8\"/><circle cx=\"270\" cy=\"244.50\" r=\"56\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"244.50\" r=\"44\" fill=\"@floor@\"/><use href=\"#Lk\" y=\"-66.69\"/><use href=\"#Lk\" y=\"-67.64\"/><use href=\"#Lk\" y=\"-68.59\"/><use href=\"#Lk\" y=\"-69.54\"/><use href=\"#Lk\" y=\"-70.49\"/><use href=\"#Lk\" y=\"-71.44\"/><use href=\"#Lk\" y=\"-72.39\"/><use href=\"#Lk\" y=\"-73.34\"/><use href=\"#Lk\" y=\"-74.29\"/><use href=\"#Lk\" y=\"-75.24\"/><use href=\"#Tk\" y=\"-75.24\"/><path d=\"M270 239.9 V107.9\" stroke=\"#3A2A14\" stroke-width=\"13.2\" stroke-linecap=\"round\"/><path d=\"M276.6 111.9 L282.5 112.5 L288.4 113.2 L294.3 114.2 L300.2 115.1 L306.1 115.8 L312.0 116.1 L317.9 116.0 L323.7 115.6 L329.6 114.7 L335.5 113.8 L341.4 113.0 L347.3 112.6 L353.2 112.9 L359.1 114.0 L365.0 115.8 L370.9 118.4 L376.8 121.5 L382.7 124.7 L388.6 127.6 L394.5 129.7 L400.4 130.9 L406.2 130.9 L412.1 129.6 L418.0 127.4 L423.9 124.5 L429.8 121.5 L435.7 118.9 L441.6 117.4 L405.3 180.7 L441.6 211.2 L435.7 213.7 L429.8 217.2 L423.9 221.1 L418.0 224.9 L412.1 228.1 L406.2 230.3 L400.4 231.3 L394.5 231.1 L388.6 229.8 L382.7 227.9 L376.8 225.6 L370.9 223.5 L365.0 221.8 L359.1 220.9 L353.2 220.7 L347.3 221.4 L341.4 222.7 L335.5 224.5 L329.6 226.3 L323.7 228.1 L317.9 229.5 L312.0 230.5 L306.1 231.1 L300.2 231.3 L294.3 231.3 L288.4 231.4 L282.5 231.5 L276.6 231.9 Z\" fill=\"@bev1@\"/>@ARMS@<path d=\"M276.6 111.9 L282.5 112.5 L282.5 231.5 L276.6 231.9 Z\" fill=\"@flagEdge@\" opacity=\"0.08\"/><path d=\"M282.5 112.5 L288.4 113.2 L288.4 231.4 L282.5 231.5 Z\" fill=\"@flagEdge@\" opacity=\"0.21\"/><path d=\"M288.4 113.2 L294.3 114.2 L294.3 231.3 L288.4 231.4 Z\" fill=\"@flagEdge@\" opacity=\"0.28\"/><path d=\"M294.3 114.2 L300.2 115.1 L300.2 231.3 L294.3 231.3 Z\" fill=\"@flagEdge@\" opacity=\"0.28\"/><path d=\"M300.2 115.1 L306.1 115.8 L306.1 231.1 L300.2 231.3 Z\" fill=\"@flagEdge@\" opacity=\"0.18\"/><path d=\"M306.1 115.8 L312.0 116.1 L312.0 230.5 L306.1 231.1 Z\" fill=\"@flagEdge@\" opacity=\"0.00\"/><path d=\"M312.0 116.1 L317.9 116.0 L317.9 229.5 L312.0 230.5 Z\" fill=\"@bev0@\" opacity=\"0.17\"/><path d=\"M317.9 116.0 L323.7 115.6 L323.7 228.1 L317.9 229.5 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M323.7 115.6 L329.6 114.7 L329.6 226.3 L323.7 228.1 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M329.6 114.7 L335.5 113.8 L335.5 224.5 L329.6 226.3 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M335.5 113.8 L341.4 113.0 L341.4 222.7 L335.5 224.5 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M341.4 113.0 L347.3 112.6 L347.3 221.4 L341.4 222.7 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M347.3 112.6 L353.2 112.9 L353.2 220.7 L347.3 221.4 Z\" fill=\"@bev0@\" opacity=\"0.04\"/><path d=\"M353.2 112.9 L359.1 114.0 L359.1 220.9 L353.2 220.7 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M359.1 114.0 L365.0 115.8 L365.0 221.8 L359.1 220.9 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M365.0 115.8 L370.9 118.4 L370.9 223.5 L365.0 221.8 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M370.9 118.4 L376.8 121.5 L376.8 225.6 L370.9 223.5 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M376.8 121.5 L382.7 124.7 L382.7 227.9 L376.8 225.6 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M382.7 124.7 L388.6 127.6 L388.6 229.8 L382.7 227.9 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M388.6 127.6 L394.5 129.7 L394.5 231.1 L388.6 229.8 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M394.5 129.7 L400.4 130.9 L400.4 231.3 L394.5 231.1 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M276.6 111.9 L282.5 112.5 L288.4 113.2 L294.3 114.2 L300.2 115.1 L306.1 115.8 L312.0 116.1 L317.9 116.0 L323.7 115.6 L329.6 114.7 L335.5 113.8 L341.4 113.0 L347.3 112.6 L353.2 112.9 L359.1 114.0 L365.0 115.8 L370.9 118.4 L376.8 121.5 L382.7 124.7 L388.6 127.6 L394.5 129.7 L400.4 130.9 L406.2 130.9 L412.1 129.6 L418.0 127.4 L423.9 124.5 L429.8 121.5 L435.7 118.9 L441.6 117.4 L405.3 180.7 L441.6 211.2 L435.7 213.7 L429.8 217.2 L423.9 221.1 L418.0 224.9 L412.1 228.1 L406.2 230.3 L400.4 231.3 L394.5 231.1 L388.6 229.8 L382.7 227.9 L376.8 225.6 L370.9 223.5 L365.0 221.8 L359.1 220.9 L353.2 220.7 L347.3 221.4 L341.4 222.7 L335.5 224.5 L329.6 226.3 L323.7 228.1 L317.9 229.5 L312.0 230.5 L306.1 231.1 L300.2 231.3 L294.3 231.3 L288.4 231.4 L282.5 231.5 L276.6 231.9 Z\" fill=\"none\" stroke=\"@flagEdge@\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/></g>";
  var CASTLE_TPL_SIMPLE = "<defs><filter id=\"grain\" x=\"0\" y=\"0\" width=\"100%\" height=\"100%\"><feTurbulence type=\"fractalNoise\" baseFrequency=\"0.0035 0.035\" numOctaves=\"3\" seed=\"7\"/><feColorMatrix values=\"0 0 0 0 0.30  0 0 0 0 0.22  0 0 0 0 0.14  2.6 0 0 0 -1.05\"/></filter><filter id=\"bs\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"6\"/></filter><filter id=\"b3\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"2.6\"/></filter><filter id=\"bc\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\"><feGaussianBlur stdDeviation=\"2.2\"/></filter><linearGradient id=\"bevb\" x1=\"0.1\" y1=\"0.95\" x2=\"0.9\" y2=\"0.05\"><stop offset=\"0\" stop-color=\"@bev0@\"/><stop offset=\".3\" stop-color=\"@bev1@\"/><stop offset=\".65\" stop-color=\"@bev2@\"/><stop offset=\"1\" stop-color=\"@bev3@\"/></linearGradient><linearGradient id=\"wlb\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"@wall0@\"/><stop offset=\".45\" stop-color=\"@wall1@\"/><stop offset=\"1\" stop-color=\"@wall2@\"/></linearGradient><radialGradient id=\"spec\" cx=\"32%\" cy=\"74%\" r=\"85%\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\"0.30\"/><stop offset=\".35\" stop-color=\"#fff\" stop-opacity=\"0.05\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></radialGradient><mask id=\"mW\" maskUnits=\"userSpaceOnUse\" x=\"90\" y=\"131.19\" width=\"360\" height=\"360\"><path d=\"M270 161.19 A150 150 0 1 1 270 461.19 A150 150 0 1 1 270 161.19 Z M270 197.19 A114 114 0 1 0 270 425.19 A114 114 0 1 0 270 197.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"></g></mask><mask id=\"mP\" maskUnits=\"userSpaceOnUse\" x=\"90\" y=\"131.19\" width=\"360\" height=\"360\"><path d=\"M270 161.19 A150 150 0 1 1 270 461.19 A150 150 0 1 1 270 161.19 Z M270 197.19 A114 114 0 1 0 270 425.19 A114 114 0 1 0 270 197.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(22.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(67.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(112.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(157.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(202.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(247.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(292.5)\"/><rect x=\"-27\" y=\"-170\" width=\"54\" height=\"57\" transform=\"rotate(337.5)\"/></g></mask><mask id=\"mK\" maskUnits=\"userSpaceOnUse\" x=\"184\" y=\"225.19\" width=\"172\" height=\"172\"><path d=\"M270 255.19 A56 56 0 1 1 270 367.19 A56 56 0 1 1 270 255.19 Z M270 279.19 A32 32 0 1 0 270 343.19 A32 32 0 1 0 270 279.19 Z\" fill=\"#fff\" fill-rule=\"evenodd\"/><g transform=\"translate(270 311.19)\" fill=\"#000\"><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(30)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(90)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(150)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(210)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(270)\"/><rect x=\"-12\" y=\"-76\" width=\"24\" height=\"45\" transform=\"rotate(330)\"/></g></mask><g id=\"Lw\"><g mask=\"url(#mW)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"url(#wlb)\"/></g></g><g id=\"Lp\"><g mask=\"url(#mP)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"url(#wlb)\"/></g></g><g id=\"Lk\"><g mask=\"url(#mK)\"><rect x=\"214\" y=\"255.19\" width=\"112\" height=\"112\" fill=\"url(#wlb)\"/></g></g><g id=\"Tw\"><g mask=\"url(#mW)\"><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"142\" fill=\"@top@\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#spec)\"/></g></g><g id=\"Tp\"><g mask=\"url(#mP)\"><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"144\" fill=\"@top@\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"url(#spec)\"/></g></g><g id=\"Tk\"><g mask=\"url(#mK)\"><circle cx=\"270\" cy=\"311.19\" r=\"56\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"51\" fill=\"@top@\"/><circle cx=\"270\" cy=\"311.19\" r=\"56\" fill=\"url(#spec)\"/></g></g><g id=\"Pk\"><g mask=\"url(#mP)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"#14100A\"/></g></g><g id=\"Pw\"><g mask=\"url(#mW)\"><rect x=\"120\" y=\"161.19\" width=\"300\" height=\"300\" fill=\"#14100A\"/></g></g><clipPath id=\"cf\"><circle cx=\"270\" cy=\"311.19\" r=\"114\"/></clipPath><clipPath id=\"cf2\"><circle cx=\"270\" cy=\"311.19\" r=\"150\"/></clipPath></defs><g transform=\"translate(-270 -330)\"><g opacity=\"0.34\" filter=\"url(#bs)\"><path d=\"M372.93 439.11 L482.52 335.72 A150.00 150.00 0 0 0 276.65 117.51 L167.07 220.89 A150.00 150.00 0 1 0 372.93 439.11 Z\" fill=\"#14100A\"/><path d=\"M347.31 334.05 L502.85 187.31 A56.00 56.00 0 0 0 426.00 105.84 L270.46 252.58 A56.00 56.00 0 1 0 347.31 334.05 Z\" fill=\"#14100A\"/><path d=\"M464.4 146.6 L539.7 75.6\" stroke=\"#14100A\" stroke-width=\"13.2\" stroke-linecap=\"round\" fill=\"none\"/><path d=\"M543.4 78.3 L549.0 78.5 L554.5 78.9 L559.9 79.4 L565.2 79.9 L570.7 80.3 L576.5 80.4 L582.6 80.3 L589.0 79.8 L595.6 79.1 L602.3 78.3 L608.9 77.7 L615.2 77.3 L621.0 77.4 L626.3 78.0 L630.9 79.1 L635.0 80.8 L638.9 82.8 L642.6 84.8 L646.5 86.6 L651.0 88.0 L656.2 88.7 L662.2 88.5 L669.1 87.5 L676.8 85.9 L684.9 83.8 L693.1 81.6 L700.9 79.8 L708.1 78.6 L644.4 104.4 L656.8 127.0 L649.1 128.7 L640.7 131.0 L632.0 133.7 L623.3 136.3 L615.1 138.5 L607.7 140.0 L601.0 140.7 L595.3 140.5 L590.3 139.7 L585.8 138.3 L581.6 136.8 L577.2 135.3 L572.5 134.2 L567.3 133.6 L561.5 133.5 L555.2 133.9 L548.3 134.8 L541.2 136.0 L533.9 137.3 L526.8 138.5 L519.8 139.4 L513.2 140.1 L506.9 140.5 L500.8 140.7 L494.9 140.7 L489.0 140.7 L483.0 140.8 L476.8 141.1 Z\" fill=\"#14100A\"/></g><circle cx=\"274.5\" cy=\"325.5\" r=\"150\" fill=\"#14100A\" opacity=\"0.6\" filter=\"url(#bc)\"/><circle cx=\"270\" cy=\"330.00\" r=\"150\" fill=\"@bev3@\"/><path d=\"M120 311.19 V330.00 A150 150 0 0 0 420 330.00 V311.19 A150 150 0 0 1 120 311.19 Z\" fill=\"url(#wlb)\"/><circle cx=\"270\" cy=\"311.19\" r=\"150\" fill=\"@floor@\"/><g clip-path=\"url(#cf2)\"></g><g clip-path=\"url(#cf)\"><g opacity=\"0.34\" filter=\"url(#b3)\"><g><use href=\"#Pw\" x=\"0.00\" y=\"0.00\"/><use href=\"#Pw\" x=\"7.07\" y=\"-6.67\"/><use href=\"#Pw\" x=\"14.14\" y=\"-13.34\"/><use href=\"#Pw\" x=\"21.21\" y=\"-20.01\"/><use href=\"#Pw\" x=\"28.28\" y=\"-26.68\"/><use href=\"#Pw\" x=\"35.35\" y=\"-33.35\"/><use href=\"#Pw\" x=\"42.42\" y=\"-40.02\"/><use href=\"#Pw\" x=\"49.49\" y=\"-46.69\"/><use href=\"#Pw\" x=\"56.56\" y=\"-53.36\"/><use href=\"#Pw\" x=\"63.63\" y=\"-60.03\"/><use href=\"#Pw\" x=\"70.70\" y=\"-66.70\"/></g><path d=\"M308.43 351.92 L463.97 205.18 A56.00 56.00 0 0 0 387.11 123.72 L231.57 270.46 A56.00 56.00 0 1 0 308.43 351.92 Z\" fill=\"#14100A\"/></g></g><use href=\"#Lw\" y=\"0.00\"/><use href=\"#Lw\" y=\"-0.99\"/><use href=\"#Lw\" y=\"-1.97\"/><use href=\"#Lw\" y=\"-2.96\"/><use href=\"#Lw\" y=\"-3.95\"/><use href=\"#Lw\" y=\"-4.93\"/><use href=\"#Lw\" y=\"-5.92\"/><use href=\"#Lw\" y=\"-6.91\"/><use href=\"#Lw\" y=\"-7.89\"/><use href=\"#Lw\" y=\"-8.88\"/><use href=\"#Lw\" y=\"-9.87\"/><use href=\"#Lw\" y=\"-10.85\"/><use href=\"#Lw\" y=\"-11.84\"/><use href=\"#Lw\" y=\"-12.83\"/><use href=\"#Lw\" y=\"-13.81\"/><use href=\"#Lw\" y=\"-14.80\"/><use href=\"#Lw\" y=\"-15.78\"/><use href=\"#Lw\" y=\"-16.77\"/><use href=\"#Lw\" y=\"-17.76\"/><use href=\"#Lw\" y=\"-18.74\"/><use href=\"#Lw\" y=\"-19.73\"/><use href=\"#Lw\" y=\"-20.72\"/><use href=\"#Lw\" y=\"-21.70\"/><use href=\"#Lw\" y=\"-22.69\"/><use href=\"#Lw\" y=\"-23.68\"/><use href=\"#Lw\" y=\"-24.66\"/><use href=\"#Lw\" y=\"-25.65\"/><use href=\"#Tw\" y=\"-25.65\"/><g transform=\"translate(0 -25.65)\"><g mask=\"url(#mW)\"><g opacity=\"0.45\" filter=\"url(#bc)\"><use href=\"#Pk\" x=\"0.00\" y=\"0.00\"/><use href=\"#Pk\" x=\"2.95\" y=\"-2.78\"/><use href=\"#Pk\" x=\"5.89\" y=\"-5.56\"/><use href=\"#Pk\" x=\"8.84\" y=\"-8.34\"/><use href=\"#Pk\" x=\"11.78\" y=\"-11.12\"/><use href=\"#Pk\" x=\"14.73\" y=\"-13.90\"/><use href=\"#Pk\" x=\"17.68\" y=\"-16.68\"/></g></g></g><use href=\"#Lp\" y=\"-25.65\"/><use href=\"#Lp\" y=\"-26.60\"/><use href=\"#Lp\" y=\"-27.55\"/><use href=\"#Lp\" y=\"-28.50\"/><use href=\"#Lp\" y=\"-29.45\"/><use href=\"#Lp\" y=\"-30.40\"/><use href=\"#Lp\" y=\"-31.35\"/><use href=\"#Lp\" y=\"-32.30\"/><use href=\"#Lp\" y=\"-33.25\"/><use href=\"#Lp\" y=\"-34.20\"/><use href=\"#Tp\" y=\"-34.20\"/><path d=\"M233.0 479.0 V459.0 A37.0 37.0 0 0 1 307.0 459.0 V479.0 Z\" fill=\"#0E1830\" stroke=\"@lt2@\" stroke-opacity=\".7\" stroke-width=\"4\"/><path d=\"M238.0 479.0 V459.0 A32.0 32.0 0 0 1 302.0 459.0 V479.0 Z\" fill=\"#0B1428\"/><path d=\"M214 244.50 V311.19 A56 56 0 0 0 326 311.19 V244.50 A56 56 0 0 1 214 244.50 Z\" fill=\"url(#wlb)\" stroke=\"@bev3@\" stroke-opacity=\".45\" stroke-width=\".8\"/><circle cx=\"270\" cy=\"244.50\" r=\"56\" fill=\"url(#bevb)\"/><circle cx=\"270\" cy=\"244.50\" r=\"44\" fill=\"@floor@\"/><use href=\"#Lk\" y=\"-66.69\"/><use href=\"#Lk\" y=\"-67.64\"/><use href=\"#Lk\" y=\"-68.59\"/><use href=\"#Lk\" y=\"-69.54\"/><use href=\"#Lk\" y=\"-70.49\"/><use href=\"#Lk\" y=\"-71.44\"/><use href=\"#Lk\" y=\"-72.39\"/><use href=\"#Lk\" y=\"-73.34\"/><use href=\"#Lk\" y=\"-74.29\"/><use href=\"#Lk\" y=\"-75.24\"/><use href=\"#Tk\" y=\"-75.24\"/><path d=\"M270 239.9 V107.9\" stroke=\"#3A2A14\" stroke-width=\"13.2\" stroke-linecap=\"round\"/><path d=\"M276.6 111.9 L282.5 112.5 L288.4 113.2 L294.3 114.2 L300.2 115.1 L306.1 115.8 L312.0 116.1 L317.9 116.0 L323.7 115.6 L329.6 114.7 L335.5 113.8 L341.4 113.0 L347.3 112.6 L353.2 112.9 L359.1 114.0 L365.0 115.8 L370.9 118.4 L376.8 121.5 L382.7 124.7 L388.6 127.6 L394.5 129.7 L400.4 130.9 L406.2 130.9 L412.1 129.6 L418.0 127.4 L423.9 124.5 L429.8 121.5 L435.7 118.9 L441.6 117.4 L405.3 180.7 L441.6 211.2 L435.7 213.7 L429.8 217.2 L423.9 221.1 L418.0 224.9 L412.1 228.1 L406.2 230.3 L400.4 231.3 L394.5 231.1 L388.6 229.8 L382.7 227.9 L376.8 225.6 L370.9 223.5 L365.0 221.8 L359.1 220.9 L353.2 220.7 L347.3 221.4 L341.4 222.7 L335.5 224.5 L329.6 226.3 L323.7 228.1 L317.9 229.5 L312.0 230.5 L306.1 231.1 L300.2 231.3 L294.3 231.3 L288.4 231.4 L282.5 231.5 L276.6 231.9 Z\" fill=\"@bev1@\"/>@ARMS@<path d=\"M276.6 111.9 L282.5 112.5 L282.5 231.5 L276.6 231.9 Z\" fill=\"@flagEdge@\" opacity=\"0.08\"/><path d=\"M282.5 112.5 L288.4 113.2 L288.4 231.4 L282.5 231.5 Z\" fill=\"@flagEdge@\" opacity=\"0.21\"/><path d=\"M288.4 113.2 L294.3 114.2 L294.3 231.3 L288.4 231.4 Z\" fill=\"@flagEdge@\" opacity=\"0.28\"/><path d=\"M294.3 114.2 L300.2 115.1 L300.2 231.3 L294.3 231.3 Z\" fill=\"@flagEdge@\" opacity=\"0.28\"/><path d=\"M300.2 115.1 L306.1 115.8 L306.1 231.1 L300.2 231.3 Z\" fill=\"@flagEdge@\" opacity=\"0.18\"/><path d=\"M306.1 115.8 L312.0 116.1 L312.0 230.5 L306.1 231.1 Z\" fill=\"@flagEdge@\" opacity=\"0.00\"/><path d=\"M312.0 116.1 L317.9 116.0 L317.9 229.5 L312.0 230.5 Z\" fill=\"@bev0@\" opacity=\"0.17\"/><path d=\"M317.9 116.0 L323.7 115.6 L323.7 228.1 L317.9 229.5 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M323.7 115.6 L329.6 114.7 L329.6 226.3 L323.7 228.1 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M329.6 114.7 L335.5 113.8 L335.5 224.5 L329.6 226.3 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M335.5 113.8 L341.4 113.0 L341.4 222.7 L335.5 224.5 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M341.4 113.0 L347.3 112.6 L347.3 221.4 L341.4 222.7 Z\" fill=\"@bev0@\" opacity=\"0.25\"/><path d=\"M347.3 112.6 L353.2 112.9 L353.2 220.7 L347.3 221.4 Z\" fill=\"@bev0@\" opacity=\"0.04\"/><path d=\"M353.2 112.9 L359.1 114.0 L359.1 220.9 L353.2 220.7 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M359.1 114.0 L365.0 115.8 L365.0 221.8 L359.1 220.9 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M365.0 115.8 L370.9 118.4 L370.9 223.5 L365.0 221.8 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M370.9 118.4 L376.8 121.5 L376.8 225.6 L370.9 223.5 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M376.8 121.5 L382.7 124.7 L382.7 227.9 L376.8 225.6 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M382.7 124.7 L388.6 127.6 L388.6 229.8 L382.7 227.9 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M388.6 127.6 L394.5 129.7 L394.5 231.1 L388.6 229.8 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M394.5 129.7 L400.4 130.9 L400.4 231.3 L394.5 231.1 Z\" fill=\"@flagEdge@\" opacity=\"0.32\"/><path d=\"M276.6 111.9 L282.5 112.5 L288.4 113.2 L294.3 114.2 L300.2 115.1 L306.1 115.8 L312.0 116.1 L317.9 116.0 L323.7 115.6 L329.6 114.7 L335.5 113.8 L341.4 113.0 L347.3 112.6 L353.2 112.9 L359.1 114.0 L365.0 115.8 L370.9 118.4 L376.8 121.5 L382.7 124.7 L388.6 127.6 L394.5 129.7 L400.4 130.9 L406.2 130.9 L412.1 129.6 L418.0 127.4 L423.9 124.5 L429.8 121.5 L435.7 118.9 L441.6 117.4 L405.3 180.7 L441.6 211.2 L435.7 213.7 L429.8 217.2 L423.9 221.1 L418.0 224.9 L412.1 228.1 L406.2 230.3 L400.4 231.3 L394.5 231.1 L388.6 229.8 L382.7 227.9 L376.8 225.6 L370.9 223.5 L365.0 221.8 L359.1 220.9 L353.2 220.7 L347.3 221.4 L341.4 222.7 L335.5 224.5 L329.6 226.3 L323.7 228.1 L317.9 229.5 L312.0 230.5 L306.1 231.1 L300.2 231.3 L294.3 231.3 L288.4 231.4 L282.5 231.5 L276.6 231.9 Z\" fill=\"none\" stroke=\"@flagEdge@\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/></g>";
  /** Armoiries sur l'oriflamme du château (doc 24c/31): écu en poire posé sur le tissu, suivant l'ondulation (repère du gabarit). */
  var FL = { x0: 276.6, yt: 139.95, L: 165 };
  function flagPt(a, bq) {                                // a: -1..1 en travers de l'écu, bq: 0 haut .. 1 bas
    var u = .43 + a * 62 / 2 / FL.L, yc = 11 * u * Math.sin(2 * Math.PI * 1.7 * u) + 6 * u * u, hh = 27 * (1 - .18 * u), ex = 28 * (1 - .18 * u);
    return [FL.x0 + FL.L * u, FL.yt + 27 + yc - hh - ex + 6 + bq * 92];
  }
  var HEATER = (function () {
    var o = [[-27, 37]], k, t, i, bez = function (p0, p1, p2, p3) { for (var n = 1; n <= 12; n++) { var t = n / 12, m = 1 - t; o.push([m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0], m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]]); } };
    for (k = 1; k <= 8; k++) o.push([27 * (-1 + 2 * k / 8), 37]);
    o.push([27, 34], [27, -16]); bez([27, -16], [27, -30], [9, -36], [0, -43]); bez([0, -43], [-9, -36], [-27, -30], [-27, -16]); o.push([-27, 34]);
    return o;
  })();
  function castleFlagArms(h, ai) {
    var ar = armsOf(ai), edge = ar.tinct === '#2E2112' ? '#F6EBCB' : '#5E3A1A';
    var cp = function (pts, k, dv) { return 'M' + pts.map(function (q) { var t = flagPt(q[0] * k / 27, (37 - (q[1] * k + dv)) / 80); return t[0].toFixed(1) + ' ' + t[1].toFixed(1); }).join('L') + 'Z'; };
    var d = shapesOf(ar.charge).map(function (poly) { return cp(poly.map(function (q) { return [q[0], 5 + q[1]]; }), .8, -.5); }).join('');
    return '<path d="' + cp(HEATER, 1.04, 0) + '" fill="#F6EBCB" stroke="' + hsl(h, .55, .1) + '" stroke-opacity=".55" stroke-width="1" stroke-linejoin="round"/>'
      + '<path d="' + cp(HEATER, .86, -1.5) + '" fill="' + hsl(h, .5, .34) + '"/>'
      + '<path d="' + d + '" fill="' + ar.tinct + '" fill-rule="nonzero" stroke="' + edge + '" stroke-opacity=".7" stroke-width=".8" stroke-linejoin="round"/>';
  }
  function castleSVG(p, b, simple, h, ai) {
    var map = { bev0: p.bev[0], bev1: p.bev[1], bev2: p.bev[2], bev3: p.bev[3], wall0: p.wall[0], wall1: p.wall[1], wall2: p.wall[2], top: p.top, floor: p.floor,
      lt1: hsl(h, .5, .72), lt2: hsl(h, .5, .78), bar: hsl(h, .25, .55), flagEdge: hsl(h, .5, .3), ARMS: castleFlagArms(h, ai) };
    var body = (simple ? CASTLE_TPL_SIMPLE : CASTLE_TPL).replace(/@(\w+)@/g, function (m, k) { return map[k] || m; });
    return svgWrap([-200, -330, 700, 540], b, body);
  }


  // ---- versions petit format (≤ 12 px/d, zoom par défaut de la carte): formes plus grosses, contours francs, ombre raccourcie ----
  var SMALL_ZS = 0.55;                                  // l'ombre portée des figures n'est dessinée qu'à cette fraction de sa longueur
  function unitSmallSVG(p, b, h, fh, pv) {
    var fc = fh == null ? h : fh;
    var R = UNIT.R, wh = UNIT.T * K, F = FS, ZS = SMALL_ZS, f1 = function (v) { return v.toFixed(1); };
    var S = function (x, y, z) { return [F * x, F * y - KV * F * z]; }, SH = function (x, y, z) { return [F * x + SX * F * z * ZS, F * y + SY * F * z * ZS]; };
    var OUT = ' stroke="#2E1B0C" stroke-opacity=".8" stroke-width="12"';
    var sh = '<path d="' + hull(SH(0, 0, 0), 34 * F, SH(0, 0, 62), 24 * F) + '"/><path d="' + hull(SH(0, 0, 62), 24 * F, SH(0, 0, 86), 20 * F) + '"/>';
    var a = SH(40, 26, 0), bb = SH(40, 26, 118);
    sh += '<path d="M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(bb[0]) + ' ' + f1(bb[1]) + '" stroke="#14100A" stroke-width="' + f1(9 * F) + '" stroke-linecap="round" fill="none"/>';
    sh += '<path d="M' + KITE.map(function (q) { var t = SH(XC + q[0], YS + dep(q[0]), ZC + q[1]); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z"/>';
    var ty = -wh, o = '';
    o += '<g transform="translate(0 ' + ty.toFixed(2) + ')"><g transform="translate(' + (UNIT.T * SX).toFixed(2) + ' ' + (wh + UNIT.T * SY).toFixed(2) + ')"><g opacity="0.34" filter="url(#bu)" fill="#14100A">' + sh + '</g></g></g>';
    o += '<g opacity="0.34" filter="url(#bu)" fill="#14100A">' + capsule(R, UNIT.T) + '</g>';
    o += '<circle cx="0" cy="0" r="' + R + '" fill="' + p.base + '"/>';
    o += '<path d="M-' + R + ' ' + ty.toFixed(2) + ' V0 A' + R + ' ' + R + ' 0 0 0 ' + R + ' 0 V' + ty.toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 -' + R + ' ' + ty.toFixed(2) + 'Z" fill="url(#wl)"/>';
    o += '<g transform="translate(0 ' + ty.toFixed(2) + ')"><circle r="' + R + '" fill="url(#bev)"/><circle r="92" fill="' + p.top + '"/>';
    // figure: silhouette de bois cerclée de brun, bouclier peint plus grand, lance épaisse à fer clair
    var x0 = S(40, 26, 0), x1 = S(40, 26, 118);
    o += '<path d="M' + f1(x0[0]) + ' ' + f1(x0[1]) + 'L' + f1(x1[0]) + ' ' + f1(x1[1]) + '" stroke="#2E1B0C" stroke-width="' + f1(11 * F) + '" stroke-linecap="round"/>';
    o += '<path d="M' + f1(x0[0]) + ' ' + f1(x0[1]) + 'L' + f1(x1[0]) + ' ' + f1(x1[1]) + '" stroke="#C8935A" stroke-width="' + f1(6.5 * F) + '" stroke-linecap="round"/>';
    o += '<path d="M' + f1(x1[0]) + ' ' + f1(x1[1] - 34) + 'L' + f1(x1[0] - 20) + ' ' + f1(x1[1] + 2) + 'L' + f1(x1[0] + 20) + ' ' + f1(x1[1] + 2) + 'Z" fill="#F0CD98"' + OUT + ' stroke-linejoin="round"/>';
    if (pv != null) { var pd = pennon(S, 92, 58, 112);
      o += '<path d="' + pd + '" fill="' + hsl(pv, .75, .55) + '" stroke="#2E1B0C" stroke-width="22" stroke-linejoin="round"/><path d="' + pd + '" fill="' + hsl(pv, .75, .55) + '" stroke="#F6EBCB" stroke-width="7" stroke-linejoin="round"/>'; }
    var c0 = S(0, 0, 0), c62 = S(0, 0, 62), g1 = S(25, 0, 52), g2 = S(38, 26, 52);
    o += '<path d="' + hull(c0, 34 * F, c62, 24 * F) + '" fill="url(#wbody)"' + OUT + '/>';
    o += '<path d="' + hull(g1, 8.5 * F, g2, 7 * F) + '" fill="url(#wbody)"' + OUT + '/>';
    var hc = S(0, 0, 80), d = S(0, 0, 90);
    o += '<circle cx="' + f1(hc[0]) + '" cy="' + f1(hc[1]) + '" r="' + f1(17 * F) + '" fill="url(#whead)"' + OUT + '/>';
    o += '<circle cx="' + f1(d[0]) + '" cy="' + f1(d[1]) + '" r="' + f1(21 * F) + '" fill="' + hsl(fc, .55, .5) + '"' + OUT + '/>';
    var kq = function (dz, k) { return 'M' + KITE.map(function (q) { var t = S(XC + q[0] * k, YS + dep(q[0] * k), ZC + dz + q[1] * k); return f1(t[0]) + ' ' + f1(t[1]); }).join('L') + 'Z'; };
    o += '<path d="' + kq(0, 1.0) + '" fill="#C8935A"' + OUT + ' stroke-linejoin="round"/>';
    o += '<path d="' + kq(1, .8) + '" fill="' + hsl(fc, .75, .55) + '" stroke="' + hsl(fc, .6, .22) + '" stroke-width="10" stroke-linejoin="round"/>';
    o += '</g>';
    var defs = '<defs>' + defsCommon(p, true) + woodDefs(h, fh) + '</defs>';
    return svgWrap([-128, -178, 372, 296], b, defs + o);
  }

  function castleSmallSVG(p, b, h, ai) {
    var Z = function (z) { return -K * z; }, f1 = function (v) { return v.toFixed(1); };
    var zs = function (x, y, z) { return [x + SX * z, y + SY * z]; };
    var OUT = ' stroke="' + hsl(h, .55, .1) + '" stroke-opacity=".75" stroke-width="9"';
    var wallTop = Z(155), floorY = Z(55), keepTop = Z(250), keepC = [0, Z(250)];
    var sh = '<path d="' + hull([0, 0], 150, zs(0, 0, 155), 150) + '"/><path d="' + hull(zs(0, 0, 55), 56, zs(0, 0, 250), 56) + '"/>';
    var m0 = zs(0, 0, 250), m1 = zs(0, 0, 250 + 104 * SMALL_ZS / K * K);
    sh += '<path d="M' + f1(m0[0]) + ' ' + f1(m0[1]) + 'L' + f1(m1[0]) + ' ' + f1(m1[1]) + '" stroke="#14100A" stroke-width="14" stroke-linecap="round" fill="none"/>';
    var o = '<g opacity="0.34" filter="url(#bs)" fill="#14100A">' + sh + '</g>';
    o += '<circle cx="0" cy="0" r="150" fill="' + p.base + '"/>';
    o += '<path d="M-150 ' + f1(wallTop) + ' V0 A150 150 0 0 0 150 0 V' + f1(wallTop) + ' A150 150 0 0 1 -150 ' + f1(wallTop) + 'Z" fill="url(#wl)"/>';
    o += '<circle cx="0" cy="' + f1(wallTop) + '" r="150" fill="url(#bev)"/><circle cx="0" cy="' + f1(wallTop) + '" r="140" fill="' + p.top + '"/>';
    for (var k = 0; k < 8; k++) {            // créneaux: 8 brèches à 22,5° + 45°·k
      o += '<g transform="translate(0 ' + f1(wallTop) + ') rotate(' + (22.5 + 45 * k) + ')"><rect x="112" y="-27" width="40" height="54" fill="' + p.floorSh + '" opacity=".85"/></g>';
    }
    o += '<clipPath id="ch"><circle cx="0" cy="' + f1(wallTop) + '" r="114"/></clipPath>';
    o += '<g clip-path="url(#ch)"><circle cx="0" cy="' + f1(wallTop) + '" r="114" fill="' + p.floorSh + '"/><circle cx="0" cy="' + f1(floorY) + '" r="114" fill="' + p.floor + '"/></g>';
    o += '<circle cx="0" cy="' + f1(wallTop) + '" r="114" fill="none"' + OUT + '/>';
    o += '<path d="' + hull([0, floorY], 56, keepC, 56) + '" fill="url(#wl)"' + OUT + '/>';
    o += '<circle cx="0" cy="' + f1(keepTop) + '" r="56" fill="' + p.top + '"' + OUT + '/><circle cx="0" cy="' + f1(keepTop) + '" r="30" fill="' + p.floor + '"/>';
    o += '<path d="M-32 150 V130 A32 32 0 0 1 32 130 V150Z" fill="#0B1428"' + OUT + '/>';
    var mt = keepTop - 104 - 28;
    o += '<path d="M0 ' + f1(keepTop) + 'V' + f1(mt) + '" stroke="#2A1D0E" stroke-width="15" stroke-linecap="round"/>';
    var fc = function (pts, cx, ytop, k, sc, dv) { return 'M' + pts.map(function (q) { return f1(cx + q[0] * sc * k) + ' ' + f1(ytop + (37 - (q[1] * sc + dv)) * k); }).join('L') + 'Z'; };
    o += '<path d="M8 ' + f1(mt - 4) + 'L130 ' + f1(mt + 8) + 'L108 ' + f1(mt + 60) + 'L130 ' + f1(mt + 114) + 'L8 ' + f1(mt + 108) + 'Z" fill="' + hsl(h, .5, .62) + '" stroke="' + hsl(h, .5, .26) + '" stroke-width="9" stroke-linejoin="round"/>';
    var ar = armsOf(ai), edge = ar.tinct === '#2E2112' ? '#F6EBCB' : '#5E3A1A', kk = .85, ytop = mt + 6, cx = 83;
    o += '<path d="' + fc(HEATER, cx, ytop, kk, 1.04, 0) + '" fill="#F6EBCB" stroke="' + hsl(h, .55, .1) + '" stroke-opacity=".6" stroke-width="5" stroke-linejoin="round"/>';
    o += '<path d="' + fc(HEATER, cx, ytop, kk, .86, -1.5) + '" fill="' + hsl(h, .5, .34) + '"/>';
    o += '<path d="' + shapesOf(ar.charge).map(function (poly) { return fc(poly.map(function (q) { return [q[0], 5 + q[1]]; }), cx, ytop, kk, .8, -.5); }).join('') + '" fill="' + ar.tinct + '" fill-rule="nonzero" stroke="' + edge + '" stroke-opacity=".7" stroke-width="2" stroke-linejoin="round"/>';
    return svgWrap([-200, -330, 700, 540], b, '<defs>' + defsCommon(p, true) + '</defs>' + o);
  }

  var cache = new Map(), MAXC = 600;
  function bucketFor(sd) { for (var i = 0; i < BUCKETS.length; i++) if (BUCKETS[i] * 1.15 >= sd) return BUCKETS[i]; return BUCKETS[BUCKETS.length - 1]; }
  var Pieces = {
    arms: armsOf,   // {name, charge, tinct} du royaume de rang i
    shapes: function (i) { return shapesOf(armsOf(i).charge); },   // charge polygons (±21, y up), fill non-zero
    /** Écu à plat pour les interfaces (étiquette du joueur, listes): champ à la teinte du royaume, charge de ses armoiries. */
    armsSVG: function (i, hue, px) {
      var ar = armsOf(i), pts = KITE.map(function (q) { return (q[0] * .8).toFixed(1) + ',' + (-q[1] * .8 + 2).toFixed(1); }).join(' ');
      var d = shapesOf(ar.charge).map(function (poly) { return 'M' + poly.map(function (q) { return (q[0] * .8).toFixed(1) + ' ' + (-(q[1] + 3) * .8 + 2).toFixed(1); }).join('L') + 'Z'; }).join('');
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + (px * 1.15).toFixed(0) + '" viewBox="-46 -40 92 106"><polygon points="' + pts + '" fill="' + hsl(hue, .55, .5) + '" stroke="#2E2112" stroke-width="4" stroke-linejoin="round"/><path d="' + d + '" fill="' + ar.tinct + '" fill-rule="nonzero" stroke="' + (ar.tinct === '#2E2112' ? '#F6EBCB' : '#5E3A1A') + '" stroke-opacity=".7" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    },
    UNIT_D: 1, CASTLE_D: 1.5, UNIT_LIFT: UNIT.T * K / 200, CASTLE_LIFT: 155 * K / 200,   // hauteur du dessus au-dessus du sol, en d
    onReady: null,
    get: function (kind, hue, sd, fh, ai, pv) {   // pv = hue of the vassal whose army this is, when it is levied: a pennon on the spear
      if (kind === 'castle' || fh == null || Math.abs(fh - hue) < .05) fh = null;      // fh = teinte du pavillon porté, si différent du joueur
      var b = bucketFor(sd), key = kind + '|' + Math.round(hue * 10) + '|' + b + (fh == null ? '' : '|f' + Math.round(fh * 10)) + (kind === 'castle' || ai == null ? '' : '|a' + ai) + (pv == null ? '' : '|p' + Math.round(pv * 10)), e = cache.get(key);
      if (e && e.cv) { e.t = Date.now(); return { cv: e.cv, ox: e.ox, oy: e.oy, f: sd / b }; }
      if (e) return null;                                   // déjà en préparation
      e = { cv: null, t: Date.now() }; cache.set(key, e);
      if (cache.size > MAXC) { var ks = Array.from(cache.keys()); for (var i = 0; i < ks.length / 2; i++) cache.delete(ks[i]); }
      var simple = b <= SIMPLE_MAX, pl = palette(hue), sp = kind === 'castle' ? (simple ? castleSmallSVG(pl, b, hue, ai) : castleSVG(pl, b, false, hue, ai)) : (simple ? unitSmallSVG(pl, b, hue, fh, pv) : unitSVG(pl, b, false, hue, fh, ai, pv));
      var img = new Image();
      img.onload = function () { var cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h; cv.getContext('2d').drawImage(img, 0, 0, sp.w, sp.h); e.cv = cv; e.ox = sp.ox; e.oy = sp.oy; if (Pieces.onReady) Pieces.onReady(); };
      img.onerror = function () { cache.delete(key); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sp.svg);
      return null;
    },
    svg: function (kind, hue, b, fh, ai) { var simple = b <= SIMPLE_MAX, pl = palette(hue); return (kind === 'castle' ? (simple ? castleSmallSVG(pl, b, hue, ai) : castleSVG(pl, b, false, hue, ai)) : (simple ? unitSmallSVG(pl, b, hue, fh) : unitSVG(pl, b, false, hue, fh, ai))).svg; }   // pour les tests
  };
  window.Pieces = Pieces;
})();
