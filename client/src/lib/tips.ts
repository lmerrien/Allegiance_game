// One-time contextual tips: each tip id is remembered per device once shown; only the in-game Restart forgets them.
const P = 'allegeance.tips.';
export const tipSeen = (seat: string, id: string): boolean => { try { return !!localStorage.getItem(P + seat + '.' + id); } catch { return false; } };
export const tipMark = (seat: string, id: string) => { try { localStorage.setItem(P + seat + '.' + id, '1'); } catch { /* stockage indisponible */ } };
/** Forget every tip and the banner history (in-game Restart of the demo). */
export function resetTips() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(P) || k.startsWith('allegeance.banners.') || k.startsWith('allegiance.draft.') || k.startsWith('allegiance.won.')) localStorage.removeItem(k); } catch { /* ignore */ }
}
