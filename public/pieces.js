// Pièces de jeu (spec doc 24): pion d'armée (1 d) et pion de château (1,5 d), vue oblique à 70°, lumière du sud-ouest, ombres vers le nord-est.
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

  function unitSVG(p, b, simple) {
    var R = UNIT.R, wh = UNIT.T * K, ty = -wh;
    var s = '<defs>' + defsCommon(p, simple) + '<path id="hm" d="' + HELM + '"/></defs>';
    s += '<g opacity="0.34" filter="url(#bs)" fill="#14100A">' + capsule(R, UNIT.T) + '</g>';
    s += '<circle cx="4.5" cy="-4.5" r="' + R + '" fill="#14100A" opacity="0.6" filter="url(#bc)"/>';
    s += '<circle cx="0" cy="0" r="' + R + '" fill="' + p.base + '"/>';
    s += '<path d="M-' + R + ' ' + ty.toFixed(2) + ' V0 A' + R + ' ' + R + ' 0 0 0 ' + R + ' 0 V' + ty.toFixed(2) + ' A' + R + ' ' + R + ' 0 0 1 -' + R + ' ' + ty.toFixed(2) + 'Z" fill="url(#wl)"/>';
    s += '<g transform="translate(0 ' + ty.toFixed(2) + ')">';
    s += '<circle r="' + R + '" fill="url(#bev)"/><circle r="94" fill="' + p.top + '"/>';
    if (!simple) s += '<clipPath id="tc"><circle r="94"/></clipPath><g clip-path="url(#tc)"><rect x="-110" y="-110" width="220" height="220" filter="url(#grain)" opacity="0.4" transform="rotate(-14)"/></g>';
    if (!simple) s += '<use href="#hm" transform="translate(1.6 -1.6) scale(1.167)" fill="' + p.lip + '" opacity="0.7"/>';
    s += '<use href="#hm" transform="scale(1.167)" fill="' + p.helm + '"/>';
    if (!simple) s += '<circle r="94" fill="url(#spec)"/>';
    s += '<circle r="82.6" fill="none" stroke="url(#gold)" stroke-width="4"/>';
    if (!simple) s += '<circle r="84.4" fill="none" stroke="#FFF0B8" stroke-width="0.8" opacity="0.8"/><circle r="80.8" fill="none" stroke="#5E4012" stroke-width="0.8" opacity="0.8"/>';
    s += '</g>';
    return svgWrap([-128, -158, 292, 276], b, s);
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
      var simple = b <= SIMPLE_MAX, sp = kind === 'castle' ? castleSVG(palette(hue), b, simple) : unitSVG(palette(hue), b, simple);
      var img = new Image();
      img.onload = function () { var cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h; cv.getContext('2d').drawImage(img, 0, 0, sp.w, sp.h); e.cv = cv; e.ox = sp.ox; e.oy = sp.oy; if (Pieces.onReady) Pieces.onReady(); };
      img.onerror = function () { cache.delete(key); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sp.svg);
      return null;
    },
    svg: function (kind, hue, b) { var simple = b <= SIMPLE_MAX; return (kind === 'castle' ? castleSVG(palette(hue), b, simple) : unitSVG(palette(hue), b, simple)).svg; }   // pour les tests
  };
  window.Pieces = Pieces;
})();
