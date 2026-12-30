// The order ring: four chips around the selected army — Banner, Claim, Build, Disband — drawn on the canvas.
// Glyphs are drawn for a chip of radius 17 centred on (0,0).
export type ChipId = 'banner' | 'claim' | 'build' | 'disband';
export type ChipLook = 'ok' | 'on' | 'grey';
export const CHIP_ORDER: ChipId[] = ['banner', 'claim', 'build', 'disband'];
export const CHIP_R = 17;
const INK = '#2E2112', PANEL = '#F4EAD0', GOLD = '#E8C25A';

export function drawChip(ctx: CanvasRenderingContext2D, x: number, y: number, id: ChipId, look: ChipLook, crest: string) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.beginPath(); ctx.arc(2, 3, CHIP_R, 0, 6.3); ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, CHIP_R, 0, 6.3);
  ctx.fillStyle = look === 'on' ? GOLD : look === 'grey' ? '#CFC6B0' : PANEL; ctx.fill();
  ctx.lineWidth = look === 'on' ? 2.4 : 1.6; ctx.strokeStyle = look === 'grey' ? 'rgba(46,33,18,.45)' : INK; ctx.stroke();
  ctx.globalAlpha = look === 'grey' ? 0.42 : 1;
  ({ banner, claim, build, disband }[id])(ctx, crest);
  ctx.restore();
}

const ink = (ctx: CanvasRenderingContext2D, w = 1.1) => { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

/** Hanging banner on a cross-bar, with a small crest in the colour the army would switch to. Also drawn (bigger) by the lowering seal and its falling animation. */
export function hangingBanner(ctx: CanvasRenderingContext2D, crest: string, ink = INK, cloth = PANEL) {
  ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-8.5, -9.5); ctx.lineTo(0, -13.5); ctx.lineTo(8.5, -9.5); ctx.lineWidth = 0.9; ctx.stroke();          // cords
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8.5, -9.5); ctx.lineTo(8.5, -9.5); ctx.stroke();                                    // cross-bar
  ctx.fillStyle = ink; for (const sx of [-8.5, 8.5]) { ctx.beginPath(); ctx.arc(sx, -9.5, 1.6, 0, 6.3); ctx.fill(); }
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-6.5, -8.5); ctx.lineTo(6.5, -8.5); ctx.lineTo(6.5, 10); ctx.lineTo(3.25, 6.2); ctx.lineTo(0, 10); ctx.lineTo(-3.25, 6.2); ctx.lineTo(-6.5, 10); ctx.closePath();
  ctx.fillStyle = cloth; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3.8, -5.5); ctx.lineTo(3.8, -5.5); ctx.lineTo(3.8, -0.5); ctx.quadraticCurveTo(3.8, 3.6, 0, 5.2); ctx.quadraticCurveTo(-3.8, 3.6, -3.8, -0.5); ctx.closePath();
  ctx.fillStyle = crest; ctx.fill(); ctx.lineWidth = 0.9; ctx.stroke();
}
function banner(ctx: CanvasRenderingContext2D, crest: string) { hangingBanner(ctx, crest); }

/** Claimed field: a patch of ground with a pennant planted in it. */
function claim(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.moveTo(-11, 4); ctx.bezierCurveTo(-12, -1, -5, -2.5, 0, -2); ctx.bezierCurveTo(6, -2.5, 12, 0, 11, 5); ctx.bezierCurveTo(8, 10, -7, 10.5, -11, 4); ctx.closePath();
  ctx.fillStyle = '#A9BE72'; ctx.fill(); ink(ctx, 1); ctx.setLineDash([2.2, 2]); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(46,33,18,.5)'; ctx.lineWidth = 0.8;
  for (const [tx, ty] of [[-6, 6], [6.5, 3], [-1, 8]]) { ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - 0.8, ty - 2.2); ctx.moveTo(tx, ty); ctx.lineTo(tx + 0.9, ty - 2); ctx.stroke(); }   // grass tufts
  ctx.fillStyle = 'rgba(20,12,4,.3)'; ctx.beginPath(); ctx.ellipse(1.6, 4.4, 4.2, 1.4, 0, 0, 6.3); ctx.fill();                          // pole shadow
  ctx.beginPath(); ctx.moveTo(-2.5, 4.4); ctx.lineTo(-2.5, -11.5); ctx.strokeStyle = '#6B4520'; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.stroke();   // pole planted in the ground
  ctx.beginPath(); ctx.moveTo(-1.6, -11); ctx.lineTo(9.5, -8); ctx.lineTo(-1.6, -4.2); ctx.closePath();                                    // pennant flying right
  ctx.fillStyle = '#C4472B'; ctx.fill(); ink(ctx, 1); ctx.stroke();
  ctx.fillStyle = '#E3C48A'; ctx.beginPath(); ctx.arc(-2.5, -12, 1.3, 0, 6.3); ctx.fill();
}

