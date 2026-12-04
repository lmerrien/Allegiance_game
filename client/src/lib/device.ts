// Téléphone ou ordinateur?
// On ne lit pas le nom du navigateur (Safari sur iPad se présente comme un Mac): on regarde
// 1) le pointeur principal: doigt (« coarse ») ou souris (« fine »),
// 2) le petit côté de l'écran: moins de 600 px avec un doigt = téléphone.
// Le joueur peut forcer son choix (lien en bas de l'écran-titre); il est mémorisé sur cet appareil.

export type Layout = 'phone' | 'table';
const KEY = 'allegeance.layout';

export function detectLayout(): Layout {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const shortSide = Math.min(screen.width, screen.height);
  return coarse && shortSide < 600 ? 'phone' : 'table';
}

export function savedLayout(): Layout | null {
  try { const v = localStorage.getItem(KEY); return v === 'phone' || v === 'table' ? v : null; }
  catch { return null; }
}

export function saveLayout(v: Layout | null): void {
  try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* stockage indisponible */ }
}

/** Le choix du joueur s'il en a fait un, sinon la détection. */
export function currentLayout(): Layout { return savedLayout() ?? detectLayout(); }
