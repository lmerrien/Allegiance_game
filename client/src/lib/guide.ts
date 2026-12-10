// The guide of a scripted demo (server: lib/scenario.js): which card to show, and what is held back, at each moment of the story.
// The phase comes from the server (state.script.phase); the steps inside a phase come from what the guest has done on this device
// (selection, orders given), so a reload lands on the right card. Text lives in i18n (t.guide).
import { t as T } from './i18n';

export type GuideId = 'select' | 'drag' | 'deselect' | 'threat' | 'block' | 'close' | 'playing' | 'replay' | 'rescue' | 'retreat' | 'claim' | 'claimClose' | 'claiming' | 'done';
export interface GuideCard {
  id: GuideId;
  title: string;
  lines: string[];
  progress?: [number, number];     // e.g. 2 of 4 armies ordered
  next?: string;                   // a button that closes this card (an information card)
  show?: 'foe' | 'ally' | 'drawer'; // a "Show me" button: brings that realm's army into view, or opens the drawer
  look?: 'south' | 'foe' | 'blocker'; // where the camera goes when this card appears
  beckon?: 'clock';                // the drawer prop to draw the eye to
  close?: boolean;                 // a "Close the turn" button on the card itself (the card goes away while the turn is played)
}
export interface GuideIn {
  phase: string; t: number; forced: boolean;
  selected: number;                // own armies selected now
  moves: number;                   // own armies with a march ordered this turn
  armies: number;                  // own armies (the demo asks for a single march: the nearest army blocks the invader)
  meMoved: boolean;                // the army that blocks the invader has a march ordered
  claimOrdered: boolean;           // a claim is in this turn's orders
  claimStanding: boolean;          // a claim of ours is under way on the board
  busy: boolean;                   // the turn is being played
  seen: (id: string) => boolean;   // information cards already closed
  selectedOnce: boolean;           // the guest has selected an army at least once (the first card does not come back)
}

export function guideCard(g: GuideIn): GuideCard | null {
  const t = T().guide, c = (id: GuideId, extra: Partial<GuideCard> = {}): GuideCard => ({ id, title: t[id].title, lines: [...t[id].lines], ...extra });
  if (g.busy) return null;                                         // the card goes away while the turn is played
  switch (g.phase) {
    case 'march':
      if (!g.seen('practice')) {                                   // learn the gesture on an army of the south, away from the invader
        if (g.moves >= 1) return c('deselect');
        return g.selected > 0 || g.selectedOnce ? c('drag') : c('select', { look: 'south' });
      }
      if (!g.seen('threat')) return c('threat', { next: t.next, look: 'foe' });
      if (!g.meMoved) return c('block', { look: 'blocker' });
      return c('close', { close: true });
    case 'rescue': {
      if (!g.seen('replay')) return c('replay', { next: t.next, beckon: 'clock', show: 'drawer' });
      const k = c('rescue', { show: 'ally', close: true }); if (g.forced) k.lines[0] = t.rescueForced; return k;
    }
    case 'retreat': return c('retreat', { show: 'foe', close: true });
    case 'claim':
      if (g.claimStanding && !g.claimOrdered) return c('claiming', { close: true });
      if (g.claimOrdered) return c('claimClose', { close: true });
      return c('claim');
    case 'done': return g.seen('done') ? null : c('done', { next: t.closeCard });
    default: return null;
  }
}

/** What the guide holds back at this point: chips (greyed, with the reason) and drawer props (greyed). */
export function guideLocks(g: GuideIn): { chips: { banner?: string; claim?: string }; props: 'all' | 'allButClock' | 'none' } {
  const t = T().guide;
  if (g.phase === 'march') return { chips: { banner: t.notYet, claim: t.notYet }, props: g.seen('practice') && g.seen('threat') && g.meMoved ? 'allButClock' : 'all' };
  if (g.phase === 'rescue' || g.phase === 'retreat') return { chips: { claim: t.claimLater }, props: 'none' };
  return { chips: {}, props: 'none' };
}