/** Small keep: tower with battlements and a door. */
function build(ctx: CanvasRenderingContext2D) {
  ink(ctx, 1.2);
  ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(-8, -3.5); ctx.lineTo(-8, -9); ctx.lineTo(-4.5, -9); ctx.lineTo(-4.5, -6.5); ctx.lineTo(-1.5, -6.5); ctx.lineTo(-1.5, -9);
  ctx.lineTo(1.5, -9); ctx.lineTo(1.5, -6.5); ctx.lineTo(4.5, -6.5); ctx.lineTo(4.5, -9); ctx.lineTo(8, -9); ctx.lineTo(8, 10); ctx.closePath();
  ctx.fillStyle = '#CDB88C'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2.6, 10); ctx.lineTo(-2.6, 4); ctx.arc(0, 4, 2.6, Math.PI, 0); ctx.lineTo(2.6, 10); ctx.closePath(); ctx.fillStyle = '#5A3C1E'; ctx.fill(); ink(ctx, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5.5, -2.5); ctx.lineTo(-5.5, 0.5); ctx.moveTo(5.5, -2.5); ctx.lineTo(5.5, 0.5); ctx.lineWidth = 1.4; ctx.stroke();
}

/** The spearman puck shared by Raise and Disband: all black (outline and paint alike, one silhouette), its shield outlined in white. Glyph for a chip of radius 17. */
function spearman(ctx: CanvasRenderingContext2D) {
  const BLACK = '#141414';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.fillStyle = BLACK; ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-10.5, 5.6); ctx.lineTo(-10.5, 9); ctx.ellipse(0, 9, 10.5, 3.8, 0, Math.PI, 0, true); ctx.lineTo(10.5, 5.6); ctx.ellipse(0, 5.6, 10.5, 3.8, 0, 0, Math.PI, true); ctx.closePath(); ctx.fill(); ctx.stroke();   // the puck
  ctx.beginPath(); ctx.moveTo(-5.5, 5.6); ctx.lineTo(-4.2, -1); ctx.quadraticCurveTo(0, -3, 4.2, -1); ctx.lineTo(5.5, 5.6); ctx.closePath(); ctx.fill(); ctx.stroke();   // body
  ctx.beginPath(); ctx.arc(0, -5, 3.9, 0, 6.3); ctx.fill(); ctx.stroke();                                                                                              // head
  ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(6.8, 5.8); ctx.lineTo(6.8, -9); ctx.stroke();                                                                       // spear shaft
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(6.8, -14.5); ctx.lineTo(4.2, -8.5); ctx.lineTo(9.4, -8.5); ctx.closePath(); ctx.fill(); ctx.stroke();                  // spearhead
  ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-8.4, -1); ctx.lineTo(0.6, -1); ctx.lineTo(0.6, 3); ctx.quadraticCurveTo(0.6, 6.6, -3.9, 8.4); ctx.quadraticCurveTo(-8.4, 6.6, -8.4, 3); ctx.closePath(); ctx.fill(); ctx.stroke();   // shield
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 0.8; ctx.stroke();                                                                                                    // its white outline, the only light line
}
/** Disband: the spearman struck by a single red line from lower left to upper right. */
function disband(ctx: CanvasRenderingContext2D) {
  spearman(ctx);
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.lineTo(13, -12);                                                                                                           // the red line: ink edge, then red
  ctx.strokeStyle = INK; ctx.lineWidth = 5.2; ctx.stroke(); ctx.strokeStyle = '#B5392B'; ctx.lineWidth = 3; ctx.stroke();
}

