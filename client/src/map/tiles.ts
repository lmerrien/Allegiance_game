// Fond de carte: pyramide de tuiles WebP cuites (public/map/{niveau}/{col}_{ligne}.webp + manifest.json, docs 25–26).
// Niveau L = L px par d; tuile (i,j) = pixels [i·512,(i+1)·512) × [j·512,(j+1)·512) de l'image (300·L)².

export interface Manifest { size_d: number; tile: number; levels: number[]; version: string }

export class TileStore {
  man: Manifest | null = null;
  private tiles = new Map<string, { img: HTMLImageElement; use: number; L: number }>();
  private frame = 0;

  /** maxTiles: tuiles fines gardées en mémoire (une tuile décodée ≈ 1 Mo). keepLevels: niveaux grossiers toujours chargés. */
  constructor(private onLoad: () => void, private maxTiles = 120, private keepLevels = 1) {}

  async load(): Promise<void> {
    const r = await fetch('/map/manifest.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('manifest');
    const m = await r.json();
    this.man = {
      size_d: m.size_d || 300, tile: m.tile || 512, version: m.version || '',
      levels: m.levels.map((l: any) => l.px_per_d).sort((a: number, b: number) => a - b),
    };
    for (let k = 0; k < this.keepLevels; k++) {
      const L = this.man.levels[k]; if (!L) continue;
      const n = Math.ceil((this.man.size_d * L) / this.man.tile);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.get(L, i, j);
    }
  }

  private get(L: number, i: number, j: number): HTMLImageElement {
    const k = L + '/' + i + '_' + j, t = this.tiles.get(k);
    if (t) { t.use = this.frame; return t.img; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => this.onLoad();
    img.onerror = () => this.tiles.delete(k);
    img.src = '/map/' + L + '/' + i + '_' + j + '.webp' + (this.man!.version ? '?v=' + this.man!.version : '');
    this.tiles.set(k, { img, use: this.frame, L });
    if (this.tiles.size > this.maxTiles) {
      const keepL = this.man!.levels[this.keepLevels - 1] ?? 0;
      const old = [...this.tiles.entries()].filter((e) => e[1].L > keepL && e[1].use < this.frame - 2).sort((a, b) => a[1].use - b[1].use);
      for (let q = 0; q < Math.min(old.length, 30); q++) this.tiles.delete(old[q][0]);
    }
    return img;
  }

  private peek(L: number, i: number, j: number): HTMLImageElement | null {
    const t = this.tiles.get(L + '/' + i + '_' + j);
    return t && t.img.complete && t.img.naturalWidth ? t.img : null;
  }

  /** Dessine la vue (x, y en d; s en px CSS par d) sur un contexte en pixels écran (dpr). */
  draw(ctx: CanvasRenderingContext2D, view: { x: number; y: number; s: number }, cw: number, ch: number, dpr: number): void {
    const man = this.man; if (!man) return;
    this.frame++;
    const lv = man.levels, sd = view.s * dpr, TILE = man.tile, WD = man.size_d;
    let li = lv.length - 1; for (let q = 0; q < lv.length; q++) if (lv[q] * 1.15 >= sd) { li = q; break; }
    const L = lv[li], n = Math.ceil((WD * L) / TILE), x1 = view.x + cw / view.s, y1 = view.y + ch / view.s;
    const i0 = Math.max(0, Math.floor((view.x * L) / TILE)), i1 = Math.min(n - 1, Math.floor((x1 * L) / TILE));
    const j0 = Math.max(0, Math.floor((view.y * L) / TILE)), j1 = Math.min(n - 1, Math.floor((y1 * L) / TILE));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const tw = Math.min(TILE, WD * L - i * TILE), th = Math.min(TILE, WD * L - j * TILE);
      const wx0 = (i * TILE) / L, wx1 = (i * TILE + tw) / L, wy0 = (j * TILE) / L, wy1 = (j * TILE + th) / L;
      const dx0 = Math.round((wx0 - view.x) * sd), dx1 = Math.round((wx1 - view.x) * sd);
      const dy0 = Math.round((wy0 - view.y) * sd), dy1 = Math.round((wy1 - view.y) * sd);
      const img = this.get(L, i, j);
      if (img.complete && img.naturalWidth) { ctx.drawImage(img, dx0, dy0, dx1 - dx0, dy1 - dy0); continue; }
      for (let k = li - 1; k >= 0; k--) {           // en attendant: la même zone dans un niveau plus grossier
        const Lp = lv[k], r = L / Lp, pi = Math.floor(i / r), pj = Math.floor(j / r), pim = this.peek(Lp, pi, pj);
        if (pim) { ctx.drawImage(pim, wx0 * Lp - pi * TILE, wy0 * Lp - pj * TILE, (wx1 - wx0) * Lp, (wy1 - wy0) * Lp, dx0, dy0, dx1 - dx0, dy1 - dy0); break; }
      }
    }
  }
}
