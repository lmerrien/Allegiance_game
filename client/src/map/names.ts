// Province names on the map, as in Sandbox 2 (and the CK3 map): widely spaced capitals laid along the long axis of the
// province, following its bend, in the owner's colour darkened a little. They live in map units, so they grow with the zoom;
// a name fades in once its letters are big enough to read and is not drawn below that.
// All lengths here are in d (the army diameter); the province grid has 8 cells per d.

export const NAME_FONT = '"Spectral", Georgia, "Times New Roman", serif';
const SP = 0.34;                // letter spacing, as a share of the font size
const CAP = 1.2;                // largest letters, in d
const MIN = 0.19;               // a province too small for letters this big gets no name
const FADE = [7, 11];           // screen size of the letters (px) between which a name fades in

interface Geo { cx: number; cy: number; th: number; u0: number; u1: number; c: number[]; thick: number }
export interface Glyph { ch: string; x: number; y: number; a: number }
export interface Label { pid: string; owner: string; fs: number; glyphs: Glyph[]; box: [number, number, number, number] }

/** Centre, main axis and fitted centre line (v = c0 + c1 u + c2 u²) of every province, from the province grid. */
function geometry(grid: Int16Array, gw: number): Map<number, Geo> {
  const acc = new Map<number, { n: number; sx: number; sy: number; xs: number[]; ys: number[] }>();
  for (let c = 0; c < grid.length; c++) {
    const p = grid[c]; if (p <= 0) continue;
    let a = acc.get(p); if (!a) { a = { n: 0, sx: 0, sy: 0, xs: [], ys: [] }; acc.set(p, a); }
    const x = (c % gw + 0.5) / 8, y = (Math.floor(c / gw) + 0.5) / 8;
    a.n++; a.sx += x; a.sy += y; a.xs.push(x); a.ys.push(y);
  }
  const out = new Map<number, Geo>();
  for (const [p, a] of acc) {
    if (a.n < 12) continue;
    const cx = a.sx / a.n, cy = a.sy / a.n; let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < a.n; i++) { const dx = a.xs[i] - cx, dy = a.ys[i] - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (th > Math.PI / 2) th -= Math.PI; if (th <= -Math.PI / 2) th += Math.PI;   // keep the text upright
    const co = Math.cos(th), si = Math.sin(th), us = new Float64Array(a.n), vs = new Float64Array(a.n);
    for (let i = 0; i < a.n; i++) { const ex = a.xs[i] - cx, ey = a.ys[i] - cy; us[i] = ex * co + ey * si; vs[i] = -ex * si + ey * co; }
    const sorted = Float64Array.from(us).sort(), u0 = sorted[Math.floor(a.n * 0.03)], u1 = sorted[Math.floor(a.n * 0.97)];
    const BIN = 0.5, nb = Math.max(1, Math.ceil((u1 - u0) / BIN)), sum = new Float64Array(nb), cnt = new Float64Array(nb);
    for (let i = 0; i < a.n; i++) { if (us[i] < u0 || us[i] > u1) continue; const b = Math.min(nb - 1, Math.floor((us[i] - u0) / BIN)); sum[b] += vs[i]; cnt[b]++; }
    // least squares fit of v = c0 + c1 u + c2 u², each bin weighted by its cell count
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Y = [0, 0, 0];
    for (let b = 0; b < nb; b++) {
      if (cnt[b] < 3) continue; const w = cnt[b], u = u0 + (b + 0.5) * BIN, v = sum[b] / cnt[b], P = [1, u, u * u];
      for (let r = 0; r < 3; r++) { Y[r] += w * P[r] * v; for (let q = 0; q < 3; q++) M[r][q] += w * P[r] * P[q]; }
    }
    let c = [0, 0, 0];
    const A = M.map((row, r) => row.concat([Y[r]])); let solved = true;
    for (let q = 0; q < 3 && solved; q++) {
      let pv = q; for (let r = q + 1; r < 3; r++) if (Math.abs(A[r][q]) > Math.abs(A[pv][q])) pv = r;
      [A[q], A[pv]] = [A[pv], A[q]]; if (Math.abs(A[q][q]) < 1e-9) { solved = false; break; }
      for (let r = 0; r < 3; r++) { if (r === q) continue; const f = A[r][q] / A[q][q]; for (let k = q; k < 4; k++) A[r][k] -= f * A[q][k]; }
    }
    if (solved) c = [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
    const L = u1 - u0; c[2] = Math.max(-0.5 / (L + 0.03), Math.min(0.5 / (L + 0.03), c[2]));   // keep the bend gentle
    out.set(p, { cx, cy, th, u0, u1, c, thick: a.n / 64 / Math.max(0.03, L) });
  }
  return out;
}

let measurer: CanvasRenderingContext2D | null = null;
function widths(txt: string): number[] {          // letter widths for a font of 1 (measured at 100 px)
  if (!measurer) measurer = document.createElement('canvas').getContext('2d')!;
  measurer.font = '600 100px ' + NAME_FONT;
  return [...txt].map((ch) => measurer!.measureText(ch).width / 100);
}

/**
 * Where every letter of every province name goes, in d. The name keeps clear of the province's own building
 * (castle or garrison, drawn standing up: its body is a little above its foot).
 */
export function layoutNames(grid: Int16Array, gw: number, provinces: Record<string, any>, buildingAt: (id: number) => { x: number; y: number } | null): Label[] {
  const geo = geometry(grid, gw), out: Label[] = [];
  const inside = (p: number, x: number, y: number) => { const gx = Math.floor(x * 8), gy = Math.floor(y * 8); return gx >= 0 && gy >= 0 && gx < gw && gy < gw && grid[gy * gw + gx] === p; };
  for (const [p, g] of geo) {
    const P = provinces[String(p)]; if (!P || !P.name) continue;
    const txt = String(P.name).toUpperCase(), chars = [...txt], n = chars.length, len = (g.u1 - g.u0) * 0.84, unit = widths(txt);
    const cu = Math.cos(g.th), su = Math.sin(g.th), b = buildingAt(P.building), body = b ? { x: b.x, y: b.y - 0.35 } : null;
    // Letters along the fitted line moved sideways by `shift`; null if a letter would leave the province or sit on the building.
    const place = (fs: number, shift: number) => {
      const wd = unit.map((w) => w * fs); let tot = fs * SP * (n - 1); for (const w of wd) tot += w;
      const vAt = (x: number) => g.c[0] + shift + g.c[1] * x + g.c[2] * x * x, slope = (x: number) => g.c[1] + 2 * g.c[2] * x;
      const clear = 1.9 + fs * 0.5, glyphs: Glyph[] = []; let u = (g.u0 + g.u1) / 2 - tot / 2;
      for (let i = 0; i < n; i++) {
        const um = u + wd[i] / 2, sl = slope(um), v = vAt(um), x = g.cx + um * cu - v * su, y = g.cy + um * su + v * cu;
        if (chars[i] !== ' ') {
          if (!inside(p, x, y) || (body && Math.hypot(x - body.x, y - body.y) < clear)) return null;
          glyphs.push({ ch: chars[i], x, y, a: g.th + Math.atan(sl) });
        }
        u += (wd[i] + fs * SP) / Math.sqrt(1 + sl * sl);
      }
      return glyphs;
    };
    // The building's side of the line: the name goes to the other side first, as far as it must to clear it.
    let side = 1;
    if (body) { const bx = body.x - g.cx, by = body.y - g.cy, bu = bx * cu + by * su, bv = -bx * su + by * cu; side = bv >= g.c[0] + g.c[1] * bu + g.c[2] * bu * bu ? -1 : 1; }
    // Biggest letters first; for each size, the line as fitted, then moved further and further aside.
    let fs = Math.min(len / (n * (0.66 + SP)), g.thick * 0.5, CAP), glyphs: Glyph[] | null = null;
    for (; fs >= MIN; fs *= 0.88) {
      for (const sh of [0, 0.35, 0.7, 1.05, 1.4, 1.8, 2.2, 2.6]) { glyphs = sh ? place(fs, side * sh) || place(fs, -side * sh) : place(fs, 0); if (glyphs) break; }
      if (glyphs) break;
    }
    if (!glyphs) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const q of glyphs) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    out.push({ pid: String(p), owner: P.owner, fs, glyphs, box: [x0 - fs, y0 - fs, x1 + fs, y1 + fs] });
  }
  return out;
}

