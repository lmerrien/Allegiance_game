// The private free-play game this device last started, so the title screen can offer to continue it.
import { api, setGame } from './api';

export interface FreeGame { g: string; seat: string; token: string }
const KEY = 'allegiance.free';
export const savedFree = (): FreeGame | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const saveFree = (s: FreeGame) => { try { localStorage.setItem(KEY, JSON.stringify({ g: s.g, seat: s.seat, token: s.token })); } catch { /* storage unavailable: the page address still holds the game */ } };
/** The turn the saved game has reached, or null if the server no longer has it. */
export async function savedTurn(s: FreeGame): Promise<number | null> {
  setGame(s.g);
  try { const m = await api.meta(); return m.exists ? m.turn ?? null : null; }
  catch { return null; }
  finally { setGame(null); }
}