/** Raise an army: the black spearman, and a small gold plus: one more. Glyph for a chip of radius 17 (also drawn smaller on the pending mark). */
function raiseGlyph(ctx: CanvasRenderingContext2D) {
  spearman(ctx);
  ctx.fillStyle = GOLD; ctx.strokeStyle = INK; ctx.lineWidth = 0.9;                                           // plus: one more
  ctx.beginPath(); ctx.arc(-9.6, -10, 4.4, 0, 6.3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9.6, -12.2); ctx.lineTo(-9.6, -7.8); ctx.moveTo(-11.8, -10); ctx.lineTo(-7.4, -10); ctx.lineWidth = 1.3; ctx.stroke();
}
/** The Raise chip on one's own garrison or castle: round, so an order (carried out when the turn runs). */
export function drawRaiseChip(ctx: CanvasRenderingContext2D, x: number, y: number, look: ChipLook) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.beginPath(); ctx.arc(2, 3, CHIP_R, 0, 6.3); ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, CHIP_R, 0, 6.3);
  ctx.fillStyle = look === 'on' ? GOLD : look === 'grey' ? '#CFC6B0' : PANEL; ctx.fill();
  ctx.lineWidth = look === 'on' ? 2.4 : 1.6; ctx.strokeStyle = look === 'grey' ? 'rgba(46,33,18,.45)' : INK; ctx.stroke();
  ctx.globalAlpha = look === 'grey' ? 0.42 : 1;
  raiseGlyph(ctx);
  ctx.restore();
}

/** Cancel the army to be raised, in the Raise chip's place: the same chip made square (it takes the order back at once), the Raise glyph struck through by one red line. */
export function drawCancelRaiseChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); sq(ctx); ctx.fill(); ctx.restore();
  sq(ctx); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  raiseGlyph(ctx);
  ctx.lineCap = 'round'; ctx.strokeStyle = '#B8321F'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-11, 11); ctx.lineTo(11, -11); ctx.stroke();
  ctx.restore();
}

/** The lowering act, in the Banner chip's place: the same chip made square (an act, not an order), the hanging banner
 *  with the crest of the banner the army flies now, struck through in red. Tapping it asks for a written confirmation. */
export function drawLowerChip(ctx: CanvasRenderingContext2D, x: number, y: number, crest: string) {
  const r = CHIP_R - 1, rr = (c: CanvasRenderingContext2D, o: number) => { c.beginPath(); const f = (c as any).roundRect; if (f) f.call(c, -r + o, -r + o, 2 * r, 2 * r, 4); else c.rect(-r + o, -r + o, 2 * r, 2 * r); };
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); rr(ctx, 0); ctx.fill(); ctx.restore();
  rr(ctx, 0); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  hangingBanner(ctx, crest);
  ctx.strokeStyle = '#B8321F'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(10, -10); ctx.stroke();   // struck through
  ctx.restore();
}

const sq = (ctx: CanvasRenderingContext2D, o = 0) => { const r = CHIP_R - 1; ctx.beginPath(); const f = (ctx as any).roundRect; if (f) f.call(ctx, -r + o, -r + o, 2 * r, 2 * r, 4); else ctx.rect(-r + o, -r + o, 2 * r, 2 * r); };
/** Cancel the march: a square chip (it acts at once: the order is taken back), a dashed path ending in a red cross (the cross the order carries on the map). */
export function drawCancelChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); sq(ctx); ctx.fill(); ctx.restore();
  sq(ctx); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.setLineDash([3.2, 3.6]); ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(2, -3); ctx.stroke(); ctx.setLineDash([]);
  for (const [w, c] of [[5.2, INK], [3, '#B5392B']] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(3, -12); ctx.lineTo(12, -3); ctx.moveTo(3, -3); ctx.lineTo(12, -12); ctx.stroke(); }   // the cross
  ctx.restore();
}

