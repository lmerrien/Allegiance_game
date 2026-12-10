// The name a realm is known by on screen: the place of its highest title ("Baron of Anjou" → "Anjou").
// Players are keyed by letters inside the game; the letters are never shown. Same rule as realmName in lib/names.js.
export function realmName(state: any, key: string | null | undefined): string {
  if (!key) return '';
  const T = state?.led?.titles || {};
  let best: any = null, bk = '';
  for (const k of Object.keys(T)) {
    const t = T[k]; if (t.holder !== key) continue;
    if (!best || t.rank > best.rank || (t.rank === best.rank && +k < +bk)) { best = t; bk = k; }
  }
  if (best) return String(best.name).replace(/^\S+ of /, '');
  const st = (state?.structures || []).find((s: any) => s.owner === key && s.name);
  return st ? st.name : key;
}

// The turn report comes from the engine with realms written as their letters ("B takes ground from open land", "absorbed by H").
// Put the realm names back in. Only a lone letter in a place where the engine writes a realm is replaced, so articles ("A strip of…") stay.
const LEAD = /^(\s*)([A-Za-z])(?=’s| (?:takes|army|claims|destroys|cannot|founds|raises|completes|disbands|levies|has designated|now holds|also takes)\b)/;
const AFTER = /(\b(?:from|by|of|overlaps a|The|takes) )([A-Za-z])(?![\w\d])/g;
const IS = /(: )([A-Za-z])(?= is no longer)/;
export function nameReportLine(line: string, state: any, keys: string): string {
  const swap = (pre: string, k: string) => (keys.includes(k) ? pre + realmName(state, k) : pre + k);
  return line.replace(LEAD, (_m, pre, k) => swap(pre, k)).replace(AFTER, (_m, pre, k) => swap(pre, k)).replace(IS, (_m, pre, k) => swap(pre, k));
}
