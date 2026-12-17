// Unfinished messages and offers, kept on this device (localStorage) until the player sends or deletes them.
// Keys: allegiance.draft.<seat>.<to>.<re>        a message to <to>, answering message <re> (0: a new one)
//       allegiance.draft.<seat>.offer.<to>.<re>  an offer to <to>, or a counter-offer to the offer <re>
export interface DraftInfo { key: string; kind: 'letter' | 'offer'; other: string; re: number; title: string; text: string; at: number }
const P = 'allegiance.draft.';

export const letterKey = (seat: string, other: string, re = 0) => `${P}${seat}.${other}.${re}`;
export const offerKey = (seat: string, to: string, re = 0) => `${P}${seat}.offer.${to}.${re}`;

export function readDraft<T = any>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
export function writeDraft(key: string, d: object | null) {
  try { d ? localStorage.setItem(key, JSON.stringify({ ...d, at: Date.now() })) : localStorage.removeItem(key); } catch { /* storage unavailable */ }
}
export const removeDraft = (key: string) => writeDraft(key, null);

/** This player's unfinished messages and offers, newest first. */
export function listDrafts(seat: string): DraftInfo[] {
  const out: DraftInfo[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || '';
      if (!key.startsWith(`${P}${seat}.`)) continue;
      const p = key.slice(P.length).split('.');                      // [seat, other, re] or [seat, 'offer', to, re]
      const offer = p[1] === 'offer';
      const d = readDraft(key);
      if (!d || (!d.title && !d.text)) continue;
      out.push({ key, kind: offer ? 'offer' : 'letter', other: offer ? p[2] : p[1], re: Number(offer ? p[3] : p[2]) || 0, title: d.title || '', text: d.text || '', at: d.at || 0 });
    }
  } catch { /* storage unavailable */ }
  return out.sort((a, b) => b.at - a.at);
}