/** Withdraw a claim already under way (an act, done at once after a written confirmation): a square chip, the claim's dashed ground with its flag, struck through in red. */
export function drawUnclaimChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); sq(ctx); ctx.fill(); ctx.restore();
  sq(ctx); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.ellipse(0, 7, 12, 5.5, 0, 0, 6.3); ctx.fillStyle = 'rgba(120,150,70,.55)'; ctx.fill(); ctx.setLineDash([3, 2.4]); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke(); ctx.setLineDash([]);
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-3, 7); ctx.lineTo(-3, -11); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, -11); ctx.lineTo(9, -7); ctx.lineTo(-3, -3); ctx.closePath(); ctx.fillStyle = '#B5392B'; ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = '#B8321F'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(10, -10); ctx.stroke();                 // struck through
  ctx.restore();
}

/** A folded letter closed by a red wax seal: a pledge in waiting. Drawn centred on (0,0), about 30 × 22. */
export function drawLetter(ctx: CanvasRenderingContext2D, x: number, y: number, strong: boolean) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.fillRect(-13, -8, 30, 22); ctx.restore();
  ink(ctx, strong ? 2.4 : 1.4); ctx.fillStyle = PANEL; ctx.beginPath(); ctx.rect(-15, -11, 30, 22); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-15, -11); ctx.lineTo(0, 2); ctx.lineTo(15, -11); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 2, 5.5, 0, 6.3); ctx.fillStyle = '#993C1D'; ctx.fill(); ctx.strokeStyle = '#4A1B0C'; ctx.stroke();
  ctx.restore();
}

/** Write to this player: a square chip (done at once) with one sealed letter, the same design as the stack in the drawer. */
export function drawWriteChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const r = CHIP_R - 1, rr = (c: CanvasRenderingContext2D) => { c.beginPath(); const f = (c as any).roundRect; if (f) f.call(c, -r, -r, 2 * r, 2 * r, 4); else c.rect(-r, -r, 2 * r, 2 * r); };
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); rr(ctx); ctx.fill(); ctx.restore();
  rr(ctx); ctx.fillStyle = '#C9AE78'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();       // a darker ground, so the paper reads
  ctx.fillStyle = 'rgba(20,12,4,.3)'; ctx.fillRect(-11, -7.5, 25, 18);                                          // the letter lies on the chip
  ink(ctx, 1); ctx.fillStyle = '#F8EFD0'; ctx.beginPath(); ctx.rect(-12.5, -9, 25, 18); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#8A6A38'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-12.5, -9); ctx.lineTo(0, 1.5); ctx.lineTo(12.5, -9); ctx.moveTo(-12.5, 9); ctx.lineTo(-3.5, -1.5); ctx.moveTo(12.5, 9); ctx.lineTo(3.5, -1.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5.5, 1); ctx.bezierCurveTo(-5, -3, -2, -4.5, 1, -4); ctx.bezierCurveTo(5, -5, 6.5, -1, 5.5, 1.5); ctx.bezierCurveTo(6.5, 5, 3, 6.5, 0, 6); ctx.bezierCurveTo(-4, 7, -6.5, 4, -5.5, 1); ctx.closePath();
  ctx.fillStyle = '#A3322A'; ctx.fill(); ctx.strokeStyle = '#5E1410'; ctx.lineWidth = 0.9; ctx.stroke();      // wax
  ctx.beginPath(); ctx.moveTo(-2.4, -1.6); ctx.lineTo(2.4, -1.6); ctx.lineTo(2.4, 1.2); ctx.quadraticCurveTo(2.4, 3.2, 0, 4.2); ctx.quadraticCurveTo(-2.4, 3.2, -2.4, 1.2); ctx.closePath();
  ctx.fillStyle = '#C4554A'; ctx.fill(); ctx.lineWidth = 0.7; ctx.stroke();                                    // the shield pressed in it
  ctx.restore();
}

