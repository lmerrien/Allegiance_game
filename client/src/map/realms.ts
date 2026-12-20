// Contours des royaumes, recalculés à partir de la grille de propriétaires `land` (RLE, 8 cellules par d) de /api/state.
// Repris de l'ancienne page: arêtes de cellules entre propriétaires, chaînées en anneaux, coins gardés, lissage de Chaikin.

export function unrle(a: number[], n: number): Int8Array {
  const out = new Int8Array(n); let k = 0;
  for (let i = 0; i < a.length; i += 2) for (let j = 0; j < a[i + 1]; j++) out[k++] = a[i];
  return out;
}

type Pt = [number, number];

function chaikin(r: Pt[], n: number): Pt[] {
  while (n-- > 0) {
    const o: Pt[] = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    r = o;
  }
  return r;
}

/** Anneaux (en d) de chaque royaume v = 1..nR. */
export function realmRings(land: Int8Array, GW: number, GH: number, nR: number): Pt[][][] {
  const W1 = GW + 1, maps: Map<number, number[]>[] = [];
  for (let v = 0; v <= nR; v++) maps.push(new Map());
  const add = (v: number, x0: number, y0: number, x1: number, y1: number) => {
    const m = maps[v], k = y0 * W1 + x0; let l = m.get(k); if (!l) { l = []; m.set(k, l); } l.push(y1 * W1 + x1);
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const v = land[j * GW + i]; if (v < 1) continue;
    if (j === 0 || land[(j - 1) * GW + i] !== v) add(v, i, j, i + 1, j);
    if (i === GW - 1 || land[j * GW + i + 1] !== v) add(v, i + 1, j, i + 1, j + 1);
    if (j === GH - 1 || land[(j + 1) * GW + i] !== v) add(v, i + 1, j + 1, i, j + 1);
    if (i === 0 || land[j * GW + i - 1] !== v) add(v, i, j + 1, i, j);
  }
  const out: Pt[][][] = [];
  for (let v = 1; v <= nR; v++) {
    const m = maps[v], rings: Pt[][] = [];
    while (m.size) {
      const k0 = m.keys().next().value as number; let k = k0; const ring: Pt[] = [];
      for (let guard = 0; guard < 400000; guard++) {
        ring.push([k % W1, Math.floor(k / W1)]);
        const nx = m.get(k); if (!nx) break;
        const n = nx.pop()!; if (!nx.length) m.delete(k); k = n; if (k === k0) break;
      }
      if (ring.length < 4) continue;
      const s: Pt[] = [];
      for (let q = 0; q < ring.length; q++) {
        const a = ring[(q + ring.length - 1) % ring.length], b = ring[q], c = ring[(q + 1) % ring.length];
        if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) s.push(b);
      }
      rings.push(chaikin(s, 2).map((p) => [p[0] / 8, p[1] / 8] as Pt));
    }
    out[v] = rings;
  }
  return out;
}

export function ringsToPath(rings: Pt[][]): Path2D {
  const p = new Path2D();
  for (const r of rings) { r.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); }
  return p;
}

/** Nombre de cellules (1/64 d²) par royaume, pour le trésor. */
export function landCounts(land: Int8Array, nR: number): number[] {
  const c = new Array(nR + 1).fill(0);
  for (let i = 0; i < land.length; i++) { const v = land[i]; if (v > 0) c[v]++; }
  return c;
}

// ---------- rendu « aquarelle » du Sandbox 2: lavis plus dense vers les bords, contours lissés, le tout rogné à la côte ----------

/** Côte (anneaux [x,y] en d) en courbe lisse passant par les milieux des segments, comme smoothPoly du Sandbox 2. */
export function coastPath(coast: number[][][]): Path2D {
  const p = new Path2D();
  for (const l of coast) {
    const n = l.length; if (n < 3) continue;
    const P = (i: number) => l[(i + n) % n];
    const a0 = P(0), a1 = P(1);
    p.moveTo((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2);
    for (let i = 1; i <= n; i++) { const a = P(i), b = P(i + 1); p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    p.closePath();
  }
  return p;
}

/** Lavis: une image GW×GH, la couleur de chaque royaume plus dense près de ses bords (couleurs [r,g,b] par rang 1..nR). */
export function realmWash(land: Int8Array, GW: number, rgb: number[][]): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = GW; cv.height = GW;
  const cx = cv.getContext('2d')!, img = cx.createImageData(GW, GW), px = img.data, n = GW * GW, e = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    const v = land[c]; if (v <= 0) continue;
    const x = c % GW, y = (c - x) / GW;
    e[c] = (x === 0 || y === 0 || x === GW - 1 || y === GW - 1 || land[c - 1] !== v || land[c + 1] !== v || land[c - GW] !== v || land[c + GW] !== v) ? 1 : 9;
  }
  for (let pass = 2; pass <= 4; pass++) for (let c = GW; c < n - GW; c++) {
    if (e[c] !== 9) continue;
    if (e[c - 1] === pass - 1 || e[c + 1] === pass - 1 || e[c - GW] === pass - 1 || e[c + GW] === pass - 1) e[c] = pass;
  }
  const AL = [0, .56, .46, .38, .32];
  for (let c = 0; c < n; c++) {
    const v = land[c]; if (v <= 0) continue;
    const col = rgb[v - 1] || [128, 128, 128], al = (e[c] <= 4 ? AL[e[c]] : .27);
    px[4 * c] = col[0]; px[4 * c + 1] = col[1]; px[4 * c + 2] = col[2]; px[4 * c + 3] = Math.round(al * 255);
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

function blurBox(f: Float32Array, w: number, x0: number, x1: number, y0: number, y1: number) {
  const t = new Float32Array(f.length);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; t[i] = (f[i - 1] + f[i] + f[i + 1]) / 3; }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x; f[i] = (t[i - w] + t[i] + t[i + w]) / 3; }
}

