// What the three parts of the Vassals book read from the game's titles (public: who holds each title and which title it reports to).
export type Titles = Record<string, any>;
/** Highest rank first; the oldest if two share it (rules A, the main title). */
export const mainOf = (T: Titles, who: string): string | null => Object.keys(T).filter((k) => T[k].holder === who).sort((a, b) => T[b].rank - T[a].rank || +a - +b)[0] ?? null;
export const liegeOf = (T: Titles, k: string): string | null => (T[k]?.parent != null && T[T[k].parent] ? String(T[k].parent) : null);
export const vassalsOf = (T: Titles, k: string) => Object.keys(T).filter((v) => String(T[v].parent) === k);
export const placeOf = (name: string) => name.replace(/^\S+ of /, '');
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
