// Bord frangé d'une feuille de parchemin (repris de l'ancienne page, doc 25 §3):
// houle lente + ondulation + dents fines + rares entailles, 7 px de marge intérieure.
// Renvoie un chemin SVG fermé pour une feuille de w × h px; même graine = même bord.

export function rng(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (v: number) => v.toFixed(1);

export function deckle(w: number, h: number, seed = 7): string {
  if (!(w > 20 && h > 20)) return '';
  const r = rng(seed), pts: [number, number][] = [], st = 2.4, base = 7;
  const ph = [[1, 2.3, 4.1], [2, 0.7, 5.2], [3, 3.1, 1.4], [4, 5.0, 2.2]];
  const len = [w, h, w, h];
  const nicks: Record<number, [number, number, number][]> = {};
  for (let s = 1; s <= 4; s++) {
    nicks[s] = [];
    for (let k = 0; k < Math.max(5, len[s - 1] / 100); k++) nicks[s].push([r() * len[s - 1], 3 + r() * 5, 4 + r() * 10]);
  }
  const lf = (t: number, s: number) => {
    const p = ph[s - 1];
    let v = Math.sin(t * 0.021 + p[1]) * 3.2 + Math.sin(t * 0.0065 + p[2]) * 3.4 + Math.sin(t * 0.055 + p[1] * 2) * 1.4 + Math.sin(t * 0.16 + p[2] * 3) * 0.5;
    for (const n of nicks[s]) { const u = (t - n[0]) / n[2]; if (Math.abs(u) < 1) v -= n[1] * (1 - Math.abs(u)) * (1 - Math.abs(u)); }
    return v;
  };
  const side = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, s: number) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.floor(L / st);
    for (let i = 0; i < n; i++) {
      const t = i / n, o = lf(i * st, s) + (r() - 0.5) * 1.6 + base;
      pts.push([ax + (bx - ax) * t + nx * o, ay + (by - ay) * t + ny * o]);
    }
  };
  side(0, 0, w, 0, 0, 1, 1); side(w, 0, w, h, -1, 0, 2); side(w, h, 0, h, 0, -1, 3); side(0, h, 0, 0, 1, 0, 4);
  return 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
}
