// La carte vivante, sans framework: tuiles, territoires, pièces, ordres de marche, gestes tactiles.
// Unités: le moteur compte en px moteur (D = 34 par d); la carte et les ordres en d; l'écran en px CSS (view.s = px par d).
//
// Gestes (Pointer Events, doigt ou souris):
//   un doigt qui glisse: déplacer la vue · deux doigts: zoomer · molette: zoomer
//   toucher une de ses armées: la choisir (une autre armée choisie est lâchée) · la retoucher: la lâcher · toucher le sol: tout lâcher
//   toucher la croix de la destination d'une armée choisie = marche annulée. A tap never orders a march (drag only).
//   drag-move (9 Dec): press one of your armies and drag = march order (the only way to order one) to where the finger lifts (the cross floats above
//   the finger on a touch screen); dragged back onto the army = march cancelled. Dragging the cross of a selected army moves
//   its destination. Near the screen edge the map scrolls by itself. Only a drag that starts away from your armies pans.
// Dessin d'un ordre (comme le Sandbox 2): trait plein à la couleur du royaume jusqu'à la portée du tour (3 d), pointe là où
// l'armée s'arrêtera ce tour; tirets au-delà jusqu'à la croix; un trait en travers des tirets à chaque tour supplémentaire.

import { TileStore } from './tiles';
import { unrle, landCounts, coastPath, realmWash, borderPaths, provinceLines } from './realms';
import { layoutNames, drawNames, NAME_FONT, type Label } from './names';
import { api } from '../lib/api';
import type { GameState, Order, Avail, Pledge, RaiseState, Contract, Contracts } from '../lib/api';
import { can } from '../lib/profile';
import { realmName } from '../lib/names';
import { drawLevyChip, drawReleaseChip, drawLevyMark, drawCancelChip, drawCancelRaiseChip, drawUnclaimChip, drawLowerChip, drawPledgeChip, drawUnpledgeChip, onKnightLoad, drawLetter, drawBannerMark, drawDisbandMark, drawWriteChip, drawOfferChip, drawRaiseChip, drawRaiseMark, hangingBanner, drawChip, CHIP_ORDER, CHIP_R, type ChipId, type ChipLook } from './ring';
import { t as T } from '../lib/i18n';

declare const Pieces: any;                          // public/pieces.js (script classique)

const CASTLE_UP = 0.22;   // hauteur (en d) du plancher de la cour au-dessus du sol
export const D = 34;                                // px moteur par d
export const TURN_D = 3;                            // marche d'un tour, en d
const SHEET_C = '#C6D5D3', INK = '#2E2112', PANEL = '#F4EAD0';
const FINGER_LIFT = 46;                             // la croix flotte au-dessus du doigt (px CSS)
const HIT = 24;                                     // rayon de toucher minimal (≈ cible de 48 px)
const DRAG_START = 9;                               // px the finger travels before a press on an army becomes a drag
const EDGE = 44;                                    // px band along the screen edge where a drag scrolls the map

export const hueDeg = (i: number) => (i * 137.508) % 360;
function hslRgb(h: number, sat: number, l: number): number[] {
  const a = sat * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}
export const hue = (i: number, a = 1) => `hsla(${hueDeg(i).toFixed(1)},58%,47%,${a})`;

/** owner = who commands these armies (the liege, for levied ones); ours = this player may order them; v = realm index of the vassal they are levied from (-1 = none). */
interface Stack { ours: boolean; v: number; pk: string; list: any[]; owner: string; inb: any; mx: number; my: number; x: number; y: number; r: number; i: number; fi: number; up: number }
type Mode = 'none' | 'pan' | 'pinch' | 'army' | 'cross' | 'chip';
type Shape = { edge: Path2D; fill: Path2D; box: [number, number, number, number]; mid: [number, number] };   // box and mid (a cell near the middle) in d
/** Contour (traits pointillés) et surface d'un ensemble de cellules de la grille (8 par d), dans le repère du monde en d. */
function cellShape(cells: number[], gw: number): Shape {
  const set = new Set(cells), edge = new Path2D(), fill = new Path2D(), k = 1 / 8;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, mx = 0, my = 0;
  for (const c of cells) { const gx = c % gw, gy = (c - gx) / gw; mx += gx; my += gy; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx + 1); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy + 1); }
  mx /= cells.length || 1; my /= cells.length || 1;
  let best = cells[0] ?? 0, bd = 1e18;                                   // the cell of the claim nearest its centre, so the label never lands outside an odd shape
  for (const c of cells) { const gx = c % gw, gy = (c - gx) / gw, d = (gx - mx) ** 2 + (gy - my) ** 2; if (d < bd) { bd = d; best = c; } }
  const mid: [number, number] = [((best % gw) + 0.5) * k, (Math.floor(best / gw) + 0.5) * k];
  for (const c of cells) {
    const gx = c % gw, gy = (c - gx) / gw, x = gx * k, y = gy * k;
    fill.rect(x, y, k + 0.004, k + 0.004);
    if (gx === 0 || !set.has(c - 1)) { edge.moveTo(x, y); edge.lineTo(x, y + k); }
    if (!set.has(c + 1)) { edge.moveTo(x + k, y); edge.lineTo(x + k, y + k); }
    if (!set.has(c - gw)) { edge.moveTo(x, y); edge.lineTo(x + k, y); }
    if (!set.has(c + gw)) { edge.moveTo(x, y + k); edge.lineTo(x + k, y + k); }
  }
  return { edge, fill, box: [x0 * k, y0 * k, x1 * k, y1 * k], mid };
}
interface Hit { x: number; y: number; r: number; act: () => void; name?: string; why?: string | null }   // name, why: what a mouse hovering over the chip is told
/** What the mouse is over: a chip (with the reason when it is grey), an army or a castle. x, y = the thing's centre on the canvas, r = its radius. */
export interface Hover { x: number; y: number; r: number; title: string; text: string; chip: boolean; left?: boolean; below?: number }
/** An act waiting for the player's written confirmation (shown by the page as a card). */
export type Ask =
  | { kind: 'lower'; names: string[]; banner: string; owner: string; mine: boolean }
  | { kind: 'release'; names: string[]; owner: string; place: string; owed: number }
  | { kind: 'unclaim'; names: string[]; turns: number; need: number }
  | { kind: 'pledge'; title: string; name: string; to: string; provinces: number; leaves: string | null; ownLiege: string | null }
  | { kind: 'accept'; id: number; target: string; targetName: string; from: string; name: string; provinces: number; leaves: string | null }
  | { kind: 'withdraw'; id: number; name: string; to: string };

export interface MapOptions {
  seat: string;
  token?: string;                                   // jeton du siège (pour demander au serveur quels ordres sont possibles)
  maxScale?: number;                                // px CSS par d au plus près (téléphone: 40)
  maxTiles?: number;
  onOrders?: (orders: Order[]) => void;             // la liste d'ordres a changé (à enregistrer)
  onLevy?: (strip: { tid: string; place: string; n: number; of: number } | null) => void;   // the levy of one contract is being designated on the map
  onContracts?: (c: Contracts) => void;             // the server's answer to a levy, or to a release
  onSelect?: (armies: string[]) => void;
  onHover?: (h: Hover | null) => void;              // mouse only: what it is over
  onTip?: (ev: 'select' | 'move' | 'banner' | 'stack') => void;   // moments where a one-time tip may show
  onAsk?: (ask: Ask) => void;                       // an act awaits the written confirmation
  onTouchMap?: () => void;                          // premier geste sur la carte (pour ranger le tiroir)
  onHint?: (hint: 'pickLiege' | 'pickTitle' | 'startOwn' | 'pickRecipient' | 'pickThird' | null) => void;
  onWrite?: (realm: string, fromChip: boolean) => void;   // the envelope chip, or a castle picked for a new letter
  onOffer?: (realm: string) => void;                       // the scroll chip: write an offer (a letter that carries terms) to this realm
}

export class MapView {
  view = { s: 26, x: 0, y: 0 };
  S: GameState | null = null;
  keys = '';
  orders: Order[] = [];
  sel = new Set<string>();                          // armées choisies (toute une pile d'un toucher, ou une seule par l'éventail)
  landByRealm: number[] = [];                       // cellules (1/64 d²) par royaume, indice = rang dans keys + 1

  private ctx: CanvasRenderingContext2D;
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  private cw = 1; private ch = 1;
  private tiles: TileStore;
  private provLn: Path2D | null = null;          // lines between provinces of one realm, built on demand
  private borders: Path2D[] = [];                 // contours lissés par royaume (rang 1..)
  private wash: HTMLCanvasElement | null = null;   // lavis des royaumes
  private coast: Path2D | null = null;             // côte lisse: tout le territoire est rogné à la terre
  private stacks: Stack[] = [];
  private raf = 0;
  private anim = 1; private animT0 = 0; private animDur = 1500;
  private ro: ResizeObserver;
  private WD = 300;
  private maxScale: number;
  // geste en cours
  private pts = new Map<number, { x: number; y: number }>();
  private mode: Mode = 'none';
  private g0: any = null;
  private lp = 0;                                   // minuterie de l'appui long
  private fan: { x: number; y: number; items: { name: string; label: string; mine: boolean; x: number; y: number; i: number; fi?: number; v?: number }[] } | null = null;   // éventail de choix d'une pile
  private preview: { armies: string[]; x: number; y: number } | null = null;   // march being dragged (destination in d)
  private edgeRaf = 0;                              // edge scrolling while a march is dragged
  // claim: formes proposées par le serveur pour les claims du tour, et formes des claims en cours
  private others: { color: string; shape: Shape; need: number }[] = [];      // claims other realms have ordered this turn (shown to all)
  private claimShapes = new Map<string, { shape: Shape; target: number; cands: number[]; need?: number }>();      // clé: tour|armée|point
  private claimAsked = new Set<string>();
  private claimBusy = false;
  private standing = new Map<string, Shape>();
  private land: ArrayLike<number> | null = null;      // propriétaire de chaque cellule (8 par d), 0 = libre
  private introRaf = 0;
  // anneau d'ordres
  private av = new Map<string, Avail>();            // réponse du serveur par armée choisie
  private avT = 0; private avSeq = 0;
  private hits: Hit[] = [];                          // zones tactiles de l'anneau (recalculées à chaque dessin)
  private raiseAv: { key: string; st: RaiseState | null } = { key: '', st: null };   // the server's answer for the Raise chip of the selected building
  private raiseAsked = '';
  private pop: { kind: 'banner' | 'build'; items: { label: string; color?: string; key: string }[] } | null = null;
  private toast: { text: string; until: number } | null = null;
  private recent: string[] = [];                  // the banners this player raised last (any army), most recent first; kept on this device
  private lowerNames: string[] | null = null;      // foreign armies flying my banner, selected to lower it (only the Lower chip is offered)
  private drops: { x: number; y: number; fi: number; t0: number }[] = [];   // banners falling off an army
  private picking: string[] | null = null;        // « choisir sur la carte »: armées auxquelles on donnera la bannière touchée

  // pledge: title of mine being offered; castle whose titles are shown; received pledge being read
  private pledges: Pledge[] = [];
  private offering: string | null = null;
  private thirdPick: { exclude: string[]; done: (realm: string | null) => void } | null = null;   // an offer names a third realm: waiting for its castle
  private addressing = false;                        // a new letter: waiting for the recipient's castle
  // levies (vassal contracts)
  private ct: Contracts = { contracts: [], next: [] };
  private levying: string | null = null;          // the contract (vassal title) whose levy is being designated
  private levyNames: string[] | null = null;      // a pile that is not mine to order, tapped for its levy
  acting = false;                                 // a levy or a release is on its way to the server
  private bsel: number | null = null;
  private choosing: 'pledge' | 'withdraw' | null = null;   // a knight chip was tapped on a castle with several titles: pick one
  private reading: Pledge | null = null;
  private provGrid: Int16Array | null = null;
  private labels: Label[] | null = null;          // province names, laid out in d (rebuilt with the provinces)
  private lit = new Map<string, { shape: Shape; n: number }>();
  private shields = new Map<number, HTMLImageElement>();