/** The offer chip: a square chip with a tilted rolled paper and a red wax seal (an act, opens the sheet that writes an offer). */
export function drawOfferChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const r = CHIP_R - 1, rr = (c: CanvasRenderingContext2D) => { c.beginPath(); const f = (c as any).roundRect; if (f) f.call(c, -r, -r, 2 * r, 2 * r, 4); else c.rect(-r, -r, 2 * r, 2 * r); };
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); rr(ctx); ctx.fill(); ctx.restore();
  rr(ctx); ctx.fillStyle = '#C9AE78'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  ctx.rotate(-0.5);                                                                                          // the roll lies tilted
  ink(ctx, 1);
  ctx.fillStyle = '#F8EFD0'; ctx.beginPath(); ctx.rect(-12, -5.5, 24, 11); ctx.fill(); ctx.stroke();           // the paper
  for (const sx of [-12, 12]) { ctx.fillStyle = '#E4D2A0'; ctx.beginPath(); ctx.ellipse(sx, 0, 2.6, 5.5, 0, 0, 6.3); ctx.fill(); ctx.stroke(); }   // the rolled ends
  ctx.beginPath(); ctx.moveTo(-5, -5.5); ctx.lineTo(-5, 5.5); ctx.moveTo(5, -5.5); ctx.lineTo(5, 5.5); ctx.strokeStyle = '#8A6A38'; ctx.lineWidth = 0.9; ctx.stroke();   // the tie
  ctx.beginPath(); ctx.arc(0, 0.5, 4.6, 0, 6.3); ctx.fillStyle = '#A3322A'; ctx.fill(); ctx.strokeStyle = '#5E1410'; ctx.lineWidth = 0.9; ctx.stroke();   // wax
  ctx.beginPath(); ctx.arc(0, 0.5, 2, 0, 6.3); ctx.fillStyle = '#C4554A'; ctx.fill(); ctx.lineWidth = 0.6; ctx.stroke();
  ctx.restore();
}

/** The pledge act: a square chip (an act, done at once) with a black kneeling knight, sword planted before him (public/img/knight-pledge.png). */
export function drawPledgeChip(ctx: CanvasRenderingContext2D, x: number, y: number, look: ChipLook) {
  const r = CHIP_R - 1, rr = (c: CanvasRenderingContext2D) => { c.beginPath(); const f = (c as any).roundRect; if (f) f.call(c, -r, -r, 2 * r, 2 * r, 4); else c.rect(-r, -r, 2 * r, 2 * r); };
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); rr(ctx); ctx.fill(); ctx.restore();
  rr(ctx); ctx.fillStyle = look === 'on' ? GOLD : look === 'grey' ? '#CFC6B0' : PANEL; ctx.fill();
  ctx.lineWidth = look === 'on' ? 2.4 : 1.6; ctx.strokeStyle = look === 'grey' ? 'rgba(46,33,18,.45)' : INK; ctx.stroke();
  ctx.globalAlpha = look === 'grey' ? 0.42 : 1;
  kneelingKnight(ctx);
  ctx.restore();
}
/** A pledge under way: the same square knight chip, struck through in red (as the Lower chip is). Tapping it withdraws the pledge, after the written card. */
export function drawUnpledgeChip(ctx: CanvasRenderingContext2D, x: number, y: number) {
  drawPledgeChip(ctx, x, y, 'ok');
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = '#B8321F'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(10, -10); ctx.stroke();   // struck through
  ctx.restore();
}
const knightImg = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/img/knight-pledge.png' }) : null;
/** Called once the knight image has loaded, so the map can redraw. */
export function onKnightLoad(fn: () => void) { if (knightImg) knightImg.addEventListener('load', fn); }
/** The kneeling knight, a black silhouette, fitted in a 24 px box. */
function kneelingKnight(ctx: CanvasRenderingContext2D) {
  if (!knightImg || !knightImg.complete || !knightImg.naturalWidth) return;
  const k = 24 / Math.max(knightImg.naturalWidth, knightImg.naturalHeight), w = knightImg.naturalWidth * k, h = knightImg.naturalHeight * k;
  ctx.drawImage(knightImg, -w / 2, -h / 2, w, h);
}

