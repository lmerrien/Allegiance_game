// The guide of a scripted demo (server: lib/scenario.js): which card to show, and what is held back, at each moment of the story.
// The phase comes from the server (state.script.phase); the steps inside a phase come from what the guest has done on this device
// (selection, orders given), so a reload lands on the right card. Text lives in i18n (t.guide).
import { t as T } from './i18n';

export type GuideId = 'select' | 'drag' | 'deselect' | 'threat' | 'block' | 'close' | 'replay' | 'muster' | 'again' | 'closeLine'
  | 'outnumbered' | 'ask' | 'answer' | 'answerClose' | 'help' | 'push' | 'pushClose' | 'retreat' | 'claim' | 'claimClose' | 'claiming'
  | 'favour' | 'raise' | 'raiseClose' | 'won';
export interface GuideCard {
  id: GuideId;
  title: string;
  lines: string[];
  progress?: [number, number];     // e.g. 2 of 4 armies in the line
  next?: string;                   // a button that closes this card (an information card)
  show?: 'drawer' | 'free';        // a "Show me" button: opens the drawer, or goes to the Wiltshire army nobody faces yet
  look?: 'south' | 'foe' | 'blocker' | 'front' | 'ally' | 'both'; // where the camera goes when this card appears
  beckon?: 'clock' | 'pile';       // the drawer prop to draw the eye to
  close?: boolean;                 // this card asks to close the turn (the table then draws its button, top right)
}
export interface GuideIn {
  phase: string;
  t: number;                       // turns already played in this phase
  selected: number;                // own armies selected now
  moves: number;                   // own armies with a march ordered this turn
  armies: number;                  // own armies
  lined: number;                   // own armies in the line (muster: ordered this turn, or already holding the first invader; push: ordered this turn)
  meMoved: boolean;                // the army that blocks the first invader has a march ordered
  replied: boolean;                // the guest has opened Sussex's answer
  replied2: boolean;               // ... and Sussex's second letter, asking for a favour
  claimOrdered: boolean;           // a claim is in this turn's orders
  claimStanding: boolean;          // a claim of ours is under way on the board
  flagOrdered: boolean;            // a banner order is in this turn's orders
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
    case 'muster':                                                 // all of Wiltshire marches, all of Essex bars the way
      if (!g.seen('replay')) return c('replay', { next: t.next, beckon: 'clock', show: 'drawer' });
      if (g.lined >= g.armies) return c('closeLine', { close: true });
      return g.t > 0 ? c('again', { show: 'free', look: 'front', progress: [g.lined, g.armies] }) : c('muster', { look: 'front', progress: [g.lined, g.armies] });
    case 'held':                                                   // four against four: nobody pushes; Sussex is the way out
      if (!g.seen('outnumbered')) return c('outnumbered', { next: t.next, look: 'front' });
      return c('ask', { look: 'ally' });
    case 'banner': return g.replied ? c('answerClose', { close: true }) : c('answer', { show: 'drawer', beckon: 'pile' });
    case 'help': return c('help', { close: true, look: 'front' });
    case 'push': return g.lined >= g.armies ? c('pushClose', { close: true }) : c('push', { look: 'front', progress: [g.lined, g.armies] });
    case 'retreat': return c('retreat', { close: true, look: 'front' });
    case 'claim':
      if (g.claimOrdered) return c('claimClose', { close: true });
      if (g.claimStanding) return c('claiming', { close: true });
      return c('claim', { look: 'front' });
    case 'reciprocate':
      if (!g.replied2) return c('favour', { show: 'drawer', beckon: 'pile' });
      return g.flagOrdered ? c('raiseClose', { close: true }) : c('raise', { look: 'both' });
    case 'done': return g.seen('won') ? null : c('won', { next: t.closeCard });
    default: return null;
  }
}

/** What the guide holds back at this point: chips (greyed, with the reason) and drawer props (greyed). */
export function guideLocks(g: GuideIn): { chips: { banner?: string; claim?: string }; props: 'all' | 'allButClock' | 'none' } {
  const t = T().guide;
  if (g.phase === 'march') return { chips: { banner: t.notYet, claim: t.notYet }, props: g.seen('practice') && g.seen('threat') && g.meMoved ? 'allButClock' : 'all' };
  const chips: { banner?: string; claim?: string } = {};
  if (g.phase !== 'reciprocate' || !g.replied2) chips.banner = t.notYet;           // the banner is for the last step, once Sussex's second letter is read
  if (g.phase !== 'claim') chips.claim = t.notYet;                                   // so is the claim
  return { chips, props: 'none' };
}