  constructor(private canvas: HTMLCanvasElement, private opt: MapOptions) {
    onKnightLoad(() => this.schedule());
    document.fonts?.load(`600 40px ${NAME_FONT}`).then(() => { this.labels = null; this.schedule(); }).catch(() => {});   // names are measured in their own font
    this.ctx = canvas.getContext('2d')!;
    this.maxScale = opt.maxScale ?? 80;
    this.tiles = new TileStore(() => this.schedule(), opt.maxTiles ?? 120, 1);
    Pieces.onReady = () => this.schedule();
    try { const j = JSON.parse(localStorage.getItem('allegeance.banners.' + opt.seat) || '[]'); if (Array.isArray(j)) this.recent = j.filter((k) => typeof k === 'string'); } catch { /* storage unavailable */ }
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerleave', this.leave);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
    canvas.addEventListener('contextmenu', this.ctxMenu);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  destroy() {
    clearTimeout(this.lp);
    this.ro.disconnect();
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.introRaf); cancelAnimationFrame(this.animRaf); cancelAnimationFrame(this.edgeRaf);
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.down); c.removeEventListener('pointermove', this.move);
    c.removeEventListener('pointerleave', this.leave); c.removeEventListener('pointerup', this.up); c.removeEventListener('pointercancel', this.cancel); c.removeEventListener('contextmenu', this.ctxMenu);
    c.removeEventListener('wheel', this.wheel);
  }

  async loadTiles() {
    await this.tiles.load(); this.WD = this.tiles.man!.size_d; this.schedule();
    try { const w = await api.world(); if (w && w.coast) { this.coast = coastPath(w.coast); this.schedule(); } } catch { /* sans côte: pas de rognage */ }
  }

  /** Nouvel état de partie. animate: les armées glissent de leur ancienne position à la nouvelle. */
  setState(S: GameState, keys: string, animate = false) {
    const old = new Map<string, [number, number]>();
    if (animate && this.S) for (const d of this.S.state.discs) old.set(d.name, [d.x, d.y]);
    this.standing.clear(); this.S = S; this.keys = keys; this.pop = null; this.picking = null; this.toast = null; this.lowerNames = null; this.levyNames = null;
    if (animate) {
      let moved = 0;
      for (const d of S.state.discs) { const o = old.get(d.name); if (o) { d.px = o[0]; d.py = o[1]; if (o[0] !== d.x || o[1] !== d.y) moved++; } }
      if (moved) { this.anim = 0; this.animT0 = performance.now(); this.animate(); }
    }
    const GW = this.WD * 8, land = unrle(S.state.land, GW * GW); this.land = land;
    this.landByRealm = landCounts(land, keys.length);
    const rgb = [...Array(keys.length).keys()].map((i) => hslRgb(hueDeg(i), .58, .47));
    this.wash = realmWash(land, GW, rgb); this.borders = borderPaths(land, GW, keys.length);
    for (const n of [...this.sel]) if (!S.state.discs.some((d: any) => d.name === n)) this.sel.delete(n);
    this.ensureShapes();
    this.provGrid = null; this.provLn = null; this.labels = null; this.lit.clear();
    if (this.offering && this.titles()[this.offering]?.holder !== this.opt.seat) this.endPledge();
    this.schedule();
  }

  setPledges(list: Pledge[]) {
    this.pledges = list;
    if (this.reading && !list.some((p) => p.id === this.reading!.id)) this.endPledge();
    this.schedule();
  }

  setOrders(orders: Order[]) { this.orders = orders; this.refreshAvail(); this.ensureShapes(); this.schedule(); }

  /** Chips held back by the guide of a scripted demo: shown greyed out; a tap says why. */
  private locks: Partial<Record<ChipId, string>> = {};
  setLocks(l: Partial<Record<ChipId, string>>) {
    const same = JSON.stringify(l) === JSON.stringify(this.locks); this.locks = l; if (!same) { this.pop = null; this.schedule(); }
  }

  /** Glides the view to a point of the map (in d), at scale s (default: the current one). */
  flyTo(x: number, y: number, s = this.view.s, T = 1300) {
    cancelAnimationFrame(this.introRaf);
    const s0 = this.view.s, c0x = this.view.x + this.cw / s0 / 2, c0y = this.view.y + this.ch / s0 / 2, t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / T), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const sc = Math.exp(Math.log(s0) + (Math.log(s) - Math.log(s0)) * e), cx = c0x + (x - c0x) * e, cy = c0y + (y - c0y) * e;
      this.view.s = sc; this.view.x = cx - this.cw / 2 / sc; this.view.y = cy - this.ch / 2 / sc; this.clamp(); this.draw();
      if (u < 1 && this.mode === 'none') this.introRaf = requestAnimationFrame(step);
    };
    this.introRaf = requestAnimationFrame(step);
  }

  /** Centre la vue sur le château du joueur (ou le centre du monde) à l'échelle s. */
  centreOnSeat(s = 26) {
    const c = this.homeCentre();
    this.view.s = s; this.view.x = c[0] - this.cw / 2 / s; this.view.y = c[1] - this.ch / 2 / s; this.clamp(); this.schedule();
  }

  /** Vue du monde entier (le plus loin permis). Posée avant le chargement quand le zoom d'ouverture suivra,
   *  pour que la carte ne montre pas d'abord un gros plan du coin haut-gauche (la vue par défaut). */
  overview() { this.view.s = 1e-6; this.view.x = 0; this.view.y = 0; this.clamp(); this.schedule(); }

  /** Zoom d'ouverture: du monde entier jusqu'au château du joueur. */
  intro(T = 3600, s1 = 26) {
    const c = this.homeCentre();
    this.view.s = 1e-6; this.clamp();
    const s0 = this.view.s, c0x = this.view.x + this.cw / this.view.s / 2, c0y = this.view.y + this.ch / this.view.s / 2, t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / T), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * e);
      const x = c0x + (c[0] - c0x) * e, y = c0y + (c[1] - c0y) * e;
      this.view.s = s; this.view.x = x - this.cw / 2 / s; this.view.y = y - this.ch / 2 / s; this.clamp(); this.draw();
      if (u < 1 && this.mode === 'none') this.introRaf = requestAnimationFrame(step);
    };
    this.introRaf = requestAnimationFrame(step);
  }

  select(names: string | string[] | null) {
    this.endPledge();
    this.sel = new Set(names == null ? [] : Array.isArray(names) ? names : [names]); if (this.sel.size === 1) this.opt.onTip?.('select'); this.pop = null; this.toast = null; this.picking = null; this.lowerNames = null; this.levyNames = null;
    this.opt.onSelect?.([...this.sel]); this.refreshAvail(); this.schedule();
  }

  // ---------- vue ----------
  private homeCentre(): [number, number] {
    const me = this.S?.state.structures.find((s: any) => s.owner === this.opt.seat);
    return me ? [me.x / D, me.y / D] : [this.WD / 2, this.WD / 2];
  }
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cw = Math.max(1, r.width); this.ch = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cw * this.dpr); this.canvas.height = Math.round(this.ch * this.dpr);
    this.clamp(); this.draw();
  }
  private clamp() {
    const v = this.view, W = this.WD, smin = Math.max(Math.max(this.cw, this.ch) / 260, this.cw / W, this.ch / W);
    v.s = Math.max(smin, Math.min(this.maxScale, v.s));
    v.x = Math.max(0, Math.min(W - this.cw / v.s, v.x)); v.y = Math.max(0, Math.min(W - this.ch / v.s, v.y));
  }
  private X = (x: number) => (x - this.view.x) * this.view.s;
  private Y = (y: number) => (y - this.view.y) * this.view.s;
  private toWorld = (px: number, py: number): [number, number] => [px / this.view.s + this.view.x, py / this.view.s + this.view.y];
  private local(e: PointerEvent | WheelEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  schedule = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); };
  private animRaf = 0;
  private animate() {
    cancelAnimationFrame(this.animRaf);
    const step = (now: number) => { this.anim = Math.min(1, (now - this.animT0) / this.animDur); this.draw(); if (this.anim < 1) this.animRaf = requestAnimationFrame(step); };
    this.animRaf = requestAnimationFrame(step);
  }

  /** Armies that marched during the last turn (the server keeps where each stood when it began: state.replay.from, by army id). */
  static replayCount(S: GameState | null): number {
    const from = S?.state?.replay?.from; if (!from) return 0;
    let n = 0; for (const d of S!.state.discs) { const o = from[d.id]; if (o && (o[0] !== d.x || o[1] !== d.y)) n++; }
    return n;
  }
  /** Plays the last turn's march again: every army slides from where it stood when the turn began. False if nothing moved. */
  replay(): boolean {
    const from = this.S?.state?.replay?.from; if (!from || !MapView.replayCount(this.S)) return false;
    for (const d of this.S!.state.discs) { const o = from[d.id]; if (o) { d.px = o[0]; d.py = o[1]; } else { delete d.px; delete d.py; } }
    this.anim = 0; this.animT0 = performance.now(); this.animate();
    return true;
  }

  // ---------- ordres ----------
  /** May this player order this army now? His own unless it is levied, those he has levied, and those the next opening hands him. */
  private isOurs(a: any): boolean { return !!a && ((a.levy || a.owner) === this.opt.seat || (!a.levy && this.ct.next.includes(a.name))); }
  private disc(name: string) { return this.S?.state.discs.find((d: any) => d.name === name); }
  /** Destination en vigueur pour une armée (en d), ou null si elle tient. Un ordre du tour l'emporte sur la marche en cours. */
  destination(name: string): [number, number] | null {
    const a = this.disc(name); if (!a) return null;
    if (this.orders.some((q) => q.army === name && (q.op === 'claim' || q.op === 'build' || q.op === 'disband' || q.op === 'flag'))) return null;   // un ordre sur place: pas de marche
    const o = this.orders.find((q) => q.op === 'move' && q.army === name);
    if (o) return Math.hypot(o.x! - a.x / D, o.y! - a.y / D) < 0.1 ? null : [o.x!, o.y!];
    return a.goto ? [a.goto.x / D, a.goto.y / D] : null;
  }
  private setMove(name: string, x: number, y: number) {
    const a = this.disc(name); if (!a) return;
    x = Math.max(0.5, Math.min(this.WD - 0.5, x)); y = Math.max(0.5, Math.min(this.WD - 0.5, y));
    const rest = this.orders.filter((q) => !(q.army === name && (q.op === 'move' || q.op === 'claim' || q.op === 'build' || q.op === 'disband' || q.op === 'flag')));   // marcher annule claim, build, disband et bannière
    this.orders = [...rest, { op: 'move', army: name, x: +x.toFixed(2), y: +y.toFixed(2) }];
    this.changed(); this.opt.onTip?.('move');
  }
  /** Annule la marche: retire l'ordre du tour; si l'armée marchait déjà (tour précédent), ordre de tenir sur place. */
  cancelMove(name: string) {
    const a = this.disc(name); if (!a) return;
    const rest = this.orders.filter((q) => !(q.op === 'move' && q.army === name));
    this.orders = a.goto ? [...rest, { op: 'move', army: name, x: +(a.x / D).toFixed(2), y: +(a.y / D).toFixed(2) }] : rest;
    this.changed();
  }
  private changed() { this.opt.onOrders?.(this.orders); this.refreshAvail(); this.ensureShapes(); this.schedule(); }

  // ---------- anneau d'ordres ----------
  /** Demande au serveur ce que chaque armée choisie peut recevoir comme ordre (avec les ordres en cours). */
  private refreshAvail() {
    clearTimeout(this.avT);
    if (!this.sel.size || !this.opt.token) { this.av.clear(); return; }
    const seq = ++this.avSeq, names = [...this.sel];
    this.avT = window.setTimeout(async () => {
      try {
        const rs = await Promise.all(names.map((n) => api.avail(this.opt.seat, this.opt.token!, n, this.orders)));
        if (seq !== this.avSeq) return;
        this.av.clear(); names.forEach((n, k) => this.av.set(n, rs[k]));
        this.dropStaleBanners(names);
        this.schedule();
      } catch { /* hors ligne: l'anneau reste grisé */ }
    }, 120);
  }
  /** Un ordre de bannière dont la marche ne franchit plus de frontière est retiré (le serveur le refuserait). */
  private dropStaleBanners(names: string[]) {
    const stale = names.filter((n) => { const a = this.av.get(n); return a && a.banner.on && !a.banner.ok; });
    if (!stale.length) return;
    this.orders = this.orders.filter((q) => !(q.op === 'flag' && q.army && stale.includes(q.army)));
    this.toast = { text: T().ring.dropped, until: performance.now() + 3500 };
    this.changed();
  }
  private ringArmies(): string[] { return [...this.sel]; }
  /** Couleurs de bannière qu'on pourrait lever: le sol sous la marche de ce tour, puis les royaumes voisins; la couleur propre si l'armée en porte une autre. */
  /** The banner row: the three banners this player raised last (whatever the army), without the one this army already flies; a "+" (pick a castle on the map) completes it. */
  private bannerChoices(name: string): string[] {
    const a = this.disc(name), cur = a?.flag || null, mine = this.opt.seat;
    return this.recent.filter((k) => k !== mine && k !== cur && this.keys.includes(k)).slice(0, 3);
  }
  private noteRecent(k: string) {
    if (!k || k === 'none' || k === this.opt.seat) return;
    this.recent = [k, ...this.recent.filter((x) => x !== k)].slice(0, 8);
    try { localStorage.setItem('allegeance.banners.' + this.opt.seat, JSON.stringify(this.recent)); } catch { /* ignore */ }
  }
  private keyColor(k: string) { if (!k) return '#C9C0A8'; const i = this.keys.indexOf(k === 'none' ? this.opt.seat : k); return hue(Math.max(0, i)); }

  /** Un order de la bannière / du claim / de la construction / de la dissolution pour toutes les armées choisies. */
  private giveOrder(id: ChipId, names: string[], extra?: { color?: string; kind?: string }) {
    const op = id === 'banner' ? 'flag' : id;
    // les quatre ordres s'excluent entre eux et avec la marche: l'armée reste sur place
    const rest = this.orders.filter((q) => !(q.army && names.includes(q.army) && (q.op === 'move' || q.op === op)));
    const add: Order[] = names.map((army) => id === 'banner' ? { op: 'flag', army, color: extra!.color } : id === 'build' ? { op: 'build', army, kind: extra!.kind } : { op: 'disband', army, on: true });
    if (id === 'banner') this.noteRecent(String(extra!.color));
    this.orders = [...rest, ...add]; this.pop = null; this.changed();
  }
  // ---------- claim: un toucher, la forme est proposée par le serveur ----------
  private claimKey(army: string, at?: [number, number]) { return `${this.S?.turn}|${army}|${at ? at.join(',') : ''}`; }
  private async placeClaim(army: string, at?: [number, number]) {
    if (this.claimBusy || !this.opt.token) return;
    this.claimBusy = true; this.pop = null;
    const key = this.claimKey(army, at);
    try {
      const r = await api.claimPreview(this.opt.seat, this.opt.token, army, at);
      if (key !== this.claimKey(army, at) || !this.sel.has(army)) return;          // tour passé ou armée lâchée entre-temps
      if (!r.ok) { this.say(r.why || T().ring.claimRefused); return; }
      this.claimShapes.set(key, { shape: cellShape(r.cells!, r.gw!), target: r.target!, cands: r.cands || [], need: r.need });
      const rest = this.orders.filter((q) => !(q.army === army && (q.op === 'move' || q.op === 'claim')));
      this.orders = [...rest, at ? { op: 'claim', army, at } : { op: 'claim', army }]; this.changed();
    } catch { this.say(T().ring.loading); } finally { this.claimBusy = false; }
  }
  /** Armée à cheval sur plusieurs sols, claim donné: toucher l'autre sol (à portée) le choisit à la place d'une marche. */
  private switchClaim(x: number, y: number): boolean {
    if (this.sel.size !== 1 || !this.land) return false;
    const army = [...this.sel][0], a = this.disc(army), o = this.orders.find((q) => q.op === 'claim' && q.army === army); if (!a || !o) return false;
    const c = this.claimShapes.get(this.claimKey(army, o.at)); if (!c || Math.hypot(x - a.x / D, y - a.y / D) > 2.5) return false;
    const GW = this.WD * 8, v = this.land[Math.floor(y * 8) * GW + Math.floor(x * 8)];
    if (v === c.target || !c.cands.includes(v)) return false;
    void this.placeClaim(army, [+x.toFixed(2), +y.toFixed(2)]); return true;
  }
  /** Les claims déjà ordonnés (rechargés du serveur) n'ont pas encore de forme: on la demande. */
  private ensureShapes() {
    if (!this.opt.token || !this.S) return;
    for (const q of this.orders) {
      if (q.op !== 'claim' || !q.army) continue;
      const key = this.claimKey(q.army, q.at); if (this.claimShapes.has(key) || this.claimAsked.has(key)) continue;
      this.claimAsked.add(key);
      api.claimPreview(this.opt.seat, this.opt.token, q.army, q.at).then((r) => { if (r.ok && r.cells) { this.claimShapes.set(key, { shape: cellShape(r.cells, r.gw!), target: r.target!, cands: r.cands || [], need: r.need }); this.schedule(); } }).catch(() => this.claimAsked.delete(key));
    }
  }
  private paintShape(sh: Shape, i: number, fillA: number, lw: number, dash: boolean, stripes = false) {
    const ctx = this.ctx, s = this.view.s;
    ctx.save(); ctx.translate(-this.view.x * s, -this.view.y * s); ctx.scale(s, s);
    ctx.globalAlpha = fillA; ctx.fillStyle = hue(i); ctx.fill(sh.fill);
    if (stripes) {                                                       // diagonal stripes, 8 px apart on screen whatever the zoom: land that is being claimed, not yet held
      ctx.save(); ctx.clip(sh.fill); ctx.globalAlpha = Math.min(0.8, fillA * 4.5); ctx.strokeStyle = hue(i); ctx.lineWidth = 2.6 / s; ctx.beginPath();
      const [bx0, by0, bx1, by1] = sh.box, st = 9 / s, h = by1 - by0;
      for (let x = bx0 - h; x < bx1 + st; x += st) { ctx.moveTo(x, by1); ctx.lineTo(x + h, by0); }
      ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 0.95; ctx.strokeStyle = hue(i); ctx.lineWidth = lw / s; ctx.lineJoin = 'round'; ctx.setLineDash(dash ? [6 / s, 4 / s] : []); ctx.stroke(sh.edge);
    ctx.restore();
  }
  /** The shape of a claim under way. Its cells were fixed when it began: ground the claimer has won since (another army's claim finished) is left out, so the stripes cover only what is still to be won. */
  private standingShape(cl: any, gw: number): Shape | null {
    if (this.standing.has(cl.id)) return this.standing.get(cl.id) || null;
    const mine = this.keys.indexOf(cl.forColor) + 1, land = this.land;
    const cells: number[] = land && mine > 0 ? (cl.cells as number[]).filter((c) => land[c] !== mine) : cl.cells;
    const sh = cells.length ? cellShape(cells, gw) : null;
    this.standing.set(cl.id, sh as Shape); return sh;
  }
  /** Zones réclamées: claims en cours (traits pointillés + pastilles de durée), claim ordonné ce tour. */
  private drawClaims() {
    if (!this.S) return;
    const ctx = this.ctx, s = this.view.s, me = this.keys.indexOf(this.opt.seat), gw = this.WD * 8;
    for (const cl of this.S.state.claims || []) {
      const sh = this.standingShape(cl, gw); if (!sh) continue;
      const i = this.keys.indexOf(cl.forColor);
      this.paintShape(sh, i, 0.16, 2.4, true, true);   // every realm's claim is drawn the same: all players must see who is claiming what
    }
    for (const o of this.others) this.paintShape(o.shape, this.keys.indexOf(o.color), 0.16, 2.4, true, true);
    for (const q of this.orders) {
      if (q.op !== 'claim' || !q.army) continue;
      const c = this.claimShapes.get(this.claimKey(q.army, q.at)); if (!c) continue;
      const a = this.disc(q.army), i = a ? this.keys.indexOf(this.ct.next.includes(a.name) ? this.opt.seat : this.shownKey(a)) : me;   // la couleur de la bannière portée, comme le moteur (forColor)
      this.paintShape(c.shape, i < 0 ? me : i, 0.22, 2.6, true, true);
    }
  }

  /** Turns done out of turns needed (0/2, 1/2…): a small plaque on the striped land. */
  private drawClaimsLeft() {
    for (const cl of this.S?.state.claims || []) {
      const sh = this.standingShape(cl, this.WD * 8); if (!sh) continue;
      const n = cl.takes?.length ? 3 : cl.targetIdx > 0 ? 2 : 1;
      this.drawClaimLeft(sh, this.keys.indexOf(cl.forColor), Math.min(n - 1, cl.turns || 0), n);
    }
    for (const o of this.others) this.drawClaimLeft(o.shape, this.keys.indexOf(o.color), 0, o.need);
    const me = this.keys.indexOf(this.opt.seat);
    for (const q of this.orders) {                                       // a claim ordered this turn: how long it will take once it starts
      if (q.op !== 'claim' || !q.army) continue;
      const c = this.claimShapes.get(this.claimKey(q.army, q.at)); if (!c?.need) continue;
      const a = this.disc(q.army), i = a ? this.keys.indexOf(this.ct.next.includes(a.name) ? this.opt.seat : this.shownKey(a)) : me;
      this.drawClaimLeft(c.shape, i < 0 ? me : i, 0, c.need);
    }
  }
  private drawClaimLeft(sh: Shape, i: number, done: number, need: number) {
    const ctx = this.ctx, s = this.view.s, cx = this.X(sh.mid[0]), cy = this.Y(sh.mid[1]) + 26;   // on the land itself, just below its middle where the army stands
    if (cx < -60 || cy < -30 || cx > this.cw + 60 || cy > this.ch + 30) return;
    const txt = `${done}/${need}`, w = 40, h = 20;
    ctx.save(); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.shadowColor = 'rgba(20,12,4,.35)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fillStyle = PANEL; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = 2; ctx.strokeStyle = hue(i); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, cx, cy + 0.5); ctx.restore();
  }

  setOtherClaims(list: { color: string; cells: number[]; gw: number; need: number }[]) {
    this.others = list.map((c) => ({ color: c.color, shape: cellShape(c.cells, c.gw), need: c.need })); this.schedule();
  }
  private cancelOrder(id: ChipId, names: string[]) {
    const op = id === 'banner' ? 'flag' : id;
    this.orders = this.orders.filter((q) => !(q.op === op && q.army && names.includes(q.army))); this.pop = null; this.changed();
  }
  private say(text: string) { this.toast = { text, until: performance.now() + 3200 }; this.pop = null; this.schedule(); setTimeout(() => this.schedule(), 3300); }

  /** The order on the spot (banner, claim, build, disband) already given to one of these armies, if any, as a key of ring.names. */
  private standingOrder(names: string[]): string | null {
    const op = ['flag', 'claim', 'build', 'disband'].find((o) => this.orders.some((q) => q.op === o && q.army && names.includes(q.army)));
    return op ? (op === 'flag' ? 'banner' : op) : null;
  }
  /** A march is refused while an order on the spot stands: the armies are selected so its gold chip shows, with the reason. */
  private refuseMarch(names: string[]): boolean {
    const busy = this.standingOrder(names); if (!busy) return false;
    if (names.length !== this.sel.size || names.some((n) => !this.sel.has(n))) this.select(names);
    this.say(T().ring.busy.replace('{0}', T().ring.names[busy]));
    return true;
  }
  /** État d'une puce pour l'ensemble des armées choisies. */
  private chipState(id: ChipId, names: string[]): { look: ChipLook; why: string | null } {
    const t = T().ring, has = (op: string) => names.filter((n) => this.orders.some((q) => q.op === op && q.army === n)).length;
    const busyBy = (skip: string) => ['flag', 'claim', 'build', 'disband'].find((op) => op !== skip && has(op) > 0);
    const marching = names.some((n) => this.destination(n));      // a march stands (this turn's or carried on): it is never cancelled by another order
    const busyMarch = { look: 'grey' as ChipLook, why: t.busyMarch };
    if (this.locks[id]) return { look: 'grey', why: this.locks[id]! };   // held back by the guide
    if (id === 'banner') {                           // aucune restriction du serveur: seulement les autres ordres de la même armée
      if (has('flag') === names.length) return { look: 'on', why: null };
      if (names.some((n) => this.disc(n)?.levy)) return { look: 'grey', why: t.levy };
      const other = busyBy('flag'); if (other) return { look: 'grey', why: t.busy.replace('{0}', t.names[other === 'flag' ? 'banner' : other]) };
      if (marching) return busyMarch;
      return { look: 'ok', why: null };
    }
    if (has('flag') > 0) return { look: 'grey', why: t.busy.replace('{0}', t.names.banner) };
    if (has(id) === names.length && names.length) return { look: 'on', why: null };
    if (marching) return busyMarch;
    if (id === 'claim') {                            // the order list is up to date at once; the server's answer lags behind it
      if (has('claim') === names.length) return { look: 'on', why: null };
      const ids = names.map((n) => this.disc(n)?.id);
      if (this.av.get(names[0])?.claim.on && !(this.S?.state.claims || []).some((c: any) => ids.includes(c.armyId))) return { look: 'ok', why: null };
    }
    const avs = names.map((n) => this.av.get(n));
    if (avs.some((a) => !a)) return { look: 'grey', why: t.loading };
    const st = avs.map((a) => a![id]);
    if (st.every((s) => s.on)) return { look: 'on', why: null };
    if ((id === 'claim' || id === 'build') && names.length > 1) return { look: 'grey', why: t.oneArmy };
    const bad = st.find((s) => !s.ok); if (bad) return { look: 'grey', why: bad.why };
    return { look: 'ok', why: null };
  }

  private tapChip(id: ChipId, names: string[]) {
    this.endPick();
    const t = T().ring, cs = this.chipState(id, names);
    if (cs.look === 'on') { this.cancelOrder(id, names); return; }
    if (cs.look === 'grey') { if (cs.why) this.say(cs.why); return; }
    if (id === 'claim') void this.placeClaim(names[0]);
    else if (id === 'disband') this.giveOrder('disband', names);
    else if (id === 'banner') {
      this.opt.onTip?.('banner');
      const ch = this.bannerChoices(names[0]);
      this.pop = { kind: 'banner', items: ch.map((k) => ({ key: k, label: k, color: this.keyColor(k) })).concat([{ key: '__pick', label: t.pick }]) };
    } else {
      const kinds = this.av.get(names[0])?.buildKinds || [];
      if (kinds.length === 1) this.giveOrder('build', names, { kind: kinds[0] });
      else this.pop = { kind: 'build', items: kinds.map((k) => ({ key: k, label: t.kinds[k] || k })) };
    }
    this.schedule();
  }

  private endPick() { if (this.picking) { this.picking = null; this.toast = null; } }
  private startPick(names: string[]) {
    this.pop = null; this.picking = names; this.toast = { text: T().ring.pickHint, until: Infinity }; this.schedule();
  }
  /** Le royaume touché pendant « choisir un château »: seul un château compte (ni armée, ni sol). */
  private realmTapped(p: { x: number; y: number }): string {
    let best = '', bd = 1e9;
    for (const b of this.S!.state.structures) { const d = Math.hypot(this.X(b.x / D) - p.x, this.Y(b.y / D) - p.y); if (d < Math.max(HIT, 0.8 * this.view.s) && d < bd) { best = b.owner; bd = d; } }
    return best;
  }
  // ---------- actes (effet immédiat): baisser une bannière ----------
  /** Une armée qui porte une bannière étrangère peut être « baissée » par son joueur ou par le propriétaire de la bannière. */
  private lowerable(a: any): boolean { return !!a && !a.levy && !!a.flag && a.flag !== a.owner && (a.owner === this.opt.seat || a.flag === this.opt.seat); }
  /** Pile étrangère, sous le doigt, qui porte ma bannière. */
  private wearerAt(p: { x: number; y: number }): Stack | null {
    let best: Stack | null = null, bd = 1e9;
    for (const g of this.stacks) {
      if (g.owner === this.opt.seat || !g.list.some((a: any) => this.lowerable(a))) continue;
      const d = Math.hypot(g.x - p.x, g.y - p.y);
      if (d < Math.max(HIT, g.r + 6) && d < bd) { best = g; bd = d; }
    }
    return best;
  }
  /** The Lower chip was tapped: the page shows a confirmation card, and calls lower() if the player confirms. */
  private askLower(names: string[]) {
    const a = this.disc(names[0]); if (!a) return;
    this.pop = null; this.toast = null; this.endPick();
    this.opt.onAsk?.({ kind: 'lower', names, banner: a.flag, owner: a.owner, mine: a.owner === this.opt.seat });
  }
  /** The claims of these armies that began in an earlier turn (the state holds them; an order of this turn is not one). */
  private standingClaims(names: string[]): any[] {
    const mine = (this.S?.state.claims || []).filter((c: any) => names.some((n) => this.disc(n)?.id === c.armyId && (this.disc(n)?.levy || this.disc(n)?.owner) === this.opt.seat));
    return mine;
  }
  /** The Withdraw-claim chip was tapped: the page shows a confirmation card, then calls unclaim(). */
  private askUnclaim(names: string[]) {
    const cl = this.standingClaims(names)[0]; if (!cl) return;
    this.pop = null; this.toast = null; this.endPick();
    this.opt.onAsk?.({ kind: 'unclaim', names, turns: cl.turns || 0, need: cl.takes?.length ? 3 : cl.targetIdx > 0 ? 2 : 1 });
  }
  /** Withdraw the claim now (after the written confirmation): the stripes go at once; the server is told, and if it refuses the claim comes back. */
  async unclaim(names: string[]) {
    const was = this.S?.state.claims; if (!this.S) return;
    const gone = this.standingClaims(names), ids = new Set(gone.map((c: any) => c.id));
    if (!gone.length) return;
    this.S.state.claims = (was || []).filter((c: any) => !ids.has(c.id)); this.standing.clear();
    navigator.vibrate?.(30); this.pop = null; this.toast = null; this.schedule();
    const res = await Promise.allSettled(names.filter((n) => gone.some((c: any) => c.armyId === this.disc(n)?.id)).map((n) => api.act(this.opt.seat, this.opt.token!, 'unclaim', n)));
    const bad = res.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (bad) { if (this.S) this.S.state.claims = was; this.standing.clear(); this.say((bad.reason as any)?.message || String(bad.reason)); }
    this.refreshAvail(); this.schedule();
  }
  /** Lower the banner now (after the written confirmation). */
  lower(names: string[]) { return this.fireLower(names); }
  /** Lowering is shown at once (colour, falling banner, haptic); the server is told afterwards.
   *  If it refuses (turn resolving, rights changed), the banner goes back up and the reason is shown. */
  private async fireLower(names: string[]) {
    const todo: { a: any; n: string; was: string }[] = [];
    for (const n of names) {
      const a = this.disc(n); if (!a || !this.lowerable(a)) continue;
      const g = this.stacks.find((q) => q.list.some((x: any) => x.name === n));
      todo.push({ a, n, was: a.flag });
      a.flag = null;
      if (g) this.drops.push({ x: g.x, y: g.y, fi: this.keys.indexOf(todo[todo.length - 1].was), t0: performance.now() });
    }
    if (!todo.length) return;
    navigator.vibrate?.(30);
    this.lowerNames = null; this.pop = null; this.toast = null; this.dropStep();
    const res = await Promise.allSettled(todo.map((t) => api.act(this.opt.seat, this.opt.token!, 'lower', t.n)));
    res.forEach((r, k) => {
      const { a, n, was } = todo[k];
      if (r.status === 'rejected') { if (a.flag == null) a.flag = was; this.say((r.reason as any)?.message || String(r.reason)); return; }
      if (a.owner === this.opt.seat && this.orders.some((q) => q.op === 'flag' && q.army === n)) { this.orders = this.orders.filter((q) => !(q.op === 'flag' && q.army === n)); this.changed(); }
    });
    this.refreshAvail(); this.schedule();
  }
  private dropStep = () => { this.schedule(); if (this.drops.length) requestAnimationFrame(this.dropStep); };
  /** Les bannières qui tombent: un petit drapeau de la couleur de la bannière glisse vers le sol, tourne et s'efface. */
  private drawDrops() {
    if (!this.drops.length) return;
    const ctx = this.ctx, now = performance.now(); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drops = this.drops.filter((d) => now - d.t0 < 750);
    for (const d of this.drops) {
      const t = (now - d.t0) / 750;
      ctx.save(); ctx.translate(d.x + 4 + 10 * t, d.y - 30 + 50 * t * t); ctx.rotate(t * 1.1); ctx.scale(1.9, 1.9); ctx.globalAlpha = 1 - t * t;
      hangingBanner(ctx, d.fi >= 0 ? hue(d.fi, 1) : '#B8321F');                       // the banner order's own drawing, falling
      ctx.restore();
    }
  }

  // ---------- levies: designated on the map, one contract at a time or by a tap on a vassal's army ----------
  setContracts(c: Contracts) {
    this.ct = c;
    if (this.levying && !c.contracts.some((k) => k.tid === this.levying && k.lord === this.opt.seat)) this.endLevy(); else this.tellLevy();
    if (this.levyNames && this.levyNames.some((n) => this.isOurs(this.disc(n)))) { const n = this.levyNames; this.select([n[0]]); }
    else if (this.sel.size && [...this.sel].some((n) => !this.isOurs(this.disc(n)))) this.select(null);
    this.schedule();
  }
  private place(tid: string): string { return String(this.titles()[tid]?.name || '').replace(/^\S+ of /, ''); }
  private realmPlace(realm: string): string { const T = this.titles(), k = Object.keys(T).filter((t) => T[t].holder === realm).sort((a, b) => T[b].rank - T[a].rank)[0]; return k ? this.place(k) : realm; }
  /** The armies of one player, under one command and colour, that share ground with this one: a pile is levied and released whole. */
  private pileNames(name: string): string[] {
    const d = this.disc(name); if (!d) return [name];
    const live = this.S!.state.discs.filter((o: any) => o.owner === d.owner && (o.levy || null) === (d.levy || null) && this.shownKey(o) === this.shownKey(d)), g = [d];
    for (let k = 0; k < g.length; k++) for (const o of live) if (!g.includes(o) && Math.hypot(o.x - g[k].x, o.y - g[k].y) < D - 0.5) g.push(o);
    return g.map((o: any) => o.name);
  }
  private owed = (k: Contract) => (k.next ? k.next.a : k.a);                                      // armies owed under the last terms written
  /** The contract under which these armies are, or could be, levied by me. */
  private levyContract(names: string[]): Contract | null {
    const mine = this.ct.contracts.filter((k) => k.lord === this.opt.seat && k.vassal !== k.lord), held = mine.find((k) => k.designated.includes(names[0]) || k.levied.includes(names[0]));
    if (held) return held;
    const a = this.disc(names[0]); if (!a || a.levy) return null;
    const could = mine.filter((k) => k.vassal === a.owner && this.owed(k) > 0), room = (k: Contract) => this.owed(k) - k.levied.length - k.designated.length;
    return (this.levying && could.find((k) => k.tid === this.levying)) || could.find((k) => room(k) >= names.length) || could.sort((x, y) => room(y) - room(x))[0] || null;
  }
  /** Can this pile be levied? on = designated already. */
  private levyLook(names: string[]): { look: ChipLook; why: string | null } | null {
    const k = this.levyContract(names), t = T().levy; if (!k || this.disc(names[0])?.levy) return null;
    if (k.designated.includes(names[0])) return { look: 'on', why: null };
    const room = this.owed(k) - k.levied.length - k.designated.length;
    if (room <= 0) return { look: 'grey', why: t.full };
    if (names.length > room) return { look: 'grey', why: t.pile.replace('{0}', String(names.length)).replace('{1}', String(room)) };
    return { look: 'ok', why: null };
  }
  private armies(n: number): string { const t = T().levy; return n === 1 ? t.army : t.armies.replace('{0}', String(n)); }
  /** What a tap says of a levied, designated or leviable pile; null when there is nothing to say. */
  private levyCaption(names: string[]): string | null {
    const a = this.disc(names[0]), t = T().levy, me = this.opt.seat; if (!a) return null;
    const say = (s: string, ...v: string[]) => v.reduce((r, x, i) => r.replace(`{${i}}`, x), s), n = this.armies(names.length);
    if (a.levy) return a.levy === me ? say(t.from, n, this.realmPlace(a.owner)) : a.owner === me ? say(t.yours, n, this.realmPlace(a.levy)) : say(t.by, n, this.realmPlace(a.owner), this.realmPlace(a.levy));
    const by = this.ct.contracts.find((k) => k.designated.includes(a.name)); if (!by && a.owner === me) return null;
    if (by && by.vassal === me) return say(t.named, n, this.realmPlace(by.lord));
    const l = this.levyLook(names); if (!l) return null;
    return l.why ?? say(l.look === 'on' ? t.ofDone : t.of, n, this.realmPlace(a.owner));
  }
  private levyStackAt(p: { x: number; y: number }): Stack | null {
    let best: Stack | null = null, bd = 1e9;
    for (const g of this.stacks) {
      if (g.ours || (!g.list[0].levy && !this.levyContract([g.list[0].name]))) continue;
      const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < Math.max(HIT, g.r + 6) && d < bd) { best = g; bd = d; }
    }
    return best;
  }
  /** Under the pile, clear of its chips. */
  private caption(text: string, g: Stack) { this.drawToast(text, g.x, g.y + g.r + (text.length > 36 ? 62 : 46)); }
  private drawLevyRing(names: string[]) {
    const g = this.stackOf(names); if (!g) return;
    const ctx = this.ctx, l = this.levyLook(names), R = Math.max(g.r, 17) + CHIP_R + 14, a = (g.x < R + CHIP_R + 6 ? -55 : -125) * Math.PI / 180;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.levyRing(g, true);
    if (l) {
      const x = Math.max(CHIP_R + 4, Math.min(this.cw - CHIP_R - 4, g.x + R * Math.cos(a))), y = g.y - 5 + R * Math.sin(a);
      drawLevyChip(ctx, x, y, l.look, this.keyColor(this.disc(names[0]).owner));
      this.hits.push({ x, y, r: CHIP_R + 7, act: () => { if (l.look !== 'grey') void this.setLevy(names, l.look !== 'on'); else if (l.why) this.say(l.why); }, name: l.look === 'on' ? T().hover.unlevy : T().hover.levy, why: l.why });
    }
    if (this.toast && performance.now() > this.toast.until) this.toast = null;
    const text = this.toast?.text ?? this.levyCaption(names); if (text) this.caption(text, g);
  }
  private levyRing(g: Stack, strong: boolean) {
    const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.arc(g.x, g.y + 1, g.r + (strong ? 6 : 5), 0, 6.2832);
    ctx.strokeStyle = 'rgba(46,33,18,.75)'; ctx.lineWidth = strong ? 6.5 : 5; ctx.stroke(); ctx.strokeStyle = '#F2B92C'; ctx.lineWidth = strong ? 4 : 2.6; if (!strong) ctx.setLineDash([7, 4]); ctx.stroke(); ctx.restore();
  }
  /** The mark of every designated army (its liege and its vassal see it); while a levy is being designated, the armies that may still be taken are ringed in gold. */
  private drawLevies() {
    const ctx = this.ctx, k = Math.max(0.8, Math.min(1.5, this.view.s / 30)), seen = new Set<string>(); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const c of this.ct.contracts) for (const n of c.designated) {
      const g = this.stackOf([n]); if (!g || seen.has(g.pk) || this.disc(n)?.levy) continue; seen.add(g.pk);
      const busy = g.list.some((a: any) => this.orders.some((q) => q.army === a.name && (q.op === 'flag' || q.op === 'disband')));     // the banner and disband marks stand there
      drawLevyMark(ctx, g.x + g.r * 0.8 + 8 + (busy ? 35 : 11) * k, g.y - g.r * 0.8 - 8 * k, k, this.keyColor(this.disc(n).owner));
    }
    if (!this.levying) return;
    const c = this.ct.contracts.find((q) => q.tid === this.levying); if (!c || this.owed(c) <= c.levied.length + c.designated.length) return;
    for (const g of this.stacks) { const a = g.list[0]; if (a.owner === c.vassal && !a.levy && !c.designated.includes(a.name) && !this.levyNames?.includes(a.name)) this.levyRing(g, false); }
  }
  /** Designate a pile, or take it back: shown at once, the server is told, and if it refuses the map goes back. */
  private async setLevy(names: string[], on: boolean) {
    const k = this.levyContract(names); if (!k || this.acting || !this.opt.token) return;
    const was = this.ct, now: Contract = { ...k, designated: on ? [...k.designated, ...names] : k.designated.filter((n) => !names.includes(n)) };
    this.acting = true; navigator.vibrate?.(20); this.toast = null;
    this.setContracts({ contracts: was.contracts.map((c) => (c.tid === k.tid ? now : c)), next: on ? was.next : was.next.filter((n) => !names.includes(n)) });
    try {
      const r = await api.contractAct(this.opt.seat, this.opt.token, on ? { act: 'levy', army: names[0], title: k.tid } : { act: 'unlevy', army: names[0] });
      if (!on) this.dropOrders(names);
      this.setContracts(r); this.opt.onContracts?.(r);
    } catch (e: any) { this.setContracts(was); this.levyNames = names; this.say(e?.message || String(e)); }
    finally { this.acting = false; }
  }
  private dropOrders(names: string[]) { const kept = this.orders.filter((q) => !q.army || !names.includes(q.army)); if (kept.length !== this.orders.length) { this.orders = kept; this.changed(); } }
  private askRelease(names: string[]) {
    const a = this.disc(names[0]), k = this.levyContract(names); if (!a) return;
    this.pop = null; this.toast = null; this.opt.onAsk?.({ kind: 'release', names, owner: a.owner, place: this.realmPlace(a.owner), owed: k ? this.owed(k) : 0 });
  }
  /** Release a levied pile now (after the written confirmation). */
  async release(names: string[]) {
    if (this.acting || !this.opt.token) return;
    const ds = names.map((n) => this.disc(n)).filter(Boolean), was = ds.map((d: any) => d.levy), ct = this.ct;
    this.acting = true; navigator.vibrate?.(30);
    for (const d of ds) { d.levy = null; d.goto = null; }
    this.setContracts({ ...ct, contracts: ct.contracts.map((c) => ({ ...c, levied: c.levied.filter((n) => !names.includes(n)) })) });
    try {
      const r = await api.contractAct(this.opt.seat, this.opt.token, { act: 'release', army: names[0] });
      this.dropOrders(names); this.setContracts(r); this.opt.onContracts?.(r);
    } catch (e: any) { ds.forEach((d: any, i: number) => (d.levy = was[i])); this.setContracts(ct); this.select([names[0]]); this.say(e?.message || String(e)); }
    finally { this.acting = false; }
  }
  /** The piles of a vassal that may be, or are, designated under this contract, from west to east. */
  private levyPiles(tid: string): string[][] {
    const c = this.ct.contracts.find((k) => k.tid === tid); if (!c || !this.S) return [];
    const seen = new Set<string>(), out: string[][] = [];
    for (const d of [...this.S.state.discs].filter((a: any) => a.owner === c.vassal && !a.levy).sort((a: any, b: any) => a.x - b.x)) { if (seen.has(d.name)) continue; const g = this.pileNames(d.name); g.forEach((n) => seen.add(n)); out.push(g); }
    return out;
  }
  /** "Designate the levy" in the Vassals book: the map shows the vassal's armies. False when there is none. */
  startLevy(tid: string): boolean {
    const piles = this.levyPiles(tid); if (!piles.length) return false;
    this.select(null); this.levying = tid; this.tellLevy();
    const xy = piles.map((g) => this.disc(g[0])).map((d: any) => [d.x / D, d.y / D]), xs = xy.map((q) => q[0]), ys = xy.map((q) => q[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 4, h = Math.max(...ys) - Math.min(...ys) + 7;
    this.flyTo((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2 - 0.5, Math.max(14, Math.min(36, this.cw / w, this.ch / h)), 900);
    return true;
  }
  /** The arrows of the strip: the next pile, centred and picked. */
  stepLevy(dir: 1 | -1) {
    if (!this.levying) return; const piles = this.levyPiles(this.levying); if (!piles.length) return;
    const cur = this.levyNames?.[0] ?? [...this.sel][0], at = piles.findIndex((g) => g.includes(cur)), g = piles[at < 0 ? (dir > 0 ? 0 : piles.length - 1) : (at + dir + piles.length) % piles.length], d = this.disc(g[0]);
    this.select(null); if (this.isOurs(d)) this.select([g[0]]); else this.levyNames = g;
    this.flyTo(d.x / D, d.y / D, Math.max(this.view.s, 28), 600);
  }
  endLevy() { if (!this.levying) return; this.levying = null; this.levyNames = null; this.opt.onLevy?.(null); this.schedule(); }
  private tellLevy() {
    const c = this.levying && this.ct.contracts.find((k) => k.tid === this.levying); if (!c) return;
    this.opt.onLevy?.({ tid: c.tid, place: this.place(c.tid), n: c.designated.length + c.levied.length, of: this.owed(c) });
  }
  /** The seat of a title, centred (the Vassals book: "See on map"). */
  showTitle(tid: string) { const b = this.building(this.titles()[tid]?.seat); if (!b) return; this.select(null); this.bsel = b.id; this.flyTo(b.x / D, b.y / D, Math.max(this.view.s, 22), 900); }

  private hitAt(p: { x: number; y: number }): Hit | null {
    let best: Hit | null = null, bd = 1e9;
    for (const h of this.hits) { const d = Math.hypot(h.x - p.x, h.y - p.y); if (d <= h.r && d < bd) { best = h; bd = d; } }
    return best;
  }

  // ---------- serment (pledge): titres, lettres, liens ----------
  private titles(): Record<string, any> { return this.S?.state.led?.titles || {}; }
  private building(id: number) { return this.S?.state.structures.find((b: any) => b.id === id); }
  private titlesSeatedAt(id: number): string[] { const T = this.titles(); return Object.keys(T).filter((k) => T[k].seat === id).sort((a, b) => T[b].rank - T[a].rank); }
  /** A title and every title below it. */
  private covered(tid: string): string[] {
    const T = this.titles(), out = [tid];
    for (let i = 0; i < out.length; i++) for (const k in T) if (String(T[k].parent) === out[i] && !out.includes(k)) out.push(k);
    return out;
  }
  private liegeOf(tid: string): any { const T = this.titles(), p = T[tid]?.parent; return p == null ? null : T[p] || null; }
  /** The castle that stands for a realm: the seat of its highest title, else any of its buildings. */
  private capitalOf(realm: string) {
    const T = this.titles(), best = Object.keys(T).filter((k) => T[k].holder === realm).sort((a, b) => T[b].rank - T[a].rank)[0];
    return (best && this.building(T[best].seat)) || this.S?.state.structures.find((b: any) => b.owner === realm);
  }
  /** Province of every cell (8 per d), from the state's RLE. */
  private grid(): Int16Array {
    if (!this.provGrid) { const gw = this.WD * 8, a = this.S!.state.prov, g = new Int16Array(gw * gw); let k = 0; for (let i = 0; i < a.length; i += 2) { g.fill(a[i], k, k + a[i + 1]); k += a[i + 1]; } this.provGrid = g; }
    return this.provGrid;
  }
  /** Province names along their provinces (Sandbox 2 style), shown once the zoom makes them readable. */
  private drawProvinceNames() {
    const st = this.S!.state; if (!st.prov || !st.led?.provinces || !this.WD) return;
    if (!this.labels) this.labels = layoutNames(this.grid(), this.WD * 8, st.led.provinces, (id) => { const b = this.building(id); return b ? { x: b.x / D, y: b.y / D } : null; });
    drawNames(this.ctx, this.labels, this.view, this.cw, this.ch, (owner) => {
      const c = hslRgb(hueDeg(Math.max(0, this.keys.indexOf(owner))), .58, .47).map((v) => Math.round(v * 0.7));   // the owner's colour, 30 % darker
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    });
  }
  private provincesOf(tid: string): { shape: Shape; n: number } {
    let hit = this.lit.get(tid); if (hit) return hit;
    const gw = this.WD * 8, grid = this.grid();
    const T = this.titles(), ids = new Set<number>(this.covered(tid).map((k) => T[k].province).filter((p) => p != null).map(Number));
    const cells: number[] = []; for (let c = 0; c < grid.length; c++) if (ids.has(grid[c])) cells.push(c);
    hit = { shape: cellShape(cells, gw), n: ids.size }; this.lit.set(tid, hit); return hit;
  }
  private endPledge() {
    if (this.offering || this.reading || this.addressing) this.opt.onHint?.(null);
    if (this.thirdPick) { this.thirdPick = null; this.opt.onHint?.(null); }
    this.addressing = false; this.offering = null; this.reading = null; this.bsel = null; this.choosing = null; this.schedule();
  }
  /** New letter from the drawer: the next tap on another player's castle names the recipient. */
  pickRecipient() { this.endPledge(); this.select(null); this.addressing = true; this.opt.onHint?.('pickRecipient'); this.schedule(); }
  /** An offer needs a third realm: the next tap on the castle of any realm not in `exclude` names it; a tap anywhere else gives up (null). */
  pickRealm(exclude: string[], done: (realm: string | null) => void) { this.endPledge(); this.select(null); this.thirdPick = { exclude, done }; this.opt.onHint?.('pickThird'); this.schedule(); }
  /** Drop whatever pledge gesture is under way (after the card is answered). */
  clearPledge() { this.endPledge(); }

  /** My own title is picked: next, the liege's castle. */
  private offer(tid: string) {
    const open = this.pledges.find((p) => p.tid === tid && p.from === this.opt.seat);
    if (open) { this.tapLetter(open); return; }          // already pledged: the only move is to withdraw it
    this.select(null); this.offering = tid; this.opt.onHint?.('pickLiege'); this.schedule();
  }
  private askPledge(to: string) {
    const tid = this.offering!, T = this.titles(), L = this.liegeOf(tid);
    this.opt.onAsk?.({ kind: 'pledge', title: tid, name: T[tid].name, to, provinces: this.provincesOf(tid).n,
      leaves: L && L.holder !== this.opt.seat && L.holder !== to ? L.holder : null, ownLiege: L && L.holder === this.opt.seat ? L.name : null });
  }
  private tapLetter(p: Pledge) {
    const T = this.titles();
    this.select(null);
    if (p.from === this.opt.seat) { this.opt.onAsk?.({ kind: 'withdraw', id: p.id, name: T[p.tid]?.name || '', to: p.to }); return; }
    this.reading = p; this.opt.onHint?.('pickTitle'); this.schedule();
  }
  private askAccept(target: string) {
    const p = this.reading!, T = this.titles(), L = this.liegeOf(p.tid);
    this.opt.onAsk?.({ kind: 'accept', id: p.id, target, targetName: T[target].name, from: p.from, name: T[p.tid].name, provinces: this.provincesOf(p.tid).n,
      leaves: L && L.holder !== this.opt.seat ? L.holder : null });
  }
  private buildingAt(p: { x: number; y: number }): any {
    let best: any = null, bd = 1e9; const s = this.view.s;
    for (const b of this.S!.state.structures) {
      const d = Math.hypot(this.X(b.x / D) - p.x, this.Y(b.y / D) - 0.35 * s - p.y);
      if (d < Math.max(HIT, 0.9 * s) && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  private shield(realm: string): HTMLImageElement {
    const i = Math.max(0, this.keys.indexOf(realm));
    let im = this.shields.get(i);
    if (!im) { im = new Image(); im.onload = () => this.schedule(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Pieces.armsSVG(i, hueDeg(i), 64)); this.shields.set(i, im); }
    return im;
  }
  /** A row of title shields, each with its name, centred above (cx, y). act: what a tap on a shield does (none = shown only). */
  private drawTitles(tids: string[], cx: number, y: number, act?: (tid: string) => void) {
    const ctx = this.ctx, T = this.titles(), w = 92, tot = tids.length * w;
    const x0 = Math.max(4, Math.min(this.cw - tot - 4, cx - tot / 2)), top = Math.max(54, y);
    tids.forEach((tid, k) => {
      const x = x0 + k * w + w / 2, t = T[tid], im = this.shield(t.holder);
      if (im.complete && im.naturalWidth) ctx.drawImage(im, x - 15, top, 30, 35);
      ctx.save(); ctx.font = '11px "IM Fell English", serif'; ctx.textAlign = 'center';
      const [kind, ...rest] = String(t.name).split(' of '), lines = rest.length ? [kind + ' of', rest.join(' of ')] : [kind];
      const lw = Math.min(w - 4, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 10);
      ctx.fillStyle = 'rgba(244,234,208,.94)'; ctx.fillRect(x - lw / 2, top + 44, lw, lines.length * 12 + 5);
      ctx.fillStyle = INK; lines.forEach((l, n) => ctx.fillText(l, x, top + 55 + n * 12, w - 8)); ctx.restore();
      if (act) this.hits.push({ x, y: top + 34, r: 40, act: () => act(tid) });   // shield and name
    });
  }
  private cord(a: any, b: any, color: string, strong: boolean) {
    const ctx = this.ctx, x0 = this.X(a.x / D), y0 = this.Y(a.y / D), x1 = this.X(b.x / D), y1 = this.Y(b.y / D);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - Math.min(60, Math.hypot(x1 - x0, y1 - y0) * 0.18);
    ctx.save(); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(46,33,18,.55)'; ctx.lineWidth = strong ? 4.5 : 3; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = strong ? 2.5 : 1.5; ctx.stroke(); ctx.restore();
  }
  /** Allegiance on the map: pennants on vassal castles, cords, sealed letters, title shields and the pledge seal. */
  private drawAllegiance() {
    if (!this.S) return;
    const ctx = this.ctx, s = this.view.s, T = this.titles(), me = this.opt.seat;
    const quiet = !!(this.fan || this.pop || this.picking);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (s >= 9) for (const tid in T) {                  // a vassal's seat carries its liege's arms
      const L = this.liegeOf(tid), b = this.building(T[tid].seat); if (!L || !b || L.holder === T[tid].holder) continue;
      const x = this.X(b.x / D) + 0.7 * s, y = this.Y(b.y / D) - 0.9 * s, w = Math.max(14, Math.min(24, 0.7 * s)), im = this.shield(L.holder);
      if (im.complete && im.naturalWidth) ctx.drawImage(im, x - w / 2, y - w / 2, w, w * 1.15);
    }
    const lit = this.offering || this.reading?.tid;
    if (lit && T[lit]) this.paintShape(this.provincesOf(lit).shape, Math.max(0, this.keys.indexOf(T[lit].holder)), 0.38, 2.6, false);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bsel = this.bsel != null ? this.building(this.bsel) : null;
    // (gold cords to the liege and vassals of a tapped castle removed 11 Dec: allegiance is not shown on the map yet)
    const stacked: Record<string, number> = {};
    for (const p of can('pledge') ? this.pledges : []) {     // pledging closed in this profile: no letters
      const t = T[p.tid], from = t && this.building(t.seat), to = this.capitalOf(p.to); if (!from || !to) continue;
      this.cord(from, to, '#F4EAD0', false);
      if (p.from === me) continue;                      // my own pledge: the cord only; I withdraw it at my castle (barred knight), the envelope is for the liege
      const k = (stacked[to.id] = (stacked[to.id] || 0) + 1) - 1;
      const x = this.X(to.x / D) - Math.max(26, 0.9 * s) - k * 34, y = this.Y(to.y / D) - Math.max(20, 0.8 * s);
      drawLetter(ctx, x, y, this.reading?.id === p.id);
      if (!quiet) this.hits.push({ x, y, r: 22, act: () => this.tapLetter(p) });
    }
    if (quiet) return;
    if (this.reading) {                                 // my titles, any of which may receive it
      const cap = this.capitalOf(me), mine = Object.keys(T).filter((k) => T[k].holder === me).sort((a, b) => T[b].rank - T[a].rank);
      if (cap) this.drawTitles(mine, this.X(cap.x / D), this.Y(cap.y / D) - Math.max(20, 0.8 * s) - 108, (tid) => this.askAccept(tid));
    }
    if (!bsel) return;
    const bx = this.X(bsel.x / D), by = this.Y(bsel.y / D), tids = this.titlesSeatedAt(bsel.id);
    const above = by - Math.max(22, 0.9 * s) - (this.sel.size ? 128 : 80);       // clear of the order ring when the garrison is selected too
    if (bsel.owner === me && can('raise') && !this.offering && !this.reading) {      // my garrison or castle: the Raise chip (an order), at the lower right (upper left near the screen's left edge)
      const R = Math.max(54, 0.75 * s + CHIP_R + 12), ang = (bx < 84 ? 112 : 22) * Math.PI / 180;
      const x = Math.max(CHIP_R + 4, Math.min(this.cw - CHIP_R - 4, bx + R * Math.cos(ang))), y = Math.max(CHIP_R + 60, Math.min(this.ch - CHIP_R - 4, by + R * Math.sin(ang)));
      if (this.raiseOrder(bsel.id)) drawCancelRaiseChip(ctx, x, y); else drawRaiseChip(ctx, x, y, this.raiseLook(bsel).look);   // an army is ordered here: the chip turns square and takes the order back
      this.hits.push({ x, y, r: CHIP_R + 7, act: () => this.tapRaise(bsel), name: this.raiseOrder(bsel.id) ? T().hover.unraise : T().hover.raise, why: this.raiseOrder(bsel.id) ? null : this.raiseLook(bsel).why });
      if (this.toast && !this.sel.size) {                                           // the ring draws the toast when an army is selected; otherwise it is drawn here
        if (performance.now() > this.toast.until) this.toast = null; else this.drawToast(this.toast.text, bx, Math.max(60, by - Math.max(22, 0.9 * s) - 60));
      }
    }
    if (bsel.owner !== me && !this.offering && !this.reading && !(this.sel.size && this.ringOpen) && can('letters')) {   // another player's castle: the envelope chip
      const side = bx + 46 > this.cw - CHIP_R - 4 ? -46 : 46, wx = bx + side, wy = by - 4, to = bsel.owner;   // beside the castle, under the title shields
      drawWriteChip(ctx, wx, wy);
      this.hits.push({ x: wx, y: wy, r: CHIP_R + 7, act: () => { this.select(null); this.bsel = null; this.schedule(); this.opt.onWrite?.(to, true); }, name: T().hover.write });
      if (can('agreements')) {                         // the scroll chip, just below the envelope: an offer to sign
        const oy = wy + 2 * CHIP_R + 8 > this.ch - 70 ? wy - 2 * CHIP_R - 8 : wy + 2 * CHIP_R + 8;   // above it when the drawer's handle would hide it
        drawOfferChip(ctx, wx, oy);
        this.hits.push({ x: wx, y: oy, r: CHIP_R + 7, act: () => { this.select(null); this.bsel = null; this.schedule(); this.opt.onOffer?.(to); }, name: T().hover.offer });
      }
    }
    if (!can('pledge')) { if (tids.length) this.drawTitles(tids, bx, above); return; }   // pledging closed in this profile: the titles, nothing to tap
    if (bsel.owner === me) {                            // my castle: the knight chip (an act); once a title here is pledged, the barred knight withdraws it
      const R = 54, at = (a: number) => [Math.min(this.cw - CHIP_R - 4, bx + R * Math.cos(a)), Math.max(CHIP_R + 60, by + R * Math.sin(a))];
      const open = (t: string) => this.pledges.find((p) => p.tid === t && p.from === me);
      const free = tids.filter((t) => !open(t)), sworn = tids.filter((t) => open(t));
      const both = free.length > 0 && sworn.length > 0;
      if (free.length || !tids.length) {
        const [x, y] = at(both ? -1.15 : -0.8);
        drawPledgeChip(ctx, x, y, tids.length ? 'ok' : 'grey');
        this.hits.push({ x, y, r: CHIP_R + 7, act: () => this.tapKnight(free, 'pledge'), name: T().hover.pledge });
      }
      if (sworn.length) {
        const [x, y] = at(both ? -0.45 : -0.8);
        drawUnpledgeChip(ctx, x, y);
        this.hits.push({ x, y, r: CHIP_R + 7, act: () => this.tapKnight(sworn, 'withdraw'), name: T().hover.unpledge });
      }
      const list = this.choosing === 'pledge' ? free : this.choosing === 'withdraw' ? sworn : [];
      if (list.length > 1) this.drawTitles(list, bx, above, (tid) => { const how = this.choosing; this.choosing = null; how === 'withdraw' ? this.tapLetter(open(tid)!) : this.offer(tid); });
    } else if (tids.length) this.drawTitles(tids, bx, above, this.offering ? () => this.askPledge(bsel.owner) : () => this.opt.onHint?.('startOwn'));
  }
  // ---------- raise an army (order over one's own garrison or castle) ----------
  private raiseOrder(id: number) { return this.orders.find((q) => q.op === 'raise' && Number(q.building) === id); }
  /** The Raise chip's look: gold when an army is ordered here, parchment when it may be, grey (with the reason) when not or while the server is asked. */
  private raiseLook(b: any): { look: ChipLook; why: string | null } {
    if (this.raiseOrder(b.id)) return { look: 'on', why: null };
    const key = b.id + '|' + (this.S?.turn ?? 0);
    if (this.raiseAv.key === key && this.raiseAv.st) { const st = this.raiseAv.st; return st.ok ? { look: 'ok', why: null } : { look: 'grey', why: st.why }; }
    if (this.opt.token && this.raiseAsked !== key) {
      this.raiseAsked = key;
      api.availRaise(this.opt.seat, this.opt.token, b.id, this.orders)
        .then((r) => { this.raiseAv = { key, st: r.raise }; this.schedule(); })
        .catch(() => setTimeout(() => { if (this.raiseAsked === key) { this.raiseAsked = ''; this.schedule(); } }, 4000));   // offline: ask again a little later
    }
    return { look: 'grey', why: T().ring.loading };
  }
  /** Tap on the Raise chip: order an army here; tap again (gold) to cancel. Several buildings may each raise one. */
  private tapRaise(b: any) {
    const o = this.raiseOrder(b.id);
    if (o) { this.orders = this.orders.filter((q) => q !== o); this.toast = null; this.changed(); return; }
    const rl = this.raiseLook(b);
    if (rl.look !== 'ok') { if (rl.why) this.say(rl.why); return; }
    this.orders = [...this.orders, { op: 'raise', building: b.id }];
    this.raiseAv = { key: '', st: null };
    this.say(T().ring.raiseOrdered.replace('{0}', T().ring.kinds[b.kind] ? T().ring.kinds[b.kind].toLowerCase() : 'castle'));
    this.changed();
  }
  /** Pending raises: the chip's spearman on a parchment round, beside every building of mine that is to raise an army when the turn ends. */
  private drawRaiseMarks() {
    if (!this.S || !can('raise')) return;
    const marks = this.orders.filter((q) => q.op === 'raise').map((q) => this.building(Number(q.building))).filter((b) => b && b.owner === this.opt.seat);
    if (!marks.length) return;
    const ctx = this.ctx, s = this.view.s, k = Math.max(0.8, Math.min(1.5, s / 30));
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const b of marks) drawRaiseMark(ctx, this.X(b.x / D) - Math.max(18, 0.85 * s + 8), this.Y(b.y / D) - Math.max(14, 0.7 * s), k);
  }

  /** A knight chip: pledge one of the free titles seated at this castle, or (barred knight) withdraw one under way. */
  private tapKnight(tids: string[], how: 'pledge' | 'withdraw') {
    if (!tids.length) { this.say(T().pledge.noTitle); return; }
    if (tids.length === 1) {
      this.choosing = null;
      if (how === 'pledge') this.offer(tids[0]);
      else { const p = this.pledges.find((q) => q.tid === tids[0] && q.from === this.opt.seat); if (p) this.tapLetter(p); }
      return;
    }
    this.choosing = this.choosing === how ? null : how; this.schedule();
  }

  // ---------- gestes ----------
  /** A pile: everything that stands on one spot or in one castle, whoever it belongs to (each realm's armies are a stack of their own). */
  private pileOf(g: Stack): Stack[] { return this.stacks.filter((q) => q.pk === g.pk); }
  private pileSize(g: Stack): number { return this.pileOf(g).reduce((t, q) => t + q.list.length, 0); }
  /** The name of every army of a pile: mine a1, a2…, the next realm's b1, b2…, a third realm's c1, c2… (by army number). The army on top of my stack is a1. */
  private pileIds(pile: Stack[]): Map<string, { id: string; owner: string }> {
    const seat = this.opt.seat, realms = [...new Set(pile.map((q) => q.owner))].sort((x, y) => (x === seat ? -1 : y === seat ? 1 : this.keys.indexOf(x) - this.keys.indexOf(y)));
    const out = new Map<string, { id: string; owner: string }>(), first = realms.includes(seat) ? 0 : 1;
    realms.forEach((r, k) => pile.filter((q) => q.owner === r).flatMap((q) => q.list.map((a: any) => a.name as string)).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }))
      .forEach((n, j) => out.set(n, { id: 'abcdefgh'[first + k] + (j + 1), owner: r })));
    return out;
  }
  /** The army on top of one of my stacks: the first of them, a1. */
  private topArmy(g: Stack): string { return g.list.map((a: any) => a.name as string).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }))[0]; }
  private ownStackAt(p: { x: number; y: number }): Stack | null {
    let best: Stack | null = null, bd = 1e9;
    for (const g of this.stacks) {
      if (!g.ours) continue;
      const d = Math.hypot(g.x - p.x, g.y - p.y);
      if (d < Math.max(HIT, g.r + 6) && d < bd) { best = g; bd = d; }
    }
    return best;
  }
  /** Armées choisies dont la croix de destination est sous le doigt (la plus proche d'abord). */
  private crossAt(p: { x: number; y: number }): string[] {
    if (!this.S) return [];
    const hits: { n: string; d: number }[] = [];
    for (const a of this.S.state.discs) {
      if (!this.isOurs(a) || !this.sel.has(a.name)) continue;
      const t = this.destination(a.name); if (!t) continue;
      const d = Math.hypot(this.X(t[0]) - p.x, this.Y(t[1]) - p.y);
      if (d < HIT) hits.push({ n: a.name, d });
    }
    return hits.sort((u, v) => u.d - v.d).map((h) => h.n);
  }

  // ---------- the mouse, when no button is held: names, and why a chip is grey ----------
  private hovered = '';
  private tell(h: Hover | null) { const k = h ? [h.title, h.text, Math.round(h.x), Math.round(h.y)].join('|') : ''; if (k === this.hovered) return; this.hovered = k; this.opt.onHover?.(h); }
  private leave = () => this.tell(null);
  private hover(p: { x: number; y: number }) {
    const t = T().hover, hit = this.hitAt(p), c = this.canvas.style;
    if (hit) {                                        // the note stands on the outer side of the ring, so it hides neither the army nor the other chips
      const ring = this.sel.size ? this.stackOf([...this.sel]) : null, at = this.sel.size ? ring?.x : this.S!.state.structures.find((b: any) => b.id === this.bsel)?.x, mid = this.sel.size || at == null ? at : this.X(at / D);
      c.cursor = 'pointer'; this.tell(hit.name ? { x: hit.x, y: hit.y, r: hit.r, title: hit.name, text: hit.why ?? '', chip: true, left: mid == null ? undefined : hit.x < mid && hit.x > 260 || hit.x > this.cw - 260, below: Math.max(hit.y, ring?.y ?? 0) + 108 } : null); return;
    }
    const own = this.grabAt(p), b = this.buildingAt(p);
    let g: Stack | null = null, d0 = 1e9;
    for (const q of this.stacks) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < q.r + 3 && d < d0) { g = q; d0 = d; } }
    c.cursor = own ? 'grab' : g || b ? 'pointer' : '';
    if (g) {
      const a = g.list[0], n = g.list.length, flag = this.shownKey(a), lev = this.levyCaption(g.list.map((q: any) => q.name));
      const text = lev ?? (flag !== (a.levy || a.owner) ? t.under.replace('{0}', realmName(this.S!.state, flag)) : '');
      this.tell({ x: g.x, y: g.y, r: g.r, title: (n > 1 ? t.armies.replace('{1}', String(n)) : t.army).replace('{0}', realmName(this.S!.state, a.levy || a.owner)), text, chip: false }); return;
    }
    if (b) {
      const kind = (t.kinds as Record<string, string>)[b.kind] ?? '', who = realmName(this.S!.state, b.owner), place = b.name || who;
      this.tell({ x: this.X(b.x / D), y: this.Y(b.y / D), r: 0.75 * this.view.s, title: kind.replace('{0}', place), text: place === who ? '' : t.held.replace('{0}', who), chip: false }); return;
    }
    this.tell(null);
  }
  /** Escape: gives up whatever is under way on the map, and lets the armies go. */
  escape() {
    const third = this.thirdPick; if (third) { this.thirdPick = null; this.opt.onHint?.(null); third.done(null); return; }
    if (this.levying) this.endLevy();
    this.fan = null; this.preview = null; this.select(null);
  }

  private down = (e: PointerEvent) => {
    if (!this.S) return; this.tell(null);
    cancelAnimationFrame(this.introRaf);
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.local(e); this.pts.set(e.pointerId, p);
    this.opt.onTouchMap?.();
    const hh = this.pts.size === 1 ? this.hitAt(p) : null;
    if (hh) { this.mode = 'chip'; this.g0 = { p, moved: false, t: performance.now() }; return; }
    if (this.pts.size === 2) {                       // deuxième doigt: zoom, on oublie l’appui en cours
      this.preview = null; clearTimeout(this.lp); this.fan = null; cancelAnimationFrame(this.edgeRaf);
      const [a, b] = [...this.pts.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.mode = 'pinch'; this.g0 = { dist: Math.hypot(a.x - b.x, a.y - b.y), w: this.toWorld(mid.x, mid.y), s: this.view.s };
      this.schedule(); return;
    }
    if (this.pts.size > 2) return;
    clearTimeout(this.lp); this.lp = window.setTimeout(this.longPress, 480);
    const grab = this.grabAt(p);
    if (grab) { this.mode = grab.kind; this.g0 = { p, moved: false, long: false, kind: grab.kind, names: grab.names, touch: e.pointerType === 'touch', fromFan: !!grab.fromFan }; return; }
    this.mode = 'pan'; this.g0 = { p, vx: this.view.x, vy: this.view.y, moved: false, long: false };
  };
  /** What a press can drag: the cross of a selected army's march (its destination moves), or one of my armies (a new march).
   *  None while another gesture is under way (banner pick, pledge, a pile's fan, a pop-up). */
  private grabAt(p: { x: number; y: number }): { kind: 'army' | 'cross'; names: string[]; fromFan?: boolean } | null {
    if (this.picking || this.offering || this.reading || this.pop) return null;
    if (this.fan) return null;                                   // the pile's fan only shows the pile and picks an army: nothing is dragged out of it
    const st = this.ownStackAt(p), cross = this.crossAt(p);
    if (cross.length) {
      const t = this.destination(cross[0])!;
      if (!st || Math.hypot(this.X(t[0]) - p.x, this.Y(t[1]) - p.y) <= Math.hypot(st.x - p.x, st.y - p.y)) return { kind: 'cross', names: cross };
    }
    if (!st) return null;
    const picked = st.list.filter((a: any) => this.sel.has(a.name)).map((a: any) => a.name);
    return { kind: 'army', names: picked.length ? picked : st.list.map((a: any) => a.name) };   // a drag moves the army picked in this pile; none picked: the whole stack
  }
  /** Destination under the finger, in d. On a touch screen it floats above the finger so the finger does not hide it. */
  private dragPoint(p: { x: number; y: number }, touch: boolean): [number, number] {
    return this.toWorld(p.x, Math.max(0, p.y - (touch ? FINGER_LIFT : 0)));
  }
  /** The stack where these armies stand now (on screen). */
  private stackOf(names: string[]): Stack | null { return this.stacks.find((q) => q.list.some((a: any) => names.includes(a.name))) ?? null; }
  /** The finger is in the band along the screen edge: the map scrolls toward it while the march is dragged. */
  private edgeScroll() {
    cancelAnimationFrame(this.edgeRaf);
    const step = () => {
      const g = this.g0; if (!g || !g.moved || (this.mode !== 'army' && this.mode !== 'cross') || !g.last) return;
      const p = g.last, sp = (d: number) => d < EDGE ? Math.min(1, (EDGE - d) / EDGE) * 9 : 0;
      const dx = sp(this.cw - p.x) - sp(p.x), dy = sp(this.ch - p.y) - sp(p.y);
      if (!dx && !dy) return;
      const vx = this.view.x, vy = this.view.y;
      this.view.x += dx / this.view.s; this.view.y += dy / this.view.s; this.clamp();
      if (this.view.x === vx && this.view.y === vy) return;                   // already at the limit
      const w = this.dragPoint(p, g.touch); this.preview = { armies: g.names, x: w[0], y: w[1] }; this.schedule();
      this.edgeRaf = requestAnimationFrame(step);
    };
    this.edgeRaf = requestAnimationFrame(step);
  }
  private move = (e: PointerEvent) => {
    if (!this.pts.has(e.pointerId)) { if (e.pointerType === 'mouse' && this.opt.onHover && this.S) this.hover(this.local(e)); return; }
    const p = this.local(e); this.pts.set(e.pointerId, p);
    const g = this.g0; if (!g) return;
    if (this.mode === 'chip') { if (Math.hypot(p.x - g.p.x, p.y - g.p.y) > 10) g.moved = true; return; }
    if (this.mode === 'pinch' && this.pts.size >= 2) {
      const [a, b] = [...this.pts.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist = Math.hypot(a.x - b.x, a.y - b.y);
      this.view.s = g.s * dist / Math.max(1, g.dist); this.clamp();
      this.view.x = g.w[0] - mid.x / this.view.s; this.view.y = g.w[1] - mid.y / this.view.s; this.clamp(); this.schedule();
      return;
    }
    if (this.mode === 'army' || this.mode === 'cross') {          // a march being dragged
      if (g.long) return;
      if (!g.moved && Math.hypot(p.x - g.p.x, p.y - g.p.y) <= DRAG_START) return;
      if (!g.moved) {
        clearTimeout(this.lp);
        if (g.kind !== 'cross' && this.refuseMarch(g.names)) { g.long = true; return; }   // another order stands: no arrow, the rest of the gesture is ignored
        g.moved = true; this.toast = null; navigator.vibrate?.(8);
        if (g.fromFan) this.fan = null;                                           // the army is out of the fan: the fan folds, the arrow shows
      }
      g.last = p;
      const w = this.dragPoint(p, g.touch); this.preview = { armies: g.names, x: w[0], y: w[1] }; this.schedule();
      this.edgeScroll();
      return;
    }
    if (!g.moved && Math.hypot(p.x - g.p.x, p.y - g.p.y) > 8) { g.moved = true; clearTimeout(this.lp); if (this.fan) { this.fan = null; this.schedule(); } }
    if (!g.moved || this.mode !== 'pan') return;
    this.view.x = g.vx - (p.x - g.p.x) / this.view.s; this.view.y = g.vy - (p.y - g.p.y) / this.view.s; this.clamp(); this.schedule();
  };
  private up = (e: PointerEvent) => {
    if (!this.pts.has(e.pointerId)) return;
    this.pts.delete(e.pointerId);
    const g = this.g0, mode = this.mode; clearTimeout(this.lp);
    if (mode === 'pinch') { if (!this.pts.size) { this.mode = 'none'; this.g0 = null; } return; }
    this.mode = 'none'; this.g0 = null;
    if (mode === 'chip') { const h = !g.moved && this.hitAt(this.local(e)); if (h) h.act(); return; }
    if (g && (mode === 'army' || mode === 'cross') && g.moved && !g.long) { this.drop(g, this.local(e)); return; }
    if (!g || g.moved || g.long || (mode !== 'pan' && mode !== 'army' && mode !== 'cross')) return;
    this.tap(g.p);
  };
  /** The dragged march is let go: back onto the army = march cancelled; anywhere else = march there (the armies become selected). */
  private drop(g: any, p: { x: number; y: number }) {
    cancelAnimationFrame(this.edgeRaf);
    this.preview = null;
    const names: string[] = g.names, st = this.stackOf(names), w = this.dragPoint(p, g.touch);
    const sx = st ? st.x : -1e9, sy = st ? st.y : -1e9;
    if (Math.hypot(this.X(w[0]) - sx, this.Y(w[1]) - sy) < Math.max(HIT, (st?.r ?? 0) + 6)) {   // brought back home
      for (const n of names) if (this.destination(n)) this.cancelMove(n);
      this.schedule(); return;
    }
    if (this.refuseMarch(names)) return;                                      // never replaces a pending order on the spot
    if (names.length !== this.sel.size || names.some((n) => !this.sel.has(n))) this.select(names);
    for (const n of names) this.setMove(n, w[0], w[1]);
  }
  /** Appui long (le doigt reste immobile): sur une pile = éventail pour en choisir une armée; ailleurs = tout lâcher (équivalent du clic droit). */
  private longPress = () => {
    const g = this.g0; if (!g || g.moved || g.fromFan || (this.mode !== 'pan' && this.mode !== 'army' && this.mode !== 'cross')) return;   // holding an army of the open fan does nothing
    g.long = true;
    const st = this.ownStackAt(g.p);
    if (!this.fan && st && this.pileSize(st) >= 2) { this.openFan(st); navigator.vibrate?.(15); return; }
    if (this.sel.size || this.fan || this.preview) { this.fan = null; this.preview = null; this.select(null); navigator.vibrate?.([10, 30, 10]); }
    this.schedule();
  };
  /** Clic droit (ordinateur) et menu contextuel du long appui: tout lâcher. */
  private ctxMenu = (e: Event) => { e.preventDefault(); this.fan = null; this.preview = null; this.select(null); };
  private openFan(st: Stack) {
    const n = this.pileSize(st), step = Math.min(46, 160 / (n - 1)) * Math.PI / 180, R = 58 + 6 * n;
    const dir = st.y - R - 40 < 60 ? 1 : -1;                  // près du haut de l'écran, l'éventail s'ouvre vers le bas
    const pile = this.pileOf(st), ids = this.pileIds(pile);       // the whole pile, other realms' armies too, each with its name
    const all = pile.flatMap((q) => q.list.map((a: any) => ({ a, q }))).sort((x, y) => ids.get(x.a.name)!.id.localeCompare(ids.get(y.a.name)!.id, undefined, { numeric: true }));
    this.fan = { x: st.x, y: st.y, items: all.map(({ a, q }, k) => {
      const ang = dir * Math.PI / 2 + (k - (all.length - 1) / 2) * step;
      return { name: a.name, label: ids.get(a.name)!.id, mine: q.ours, x: st.x + R * Math.cos(ang), y: st.y + R * Math.sin(ang), i: q.i, fi: q.fi, v: q.v };
    }) };
    const xs = this.fan.items.map((q) => q.x), ys = this.fan.items.map((q) => q.y);       // near an edge the whole fan slides in, so no piece is squeezed over another
    const dx = Math.max(0, 34 - Math.min(...xs)) - Math.max(0, Math.max(...xs) - (this.cw - 34)), dy = Math.max(0, 70 - Math.min(...ys)) - Math.max(0, Math.max(...ys) - (this.ch - 60));
    for (const q of this.fan.items) { q.x += dx; q.y += dy; }
    this.schedule();
  }

  /** Un toucher sans glissement. */
  private tap(p: { x: number; y: number }) {
    if (this.picking) {
      const names = this.picking, k = this.realmTapped(p); this.endPick();
      if (k) this.giveOrder('banner', names, { color: k === this.opt.seat ? 'none' : k });
      else this.say(T().ring.pickNone);
      return;
    }
    if (this.pop) { this.pop = null; this.schedule(); return; }
    if (this.fan) {                                            // éventail ouvert: toucher une armée la choisit, ailleurs le referme
      const hit = this.fan.items.find((it) => Math.hypot(it.x - p.x, it.y - p.y) < 30);
      this.fan = null; if (hit && hit.mine) this.select([hit.name]); else this.schedule();
      return;
    }
    if (this.thirdPick) {                            // looking for the third realm of an offer
      const t = this.thirdPick, b = this.buildingAt(p); this.thirdPick = null; this.opt.onHint?.(null); this.schedule();
      t.done(b && !t.exclude.includes(b.owner) ? b.owner : null);
      return;
    }
    if (this.addressing) {                           // looking for the recipient: a castle of another realm; anything else gives up
      const b = this.buildingAt(p); this.addressing = false; this.opt.onHint?.(null);
      if (b && b.owner !== this.opt.seat) this.opt.onWrite?.(b.owner, false);
      return;
    }
    if (this.offering) {                             // looking for the liege: a castle of another realm; anything else gives up
      const b = this.buildingAt(p);
      if (b && b.owner !== this.opt.seat) { this.askPledge(b.owner); return; } this.endPledge();
      return;
    }
    if (this.reading) { this.endPledge(); return; }
    const had = this.levyNames; this.levyNames = null;
    // drag-move (9 Dec): a tap never orders a march; marching is only by dragging (see grabAt / drop)
    const st = this.ownStackAt(p), cross = this.crossAt(p);
    if (cross.length) {                                          // the cross of a selected army's march: tap = march cancelled
      const t = this.destination(cross[0])!;
      if (!st || Math.hypot(this.X(t[0]) - p.x, this.Y(t[1]) - p.y) <= Math.hypot(st.x - p.x, st.y - p.y)) { for (const n of cross) this.cancelMove(n); return; }
    }
    const mine = (q: Stack) => q.list.some((a: any) => this.sel.has(a.name));
    const b = this.buildingAt(p);                                // a castle shows its titles (mine can then be offered); armies inside are selected too
    const lv = !st && !(can('lower') && this.wearerAt(p)) ? this.levyStackAt(p) : null;      // an army that is not mine to order: a vassal's, for the levy, or a levied one
    if (lv) {
      const names = this.pileNames(lv.list[0].name), again = !!had && had.includes(names[0]);
      if (this.sel.size) this.select(null);
      this.levyNames = again ? null : names; this.lowerNames = null; this.toast = null; this.choosing = null;
      this.bsel = again || this.levying || !b ? null : b.id; this.schedule(); return;
    }
    if (b && !(b.owner !== this.opt.seat && can('lower') && this.wearerAt(p))) {
      if (st && st.inb === b) {
        if (mine(st)) { this.select(null); return; }
        this.select([this.topArmy(st)]); this.bsel = b.id; if (this.pileSize(st) >= 2) this.opt.onTip?.('stack'); this.schedule(); return;
      }
      if (!st) { const was = this.bsel === b.id; if (this.sel.size) this.select(null); this.bsel = was ? null : b.id; this.choosing = null; this.lowerNames = null; this.schedule(); return; }
    }
    if (this.bsel != null) { this.bsel = null; this.schedule(); }
    const fw = !st && can('lower') ? this.wearerAt(p) : null;                   // an army of another realm flying my banner: offer the Lower chip
    if (fw) { if (this.sel.size) this.select(null); this.lowerNames = fw.list.filter((a: any) => this.lowerable(a)).map((a: any) => a.name); this.toast = null; this.schedule(); return; }
    if (this.lowerNames) { this.lowerNames = null; this.schedule(); }
    if (st) {
      if (mine(st)) { this.select(null); return; }               // tap the selected pile again: deselect it
      this.select([this.topArmy(st)]); if (this.pileSize(st) >= 2) this.opt.onTip?.('stack'); return;   // another pile: it becomes the selection
    }
    if (this.sel.size) {                                         // open ground: a claim astride two grounds may switch ground; otherwise deselect
      const w = this.toWorld(p.x, p.y); if (this.switchClaim(w[0], w[1])) return;
      this.select(null);
    }
  }

  private cancel = (e: PointerEvent) => {
    this.pts.delete(e.pointerId);
    clearTimeout(this.lp);
    if (!this.pts.size) { cancelAnimationFrame(this.edgeRaf); this.mode = 'none'; this.g0 = null; this.preview = null; this.schedule(); }
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault(); cancelAnimationFrame(this.introRaf); this.tell(null);
    const p = this.local(e), w = this.toWorld(p.x, p.y), f = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    this.view.s *= f; this.clamp(); this.view.x = w[0] - p.x / this.view.s; this.view.y = w[1] - p.y / this.view.s; this.clamp(); this.schedule();
  };

  // ---------- dessin ----------
  draw() {
    const ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = SHEET_C; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.tiles.draw(ctx, this.view, this.cw, this.ch, dpr);
    if (!this.S) return;
    this.drawRealms();
    this.stacks = this.computeStacks();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawProvinceNames();
    this.drawReach();
    this.drawTrails();
    this.drawOrders('under');
    this.drawClaims();
    this.drawPieces();
    this.drawSiege();
    this.drawClaimsLeft();                           // above the pieces, so an army standing in the claim never hides its countdown
    this.drawOrders('over');                         // arrow heads and destination crosses sit above the pieces, so a castle or a pile never hides them
    this.drawOrderMarks();
    this.drawRaiseMarks();
    this.drawLevies();
    this.drawDrops();
    this.drawRing();
    this.drawAllegiance();
    this.drawFan();
  }

  /** A castle under siege wears a small plaque under its walls: three pips, one lit for each point of strength left (the permanent point included). Seen by everyone. */
  private drawSiege() {
    const ctx = this.ctx, s = this.view.s, CAP = 3;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const b of this.S!.state.structures) {
      if (!b.sieged) continue;
      const left = Math.max(0, Math.min(CAP, (b.str ?? 2) + 1));
      const cx = this.X(b.x / D), cy = this.Y(b.y / D) + 0.42 * s + 6, w = 40, h = 16;
      if (cx < -w || cy < -h || cx > this.cw + w || cy > this.ch + h) continue;
      ctx.save();
      ctx.shadowColor = 'rgba(20,12,4,.35)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
      ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fillStyle = PANEL; ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.lineWidth = 1.6; ctx.strokeStyle = left === 0 ? INK : '#a3281c'; ctx.stroke();
      for (let k = 0; k < CAP; k++) {
        const px = cx + (k - 1) * 11; ctx.beginPath(); ctx.arc(px, cy, 3.6, 0, 6.2832);
        if (k < left) { ctx.fillStyle = '#a3281c'; ctx.fill(); } ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** Pending banner and disband orders: one mark per distinct order beside the army, upper right, with a count when only part of a pile shares it. Claim and march have their own drawing. */
  private drawOrderMarks() {
    const spots = new Map<string, { g: Stack; marks: Map<string, number>; sel: boolean }>();
    for (const g of this.stacks) for (const a of g.list) {
      const o = this.orders.find((q) => q.army === a.name && (q.op === 'flag' || q.op === 'disband'));
      if (!o) continue;
      const at = Math.round(g.x) + '|' + Math.round(g.y), key = o.op === 'disband' ? '' : String(o.color === 'none' ? this.opt.seat : o.color);
      const spot = spots.get(at) ?? { g, marks: new Map<string, number>(), sel: false };
      spot.marks.set(key, (spot.marks.get(key) ?? 0) + 1); spot.sel ||= this.sel.has(a.name); spots.set(at, spot);
    }
    if (!spots.size) return;
    const ctx = this.ctx, s = this.view.s, k = Math.max(0.8, Math.min(1.6, s / 30));    // never under about 20 px high
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const [at, { g, marks, sel }] of spots) {
      const here = this.stacks.filter((q) => Math.round(q.x) + '|' + Math.round(q.y) === at).reduce((t, q) => t + q.list.length, 0);
      // an army near the left edge has its order ring on the right: its mark moves to the left while it is selected
      const side = sel && g.x < Math.max(g.r, 17) + 2 * CHIP_R + 20 ? -1 : 1;
      let x = g.x + side * (g.r * 0.8 + 8 + 11 * k);
      const y = g.y - g.r * 0.8 - 8 * k - (sel ? 5 : 0);
      for (const [key, n] of marks) {
        if (!key) drawDisbandMark(ctx, x, y, k);
        else {
          const i = Math.max(0, this.keys.indexOf(key));
          drawBannerMark(ctx, x, y, k, hue(i), s >= 14 ? { tinct: Pieces.arms(i).tinct, shapes: Pieces.shapes(i) } : null);
        }
        if (n > 1 && n < here) {          // the pile's own numeral already says it when all share the order
          const bx = x + 9 * k, by = y + 8 * k;
          ctx.beginPath(); ctx.arc(bx, by, 7, 0, 6.3); ctx.fillStyle = '#F2B92C'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
          ctx.fillStyle = INK; ctx.font = '600 10px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(String(n), bx, by + 3.5);
        }
        x += side * 24 * k;
      }
    }
  }

  /** L'anneau: quatre puces à places fixes autour de l'armée choisie (d'un seul côté, celui où il y a de la place). */
  private drawRing() {
    this.hits = [];
    const foreign = !this.sel.size && !!this.lowerNames?.length, focus = foreign ? this.lowerNames! : [...this.sel];
    if (!focus.length && this.levyNames && !this.fan && !this.preview) { this.drawLevyRing(this.levyNames); return; }
    if (this.fan || !focus.length || !this.S || this.preview) return;      // no ring while a march is dragged
    if (this.picking) { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.ctx.fillStyle = 'rgba(20,12,4,.22)'; this.ctx.fillRect(0, 0, this.cw, this.ch); }
    const g = this.stacks.find((q) => q.list.some((a: any) => focus.includes(a.name))); if (!g) return;
    const ctx = this.ctx, names = this.ringArmies(), R = Math.max(g.r, 17) + CHIP_R + 14;
    const edge = g.x < R + CHIP_R + 6, flip = 1, base = edge ? [-80, -30, 20, 70] : [-125, 180, 125, 70];
    const cx = g.x - 2, cy = g.y - 5;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const uc = can('claim') && focus.length === 1 && this.standingClaims(focus).length ? focus : [];
    const lw = can('lower') ? focus.filter((n) => this.lowerable(this.disc(n))) : [];
    CHIP_ORDER.forEach((id, k) => {
      const lvd = !foreign && id === 'banner' ? this.disc(focus[0]) : null, nextUp = !!lvd && lvd.owner !== this.opt.seat && !lvd.levy;
      if (foreign && id !== 'banner') return;           // another realm's army flying my banner: only the Lower chip
      if (!can(id) && !(id === 'banner' && (lw.length || lvd?.levy || nextUp))) return;   // not open in this deployment's profile: no chip (the others keep their places)
      const ang = base[k] * Math.PI / 180, x = Math.max(CHIP_R + 4, Math.min(this.cw - CHIP_R - 4, cx + flip * R * Math.cos(ang))), y = Math.max(CHIP_R + 60, cy + R * Math.sin(ang));
      if (lvd && (lvd.levy || nextUp)) {               // a levied army raises no banner: in that place, Release (an act); before the opening, the Levy order, gold
        const pen = this.keyColor(lvd.owner), group = this.pileNames(lvd.name);
        if (lvd.levy) drawReleaseChip(ctx, x, y, pen); else drawLevyChip(ctx, x, y, 'on', pen);
        this.hits.push({ x, y, r: CHIP_R + 5, act: () => (lvd.levy ? this.askRelease(group) : void this.setLevy(group, false)), name: lvd.levy ? T().hover.release : T().hover.unlevy });
        return;
      }
      if (id === 'claim' && !foreign && uc.length) {     // a claim already under way: the Claim chip turns square (an act), tap = confirmation card
        drawUnclaimChip(ctx, x, y);
        this.hits.push({ x, y, r: CHIP_R + 5, act: () => this.askUnclaim(uc), name: T().hover.unclaim });
        return;
      }
      if (id === 'banner' && lw.length) {               // the army flies a banner it may lower: the Banner chip turns square (an act), tap = confirmation card
        drawLowerChip(ctx, x, y, this.keyColor(this.disc(lw[0]).flag));
        this.hits.push({ x, y, r: CHIP_R + 5, act: () => this.askLower(lw), name: T().hover.lower });
        return;
      }
      const cs = this.chipState(id, names), crest = id === 'banner' ? this.keyColor(this.pendingBanner(names[0])) : '';
      drawChip(ctx, x, y, id, cs.look, crest);
      this.hits.push({ x, y, r: CHIP_R + 5, act: () => this.tapChip(id, names), name: T().ring[id], why: cs.look === 'on' ? T().hover.ordered : cs.why });
    });
    const marching = foreign ? [] : focus.filter((n) => { const a = this.disc(n), t = a && this.destination(n); return !!t && Math.hypot(t[0] - a.x / D, t[1] - a.y / D) > 0.3; });   // this turn's order or a march carried on from earlier turns
    if (marching.length) {                              // a march stands (ordered now or carried on): a chip to take it back (the order's own cross does the same)
      const ang = (edge ? 115 : -35) * Math.PI / 180, x = Math.max(CHIP_R + 4, Math.min(this.cw - CHIP_R - 4, cx + R * Math.cos(ang))), y = Math.max(CHIP_R + 60, cy + R * Math.sin(ang));
      drawCancelChip(ctx, x, y);
      this.hits.push({ x, y, r: CHIP_R + 5, act: () => { for (const n of marching) this.cancelMove(n); this.pop = null; this.schedule(); }, name: T().hover.march });
    }
    if (this.pop) this.drawPop(cx, cy - R - CHIP_R - 22);
    if (!this.toast && !this.pop && !foreign) { const c = this.levyCaption(this.pileNames(focus[0])); if (c) this.drawToast(c, g.x, cy + 0.82 * R + CHIP_R + (c.length > 36 ? 56 : 40)); }   // below the chips
    if (this.toast) {
      if (performance.now() > this.toast.until) this.toast = null;
      else this.drawToast(this.toast.text, cx, Math.max(60, cy - R - CHIP_R - 14));
    }
  }
  private pendingBanner(name: string): string {
    const o = this.orders.find((q) => q.op === 'flag' && q.army === name);
    return o ? String(o.color) : (this.bannerChoices(name)[0] ?? '');
  }
  private drawPop(cx: number, y: number) {
    const ctx = this.ctx, p = this.pop!, names = this.ringArmies(), n = p.items.length;
    const w = p.kind === 'banner' ? 44 : 78, tot = n * w, x0 = Math.max(6, Math.min(this.cw - tot - 6, cx - tot / 2));
    p.items.forEach((it, k) => {
      const x = x0 + k * w + w / 2;
      ctx.save(); ctx.fillStyle = PANEL; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      if (p.kind === 'banner') {
        ctx.beginPath(); ctx.arc(x, y, 18, 0, 6.3); ctx.fill(); ctx.stroke();
        if (it.key === '__pick') {                       // pipette: toucher un château sur la carte
          ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.3); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.lineWidth = 1.6; ctx.stroke();
          this.hits.push({ x, y, r: 22, act: () => this.startPick(names) }); ctx.restore(); return;
        }
        ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.3); ctx.fillStyle = it.color!; ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
        if (it.key === 'none') { ctx.fillStyle = INK; ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('own', x, y + 3); }
        else { const im = this.shield(it.key); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - 8, y - 9.5, 16, 19); }   // the realm's arms, not its letter
        this.hits.push({ x, y, r: 22, act: () => (it.key === '__pick' ? this.startPick(names) : this.giveOrder('banner', names, { color: it.key })) });
      } else {
        ctx.beginPath(); ctx.rect(x - w / 2 + 3, y - 17, w - 6, 34); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK; ctx.font = '600 13px "Grenze Gotisch", serif'; ctx.textAlign = 'center'; ctx.fillText(it.label, x, y - 1);
        const cost = ({ garrison: 40, castle: 80, walls: 40 } as Record<string, number>)[it.key];
        if (cost) { ctx.font = '10px "IBM Plex Mono", monospace'; ctx.fillText(cost + ' ' + T().ring.crowns, x, y + 11); }
        this.hits.push({ x, y, r: 30, act: () => this.giveOrder('build', names, { kind: it.key }) });
      }
      ctx.restore();
    });
  }
  private drawToast(text: string, cx: number, y: number) {
    const ctx = this.ctx; ctx.save(); ctx.font = '14px "IM Fell DW Pica", serif'; ctx.textAlign = 'center';
    const maxW = Math.min(250, this.cw - 24), words = text.split(' '), lines: string[] = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW - 20 && cur) { lines.push(cur); cur = w; } else cur = t; }
    lines.push(cur);
    const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20), h = lines.length * 16 + 12, x = Math.max(8, Math.min(this.cw - w - 8, cx - w / 2)), top = y - h;
    ctx.fillStyle = 'rgba(77,15,7,.94)'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.rect(x, top, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PANEL; lines.forEach((l, k) => ctx.fillText(l, x + w / 2, top + 18 + k * 16)); ctx.restore();
  }

  private drawRealms() {
    const ctx = this.ctx, s = this.view.s, sd = s * this.dpr;
    ctx.setTransform(sd, 0, 0, sd, -this.view.x * sd, -this.view.y * sd);
    ctx.save();
    if (this.coast) ctx.clip(this.coast);            // jamais de territoire en mer
    if (this.wash) { ctx.imageSmoothingEnabled = true; ctx.globalAlpha = s > 20 ? 0.62 : 1; ctx.drawImage(this.wash, 0, 0, this.WD, this.WD); ctx.globalAlpha = 1; }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const st = this.S!.state;
    if (!this.provLn && st.prov && st.led?.provinces) {   // a clear white line between two provinces of the same realm
      const own = new Int16Array(Math.max(0, ...Object.keys(st.led.provinces).map(Number)) + 1).fill(-1);
      for (const [id, p] of Object.entries<any>(st.led.provinces)) own[+id] = this.keys.indexOf(p.owner);
      this.provLn = provinceLines(this.grid(), own, this.WD * 8);
    }
    if (this.provLn) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5 / s; ctx.stroke(this.provLn); }
    for (let v = 1; v < this.borders.length; v++) {  // frontière à la couleur du royaume, avec un fin trait d'encre dedans (Sandbox 2)
      ctx.strokeStyle = hue(v - 1, .92); ctx.lineWidth = Math.max(1.8, 0.07 * s) / s; ctx.stroke(this.borders[v]);
      ctx.strokeStyle = 'rgba(46,33,18,.3)'; ctx.lineWidth = Math.max(0.6, 0.018 * s) / s; ctx.stroke(this.borders[v]);
    }
    ctx.restore();
  }

  /** La bannière montrée par une armée: celle de son suzerain (levée), la bannière levée, ou la sienne. */
  private shownKey(a: any): string { return a.levy || a.flag || a.owner; }
  private computeStacks(): Stack[] {
    const st = this.S!.state.structures, g: Record<string, Stack> = {}, s = this.view.s;
    const e = this.anim < 1 ? 1 - Math.pow(1 - this.anim, 3) : 1;
    for (const a of this.S!.state.discs) {
      const mx = (a.px != null ? a.px + (a.x - a.px) * e : a.x) / D, my = (a.py != null ? a.py + (a.y - a.py) * e : a.y) / D;
      let inb = null; for (const b of st) if (Math.hypot(b.x / D - mx, b.y / D - my) < 0.7) { inb = b; break; }
      const sh = this.shownKey(a), cmd = a.levy || a.owner, ours = this.isOurs(a), k = (a.levy ? a.owner + '>' : '') + (ours ? '+' : '') + (inb ? 'c|' + inb.id + '|' + cmd : cmd + '|' + Math.round(mx * 10) + '|' + Math.round(my * 10)) + '|' + sh;
      (g[k] ||= { pk: inb ? 'c|' + inb.id : Math.round(mx * 10) + '|' + Math.round(my * 10), list: [], owner: cmd, ours, v: a.levy ? this.keys.indexOf(a.owner) : -1, inb, mx, my, x: 0, y: 0, r: 0, i: this.keys.indexOf(cmd), fi: sh === cmd ? -1 : this.keys.indexOf(sh), up: 0 }).list.push(a);
    }
    const centred = new Set<number>();               // castles whose middle is taken: the owner's garrison first, else the first foreign stack
    const all = Object.values(g);
    for (const q of all) if (q.inb && q.inb.owner === q.owner) centred.add(q.inb.id);
    return all.map((q) => {
      let up = 0;
      if (q.inb) {
        const mine = q.inb.owner === q.owner;
        if (mine || !centred.has(q.inb.id)) { q.mx = q.inb.x / D; q.my = q.inb.y / D; up = CASTLE_UP; centred.add(q.inb.id); }   // at the exact centre of the castle, on the floor: the owner's garrison, or foreign armies when the middle is free
        else { q.mx = q.inb.x / D - 0.625; q.my = q.inb.y / D + 0.475; }   // the middle is taken: beside it
      }
      q.up = up;
      const lift = ((Pieces.UNIT_LIFT || 0) + q.up) * s;
      q.x = this.X(q.mx); q.y = this.Y(q.my) - lift; q.r = Math.max(5, 0.5 * s);
      return q;
    });
  }

  private drawReach() {
    return;                                         // cercle de portée retiré (9 déc): la flèche d'ordre suffit
    if (!this.sel.size) return;
    const ctx = this.ctx;
    for (const g of this.stacks) {
      if (!g.list.some((a) => this.sel.has(a.name))) continue;
      const i = this.keys.indexOf(g.owner);
      ctx.beginPath(); ctx.arc(g.x, g.y, TURN_D * this.view.s, 0, 6.2832);
      ctx.fillStyle = 'rgba(255,236,170,.14)'; ctx.fill();
      ctx.setLineDash([3, 5]); ctx.lineWidth = 1.3; ctx.strokeStyle = hue(i, 0.6); ctx.stroke(); ctx.setLineDash([]);
    }
  }


  /** La marche du dernier tour, pour toutes les armées: trait fin plein de la position de départ à la position d'arrivée. */
  private drawTrails() {
    if (!this.S) return;
    const ctx = this.ctx, s = this.view.s, lift = (Pieces.UNIT_LIFT || 0) * s;
    for (const a of this.S.state.discs) {
      if (a.fx == null || a.fy == null) continue;
      const L0 = Math.hypot(a.x - a.fx, a.y - a.fy) / D; if (L0 < 0.15) continue;
      const x0 = this.X(a.fx / D), y0 = this.Y(a.fy / D) - lift, x1 = this.X(a.x / D), y1 = this.Y(a.y / D) - lift, L = Math.hypot(x1 - x0, y1 - y0);
      const ux = (x1 - x0) / L, uy = (y1 - y0) / L, an = Math.atan2(uy, ux), c = hue(this.keys.indexOf(a.levy || a.owner));
      ctx.save(); ctx.globalAlpha = (a.levy || a.owner) === this.opt.seat ? 0.75 : 0.6; ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
      const rim = Math.max(14, 0.5 * s + 4), tx = x1 - ux * rim, ty = y1 - uy * rim;      // la pointe s'arrête au bord du pion, pour rester visible
      if (L > rim + 6) { ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tx - ux * 6, ty - uy * 6); ctx.stroke(); ctx.setLineDash([]); }      // trait pointillé; départ: petit rond creux; arrivée: pointe
      ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x0, y0, 3.5, 0, 6.3); ctx.stroke();
      const h = 11; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - h * Math.cos(an - 0.45), ty - h * Math.sin(an - 0.45));
      ctx.lineTo(tx - h * Math.cos(an + 0.45), ty - h * Math.sin(an + 0.45)); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  private drawOrders(pass: 'under' | 'over') {
    if (!this.S) return;
    const mine = this.S.state.discs.filter((a: any) => this.isOurs(a));
    for (const a of mine) {
      const isPrev = !!this.preview && this.preview.armies.includes(a.name);
      const t = isPrev ? [this.preview!.x, this.preview!.y] : this.destination(a.name);
      if (!t) continue;
      const g = this.stacks.find((q) => q.list.indexOf(a) >= 0); if (!g) continue;
      if (isPrev && Math.hypot(this.X(t[0]) - g.x, this.Y(t[1]) - g.y) < Math.max(HIT, g.r + 6)) continue;   // dragged back home: no march
      this.arrow(g.x, g.y, this.X(t[0]), this.Y(t[1]), this.keys.indexOf(a.owner === this.opt.seat || a.levy ? a.levy || a.owner : this.opt.seat), this.sel.has(a.name) || !!isPrev, pass);
    }
  }

  /** Flèche de marche, à la manière du Sandbox 2. */
  private arrow(x0: number, y0: number, x1: number, y1: number, i: number, strong: boolean, pass: 'under' | 'over') {
    const ctx = this.ctx, L = Math.hypot(x1 - x0, y1 - y0); if (L < 2) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, reach = TURN_D * this.view.s, w = strong ? 3 : 2;
    ctx.save(); ctx.globalAlpha = strong ? 0.95 : 0.42; ctx.strokeStyle = hue(i); ctx.fillStyle = hue(i); ctx.lineCap = 'round';
    const e = Math.min(L, reach), ex = x0 + ux * e, ey = y0 + uy * e;
    if (pass === 'under') {                          // the lines run under the pieces (they start inside the army's own puck)
      ctx.lineWidth = w - 0.4; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.restore(); return;
    }
    const k = 6; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1 - k, y1 - k); ctx.lineTo(x1 + k, y1 + k); ctx.moveTo(x1 + k, y1 - k); ctx.lineTo(x1 - k, y1 + k); ctx.stroke();
    const an = Math.atan2(uy, ux), h = 11;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - h * Math.cos(an - 0.4), ey - h * Math.sin(an - 0.4));
    ctx.lineTo(ex - h * Math.cos(an + 0.4), ey - h * Math.sin(an + 0.4)); ctx.closePath(); ctx.fill();
    for (let n = 2; n * reach < L - 4; n++) {        // fin de chaque tour supplémentaire
      const tx = x0 + ux * n * reach, ty = y0 + uy * n * reach;
      ctx.beginPath(); ctx.moveTo(tx - uy * 6, ty + ux * 6); ctx.lineTo(tx + uy * 6, ty - ux * 6); ctx.stroke();
    }
    ctx.restore();
  }

  /** Éventail d'une pile: les armées s'écartent en arc au-dessus de la pile, chacune avec son nom; on en touche une. */
  private drawFan() {
    const f = this.fan; if (!f) return;
    const ctx = this.ctx, dpr = this.dpr, sd = 40 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(20,12,4,.42)'; ctx.fillRect(0, 0, this.cw, this.ch);
    ctx.strokeStyle = 'rgba(244,234,208,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
    for (const it of f.items) { ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(it.x, it.y); ctx.stroke(); }
    ctx.setLineDash([]);
    for (const it of f.items) {
      const sp = Pieces.get('unit', hueDeg(Math.max(0, it.i)), sd, it.fi != null && it.fi >= 0 ? hueDeg(it.fi) : undefined, it.fi != null && it.fi >= 0 ? it.fi : Math.max(0, it.i), it.v != null && it.v >= 0 ? hueDeg(it.v) : undefined), lift = (Pieces.UNIT_LIFT || 0) * 40;
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.filter = 'blur(3px)'; ctx.beginPath(); ctx.ellipse(it.x + 4, it.y + 3, 22, 12, 0, 0, 6.3); ctx.fill(); ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (sp) ctx.drawImage(sp.cv, it.x * dpr - sp.ox * sp.f, it.y * dpr - sp.oy * sp.f, sp.cv.width * sp.f, sp.cv.height * sp.f);
      else { ctx.beginPath(); ctx.arc(it.x * dpr, (it.y - lift) * dpr, 20 * dpr, 0, 6.3); ctx.fillStyle = hue(Math.max(0, it.i)); ctx.fill(); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = 34, h = 17, tx = it.x, ty = it.y + 20;
      ctx.fillStyle = PANEL; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.rect(tx - w / 2, ty, w, h); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = '600 12px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(it.label, tx, ty + 12.5);
    }
  }

  private drawPieces() {
    const ctx = this.ctx, s = this.view.s, sd = s * this.dpr, dpr = this.dpr;
    const items: { k: string; i: number; fi?: number; mx: number; my: number; o: number; g?: Stack }[] = [];
    for (const b of this.S!.state.structures) items.push({ k: 'castle', i: this.keys.indexOf(b.owner), mx: b.x / D, my: b.y / D, o: 0 });
    for (const g of this.stacks) items.push({ k: 'unit', i: g.i, fi: g.fi, mx: g.mx, my: g.my, o: 1, g });
    items.sort((a, b) => a.my - b.my || a.o - b.o);   // depth: whatever stands further north is drawn first, so a castle hides a unit behind it; a garrison shares its castle's depth and o puts it on top
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const it of items) {
      let px = (it.mx - this.view.x) * s, py = (it.my - this.view.y - (it.g ? it.g.up : 0)) * s; const m = 2 * s + 40;
      if (px < -m || py < -m || px > this.cw + m || py > this.ch + m) continue;
      const lifted = !!it.g && it.g.list.some((a) => this.sel.has(a.name) || !!this.preview?.armies.includes(a.name));   // selected, or being dragged
      if (lifted) {                                  // pièce soulevée: ombre portée plus large, pièce un peu plus haut
        ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.35)'; ctx.filter = 'blur(3px)';
        ctx.beginPath(); ctx.ellipse((px + 4) * dpr, (py + 2) * dpr, 0.55 * sd, 0.3 * sd, 0, 0, 6.2832); ctx.fill(); ctx.restore();
        px -= 2; py -= 5;
      }
      const sp = Pieces.get(it.k, hueDeg(Math.max(0, it.i)), sd, it.fi != null && it.fi >= 0 ? hueDeg(it.fi) : undefined, it.fi != null && it.fi >= 0 ? it.fi : Math.max(0, it.i), it.g && it.g.v >= 0 ? hueDeg(it.g.v) : undefined);   // arms of the shown banner   // shield, helmet and pennon in the banner's colour
      if (sp) ctx.drawImage(sp.cv, px * dpr - sp.ox * sp.f, py * dpr - sp.oy * sp.f, sp.cv.width * sp.f, sp.cv.height * sp.f);
      else {
        const lift = (it.k === 'castle' ? Pieces.CASTLE_LIFT : Pieces.UNIT_LIFT) * s, r = (it.k === 'castle' ? 0.75 : 0.5) * sd;
        ctx.beginPath(); ctx.arc(px * dpr, (py - lift) * dpr, r, 0, 6.3); ctx.fillStyle = hue(Math.max(0, it.i)); ctx.fill();
      }
      if (lifted && it.g) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.beginPath(); ctx.arc(it.g.x - 2, it.g.y - 5, it.g.r + 4, 0, 6.2832); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const seen = new Set<string>();                      // one badge a pile: how many armies it holds, whoever they belong to; the name of the army picked on top when one is
    for (const g of this.stacks) {
      if (seen.has(g.pk)) continue; seen.add(g.pk);
      const pile = this.pileOf(g), total = pile.reduce((t, q) => t + q.list.length, 0); if (total < 2) continue;
      const a = pile.find((q) => q.ours) ?? pile[0], picked = a.ours && this.sel.size === 1 ? this.pileIds(pile).get([...this.sel][0]) : undefined;
      const label = picked ? picked.id : String(total), bx = a.x + a.r * 0.8, by = a.y - a.r * 0.8, w = label.length > 1 ? 11 : 8;
      ctx.beginPath(); ctx.ellipse(bx, by, w, 8, 0, 0, 6.3); ctx.fillStyle = picked ? '#E8C25A' : PANEL; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(label, bx, by + 4);
    }
  }
}
