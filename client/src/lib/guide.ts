// The guide of a scripted demo (server: lib/scenario.js): which card to show, and what is held back, at each moment of the story.
// The phase comes from the server (state.script.phase); the steps inside a phase come from what the guest has done on this device
// (selection, orders given), so a reload lands on the right card. Text lives in i18n (t.guide).
import { t as T } from './i18n';

export type GuideId = 'select' | 'drag' | 'close' | 'playing' | 'replay' | 'block' | 'rescue' | 'claim' | 'claimClose' | 'claiming' | 'done';
export interface GuideCard {
  id: GuideId;
  title: string;
  lines: string[];
  progress?: [number, number];     // e.g. 2 of 4 armies ordered
  next?: string;                   // a button that closes this card (an information card)
  show?: 'foe' | 'ally';           // a "Show me" button that brings that realm's armies into view
  beckon?: 'clock';                // the drawer prop to draw the eye to
}
export interface GuideIn {
  phase: string; t: number; forced: boolean;
  selected: number;                // own armies selected now
  moves: number;                   // own armies with a march ordered this turn
  armies: number;                  // own armies (the demo asks for a single march: the nearest army blocks the invader)
  claimOrdered: boolean;           // a claim is in this turn's orders
  claimStanding: boolean;          // a claim of ours is under way on the board
  busy: boolean;                   // the turn is being played
  seen: (id: string) => boolean;   // information cards already closed
  selectedOnce: boolean;           // the guest has selected an army at least once (the first card does not come back)
}

export function guideCard(g: GuideIn): GuideCard | null {
  const t = T().guide, c = (id: GuideId, extra: Partial<GuideCard> = {}): GuideCard => ({ id, title: t[id].title, lines: [...t[id].lines], ...extra });
  if (g.busy) return c('playing');
  switch (g.phase) {
    case 'march':
      if (g.moves >= 1) return c('close', { beckon: 'clock', show: 'foe' });
      return g.selected > 0 || g.selectedOnce ? c('drag', { show: 'foe' }) : c('select', { show: 'foe' });
    case 'block': {
      if (!g.seen('replay')) return c('replay', { next: t.next, beckon: 'clock' });
      const k = c('block', { show: 'foe' });
      if (g.t >= 2) k.lines.push(t.blockHint);
      return k;
    }
    case 'rescue': {
      if (!g.seen('replay')) return c('replay', { next: t.next, beckon: 'clock' });
      const k = c('rescue', { show: 'ally' }); if (g.forced) k.lines[0] = t.rescueForced; return k;
    }
    case 'claim':
      if (g.claimStanding && !g.claimOrdered) return c('claiming');
      if (g.claimOrdered) return c('claimClose');
      return c('claim');
    case 'done': return g.seen('done') ? null : c('done', { next: t.closeCard });
    default: return null;
  }
}

/** What the guide holds back at this point: chips (greyed, with the reason) and drawer props (greyed). */
export function guideLocks(g: GuideIn): { chips: { banner?: string; claim?: string }; props: 'all' | 'allButClock' | 'none' } {
  const t = T().guide;
  if (g.phase === 'march') return { chips: { banner: t.notYet, claim: t.notYet }, props: g.moves >= 1 ? 'allButClock' : 'all' };
  if (g.phase === 'block' || g.phase === 'rescue') return { chips: { claim: t.claimLater }, props: 'none' };
  return { chips: {}, props: 'none' };
}
