// The map's own paper (tools/make_paper.py), shared by every document laid on the table:
// the Treasury scroll (Parchment.svelte) and the confirmation cards (PaperCard.svelte).
// Fetched early so the first sheet is not blank.
export const PAPER = '/img/map-paper.jpg';
export const PW = 520, PH = 910;   // displayed size: 800 × 1400 baked px at the phone map's usual scale
if (typeof Image !== 'undefined') new Image().src = PAPER;
