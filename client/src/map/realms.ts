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