// ---------- pending-order marks: shown beside an army on the map until the opening ----------
export type Arms = { tinct: string; shapes: number[][][] };
/** Dashed gold over ink: "ordered, not yet in effect". */
function pendingEdge(ctx: CanvasRenderingContext2D) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.setLineDash([3.2, 2]); ctx.strokeStyle = '#F2B92C'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
}
/** The banner the army is ordered to raise: colour and arms of that realm (arms = null when the map is too far out to read them). */
export function drawBannerMark(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, colour: string, arms: Arms | null) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-9.5, -10); ctx.lineTo(0, -14.5); ctx.lineTo(9.5, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(8, -9); ctx.lineTo(8, 12); ctx.lineTo(0, 7); ctx.lineTo(-8, 12); ctx.closePath();
  ctx.fillStyle = colour; ctx.fill(); pendingEdge(ctx);
  ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, -10); ctx.stroke();
  if (arms) {
    ctx.beginPath();
    for (const poly of arms.shapes) { poly.forEach((q, n) => (n ? ctx.lineTo(q[0] * 0.27, -1.5 - q[1] * 0.27) : ctx.moveTo(q[0] * 0.27, -1.5 - q[1] * 0.27))); ctx.closePath(); }
    ctx.fillStyle = arms.tinct; ctx.fill('nonzero');
  }
  ctx.restore();
}
/** Raise ordered: the chip's spearman on a parchment round, beside the building until the turn runs. */
export function drawRaiseMark(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, 6.3); ctx.fillStyle = PANEL; ctx.fill(); pendingEdge(ctx);
  ctx.scale(0.62, 0.62); raiseGlyph(ctx);
  ctx.restore();
}
/** Disband ordered: the chip's struck-out black spearman on a parchment round. */
export function drawDisbandMark(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, 6.3); ctx.fillStyle = PANEL; ctx.fill(); pendingEdge(ctx);
  ctx.scale(0.8, 0.8); disband(ctx);
  ctx.restore();
}

// ---------- levies ----------
/** The spearman with a pennon in the vassal's colour: the glyph shared by Levy, Release and the mark of a designated army. */
function levyGlyph(ctx: CanvasRenderingContext2D, pennon: string) {
  ctx.save(); ctx.translate(-3.6, 0.6); ctx.scale(0.92, 0.92); spearman(ctx);
  ctx.beginPath(); ctx.moveTo(7.4, -8.6); ctx.lineTo(20, -8.6); ctx.lineTo(16.6, -4.6); ctx.lineTo(20, -0.6); ctx.lineTo(7.4, -0.6); ctx.closePath();
  ctx.fillStyle = pennon; ctx.fill(); ctx.strokeStyle = '#141414'; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
}
/** Levy: a round chip (an order), on an army of a vassal. Gold once the army is designated. */
export function drawLevyChip(ctx: CanvasRenderingContext2D, x: number, y: number, look: ChipLook, pennon: string) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.beginPath(); ctx.arc(2, 3, CHIP_R, 0, 6.3); ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, CHIP_R, 0, 6.3); ctx.fillStyle = look === 'on' ? GOLD : look === 'grey' ? '#CFC6B0' : PANEL; ctx.fill();
  ctx.lineWidth = look === 'on' ? 2.4 : 1.6; ctx.strokeStyle = look === 'grey' ? 'rgba(46,33,18,.45)' : INK; ctx.stroke();
  ctx.globalAlpha = look === 'grey' ? 0.42 : 1; levyGlyph(ctx, pennon); ctx.restore();
}
/** Release: a square chip (an act), the same glyph struck through in red. */
export function drawReleaseChip(ctx: CanvasRenderingContext2D, x: number, y: number, pennon: string) {
  ctx.save(); ctx.translate(x, y);
  ctx.save(); ctx.fillStyle = 'rgba(20,12,4,.38)'; ctx.filter = 'blur(2px)'; ctx.translate(2, 3); sq(ctx); ctx.fill(); ctx.restore();
  sq(ctx); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
  levyGlyph(ctx, pennon); ctx.lineCap = 'round';
  for (const [w, c] of [[5.2, INK], [3, '#B5392B']] as const) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(-12, 12); ctx.lineTo(12, -12); ctx.stroke(); }
  ctx.restore();
}
/** Designated for a levy, not levied yet: seen by the liege and the vassal only. */
export function drawLevyMark(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, pennon: string) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, 6.3); ctx.fillStyle = PANEL; ctx.fill(); pendingEdge(ctx);
  ctx.scale(0.68, 0.68); levyGlyph(ctx, pennon); ctx.restore();
}
