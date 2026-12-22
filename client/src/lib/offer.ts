// Offers: the words of an offer letter, shared by the sheet that writes one (OfferDoc) and the one that reads one (LettersDoc).
// The server keeps only the terms (lib/agreements.js); the title and the note are written here, and the player may rewrite the note.
import type { Agreement, Offer, Pact, Side } from './api';
import { t as T } from './i18n';
import TABLE from '../../../lib/pacts.json';                         // every kind of pact, shared with the server (see lib/pacts.js)

export const PACTS = Object.keys(TABLE) as Pact[];
export const MIRRORED = PACTS.filter((p) => TABLE[p].both);
export const WITH_THIRD = PACTS.filter((p) => TABLE[p].third);
/** 'against' or 'toward': how a pact is aimed at its third realm. */
export const aim = (p: Pact) => (TABLE[p].third === 'against' ? 'against' : 'toward') as 'against' | 'toward';
const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((a, x, i) => a.replaceAll(`{${i}}`, String(x)), s);
const join = (a: string[]) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

/** The pacts both sides grant (mirrored) and the one-sided ones, as phrases for the letter. */
function parts(side: Side, mine: boolean, third: string): string[] {
  const o = T().offer, out: string[] = [];
  for (const p of MIRRORED) if (side.pacts.includes(p)) out.push(fill(o.pactText[p], third));
  for (const p of PACTS) if (!MIRRORED.includes(p) && side.pacts.includes(p)) out.push(fill((mine ? o.giveText : o.askText)[p], third));
  if (side.ecu) out.push(`${side.ecu} écus`);
  if (side.ept) out.push(`${side.ept} écus each turn`);
  return out;
}

/** "Offer: non-aggression, passage and neutrality": the title of the letter. */
export function offerTitle(offer: Offer): string {
  const o = T().offer, names: string[] = [];
  for (const p of PACTS) if (offer.give.pacts.includes(p) || offer.ask.pacts.includes(p)) names.push(o.short[p]);
  if (offer.give.ecu || offer.give.ept || offer.ask.ecu || offer.ask.ept) names.push('écus');
  return fill(o.offerOf, join(names)).slice(0, 80);
}

/** The note written for the player ("My lord of Sussex, I propose …"). */
export function offerNote(offer: Offer, to: string, third: string, turn: number): string {
  const o = T().offer;
  const pacts = MIRRORED.filter((p) => offer.give.pacts.includes(p)).map((p) => fill(o.pactText[p], third));
  const gives = parts({ ...offer.give, pacts: offer.give.pacts.filter((p) => !MIRRORED.includes(p)) }, true, third);
  const asks = parts({ ...offer.ask, pacts: offer.ask.pacts.filter((p) => !MIRRORED.includes(p)) }, false, third);
  const out: string[] = [];
  if (pacts.length) out.push(`${o.prop} ${join(pacts)}.`);
  if (gives.length) out.push(fill(o.offerIs, join(gives)));
  if (asks.length) out.push(fill(gives.length ? o.inReturn : o.iAsk, join(asks)));
  out.push(offer.turns == null ? o.stands : fill(o.lastsText, offer.turns));
  out.push(offer.valid === 0 ? o.holdsTurn : fill(o.holdsTill, turn + offer.valid));
  return fill(o.lord, to) + out.join(' ');
}

/** What one side of an offer reads as, line by line (the terms box and the confirmation card). */
export function sideLines(side: Side, third: string): string[] {
  const o = T().offer, out: string[] = [];
  for (const p of PACTS) if (side.pacts.includes(p)) out.push(WITH_THIRD.includes(p) ? `${o.pacts[p]} ${o[aim(p)]} ${third}` : o.pacts[p]);
  if (side.ecu) out.push(`${side.ecu} écus, once`);
  if (side.ept) out.push(`${side.ept} écus each turn`);
  return out;
}

/** What accepting changes, for the confirmation card: the pacts that bind both sides, how long, and what each side grants besides. */
export function acceptLines(offer: Offer, who: string, third: string): string[] {
  const o = T().offer, out: string[] = [];
  const both = MIRRORED.filter((p) => offer.give.pacts.includes(p));
  if (both.length) out.push(fill(o.bound, who, join(both.map((p) => o.pacts[p].toLowerCase()))) + ' ' + (offer.turns == null ? o.noEndText : fill(o.lastsLine, offer.turns)));
  else out.push(offer.turns == null ? o.noEndText : fill(o.lastsLine, offer.turns));
  const own = (s: Side) => sideLines({ ...s, pacts: s.pacts.filter((p) => !MIRRORED.includes(p)) }, third).map((x) => x.toLowerCase());
  if (own(offer.ask).length) out.push(fill(o.youGiveLine, who, join(own(offer.ask))));
  if (own(offer.give).length) out.push(fill(o.youGetLine, who, join(own(offer.give))));
  return out;
}

export interface Clause { what: string; who: string; diplomatic: boolean }
/** An agreement seen from `me`: who the other party is, its clauses, and where it stands on `turn`. */
export function viewAgreement(a: Agreement, me: string, turn: number, third: (k: string) => string) {
  const g = T().agree, o = T().offer, mine = a.a === me;
  const gives = mine ? a.give : a.ask, gets = mine ? a.ask : a.give;
  const name = (p: Pact) => o.pacts[p] + (WITH_THIRD.includes(p) && a.third ? ' ' + fill(g[aim(p)], third(a.third)) : '');
  const clauses: Clause[] = [];
  for (const p of MIRRORED) if (gives.pacts.includes(p)) clauses.push({ what: name(p), who: g.both, diplomatic: true });
  for (const p of PACTS) if (!MIRRORED.includes(p)) {
    if (gives.pacts.includes(p)) clauses.push({ what: name(p), who: g.youGive, diplomatic: true });
    if (gets.pacts.includes(p)) clauses.push({ what: name(p), who: g.youGet, diplomatic: true });
  }
  for (const [side, who] of [[gives, g.youGive], [gets, g.youGet]] as [Side, string][]) {
    if (side.ecu) clauses.push({ what: `${side.ecu} écus`, who, diplomatic: false });
    if (side.ept) clauses.push({ what: `${side.ept} écus each turn`, who, diplomatic: false });
  }
  const past = a.end != null && turn > a.end, left = a.end == null ? null : a.end - turn + 1;
  const soon = !past && left != null && left <= 2;
  return { id: a.id, other: mine ? a.b : a.a, clauses, past, soon, broken: a.broken != null,
    span: a.end == null ? fill(g.spanOpen, a.start) : fill(g.span, a.start, a.end),
    until: a.end == null ? g.noEnd : fill(g.last, a.end),
    status: a.broken != null ? g.statusBroken : past ? g.statusPast : soon ? fill(g.statusSoon, left!) : g.statusLive };
}