/** Contour lissé de chaque royaume (marching squares sur un masque adouci), en d. */
export function borderPaths(land: Int8Array, GW: number, nR: number): Path2D[] {
  const out: Path2D[] = [], bb: number[][] = [];
  for (let v = 0; v <= nR; v++) bb.push([GW, -1, GW, -1]);
  for (let c = 0; c < land.length; c++) {
    const v = land[c]; if (v < 1) continue;
    const x = c % GW, y = (c - x) / GW, b = bb[v];
    if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y;
  }
  const f = new Float32Array(GW * GW), K = 1 / 8;
  const lerp = (a: number, b: number) => (0.5 - a) / (b - a);
  for (let v = 1; v <= nR; v++) {
    const p = new Path2D(); out[v] = p;
    let [x0, x1, y0, y1] = bb[v]; if (x1 < 0) continue;
    x0 = Math.max(1, x0 - 4); y0 = Math.max(1, y0 - 4); x1 = Math.min(GW - 2, x1 + 4); y1 = Math.min(GW - 2, y1 + 4);
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) f[y * GW + x] = land[y * GW + x] === v ? 1 : 0;
    blurBox(f, GW, x0, x1, y0, y1); blurBox(f, GW, x0, x1, y0, y1);
    const seg = (a: number[], b: number[]) => { p.moveTo(a[0] * K, a[1] * K); p.lineTo(b[0] * K, b[1] * K); };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * GW + x, a = f[i], b = f[i + 1], d2 = f[i + GW + 1], e = f[i + GW];
      const k = (a > .5 ? 8 : 0) | (b > .5 ? 4 : 0) | (d2 > .5 ? 2 : 0) | (e > .5 ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const qx = x + .5, qy = y + .5;
      const T = [qx + lerp(a, b), qy], R = [qx + 1, qy + lerp(b, d2)], B = [qx + lerp(e, d2), qy + 1], L = [qx, qy + lerp(a, e)];
      switch (k) {
        case 1: case 14: seg(L, B); break;
        case 2: case 13: seg(B, R); break;
        case 3: case 12: seg(L, R); break;
        case 4: case 11: seg(T, R); break;
        case 6: case 9: seg(T, B); break;
        case 7: case 8: seg(L, T); break;
        case 5: seg(L, T); seg(B, R); break;
        case 10: seg(T, R); seg(L, B); break;
      }
    }
  }
  return out;
}

/** Lines between two provinces of the same realm: the edges of the province grid, chained and smoothed (Chaikin), in d. ownerOf[p] = realm index of province p, or -1. */
export function provinceLines(prov: Int16Array, ownerOf: Int16Array, GW: number): Path2D {
  const V = GW + 1, adj = new Map<number, number[]>();
  const link = (a: number, b: number) => { (adj.get(a) || adj.set(a, []).get(a)!).push(b); (adj.get(b) || adj.set(b, []).get(b)!).push(a); };
  for (let y = 0; y < GW; y++) for (let x = 0; x < GW; x++) {
    const c = y * GW + x, p = prov[c]; if (p <= 0) continue;
    const o = ownerOf[p]; if (o < 0) continue;
    if (x + 1 < GW) { const q = prov[c + 1]; if (q > 0 && q !== p && ownerOf[q] === o) link(y * V + x + 1, (y + 1) * V + x + 1); }
    if (y + 1 < GW) { const q = prov[c + GW]; if (q > 0 && q !== p && ownerOf[q] === o) link((y + 1) * V + x, (y + 1) * V + x + 1); }
  }
  const out = new Path2D(), used = new Set<number>(), K = 1 / 8;
  const ek = (a: number, b: number) => (a < b ? a * V * V + b : b * V * V + a);
  const pt = (v: number): [number, number] => [v % V, Math.floor(v / V)];
  const chaikin = (pts: [number, number][], closed: boolean) => {
    for (let it = 0; it < 2; it++) {
      const n = pts.length, r: [number, number][] = closed ? [] : [pts[0]];
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        r.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
      }
      if (!closed) r.push(pts[n - 1]);
      pts = r;
    }
    return pts;
  };
  const walk = (start: number, first: number) => {
    const chain = [start]; let prev = start, cur = first; used.add(ek(start, first));
    for (;;) {
      chain.push(cur);
      const nb = adj.get(cur)!; if (nb.length !== 2) break;
      const nx = nb[0] === prev ? nb[1] : nb[0]; if (used.has(ek(cur, nx))) break;
      used.add(ek(cur, nx)); prev = cur; cur = nx;
    }
    const closed = chain.length > 3 && chain[0] === chain[chain.length - 1];
    let raw = (closed ? chain.slice(0, -1) : chain).map(pt);
    for (let it = 0; it < 8; it++) {                       // relax the staircase of the grid, ends held fixed
      const n = raw.length, nx: [number, number][] = raw.map((q) => [q[0], q[1]]);
      for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
        const a = raw[(i + n - 1) % n], c = raw[(i + 1) % n];
        nx[i] = [(a[0] + 2 * raw[i][0] + c[0]) / 4, (a[1] + 2 * raw[i][1] + c[1]) / 4];
      }
      raw = nx;
    }
    const pts = chaikin(raw, closed);
    pts.forEach((q, i) => (i ? out.lineTo(q[0] * K, q[1] * K) : out.moveTo(q[0] * K, q[1] * K)));
    if (closed) out.closePath();
  };
  for (const [v, nb] of adj) if (nb.length !== 2) for (const w of nb) if (!used.has(ek(v, w))) walk(v, w);
  for (const [v, nb] of adj) for (const w of nb) if (!used.has(ek(v, w))) walk(v, w);
  return out;
}