/** Draws the names on a canvas set to CSS pixels. view: s px per d, (x, y) the world point at the top left. */
export function drawNames(ctx: CanvasRenderingContext2D, labels: Label[], view: { s: number; x: number; y: number }, cw: number, ch: number, colour: (owner: string) => string) {
  const s = view.s;
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const L of labels) {
    const px = L.fs * s, fade = Math.max(0, Math.min(1, (px - FADE[0]) / (FADE[1] - FADE[0]))); if (!fade) continue;
    const bx0 = (L.box[0] - view.x) * s, by0 = (L.box[1] - view.y) * s, bx1 = (L.box[2] - view.x) * s, by1 = (L.box[3] - view.y) * s;
    if (bx1 < 0 || by1 < 0 || bx0 > cw || by0 > ch) continue;
    ctx.font = `600 ${px.toFixed(2)}px ${NAME_FONT}`;
    ctx.fillStyle = colour(L.owner); ctx.strokeStyle = 'rgba(246,245,241,.55)'; ctx.lineWidth = Math.max(1, px * 0.1);
    ctx.globalAlpha = 0.9 * fade;
    for (const g of L.glyphs) {
      ctx.save(); ctx.translate((g.x - view.x) * s, (g.y - view.y) * s); ctx.rotate(g.a);
      ctx.strokeText(g.ch, 0, 0); ctx.fillText(g.ch, 0, 0); ctx.restore();
    }
  }
  ctx.restore();
}
