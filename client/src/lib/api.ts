// Accès au serveur: une fonction par route de l'API (lib/router.js). Aucune logique de jeu ici.

export interface Meta { game: string; exists: boolean; turn?: number; deadline?: string | null; resolving?: boolean; realms?: string }
export interface DemoInfo { demo: boolean; seat: string | null; turn?: number; script?: string | null; seats?: { seat: string; index: number; name?: string; title?: string | null }[] }
export interface Seat { seat: string; token: string; turn?: number }
/** Un ordre tel que le serveur le range (lib/router.js): op = 'move' | 'claim' | … */
export interface Order { op: string; army?: string; building?: number | unknown; x?: number; y?: number; r?: number; kind?: string; color?: unknown; on?: unknown; at?: [number, number] }
/** The claim the server proposes: ok + the grid cells it would take (gw cells per row, 8 per d), or why not. target/cands: owner index of the ground (0 = open land). */
export interface ClaimPreview { ok: boolean; why?: string | null; cells?: number[]; gw?: number; target?: number; cands?: number[]; need?: number }
/** What the server says about one army's four orders (see engine `avail`): on = currently ordered, ok = may be ordered (or cancelled), why = reason when not. */
export interface OrderState { on: boolean; ok: boolean; why: string | null }
export interface Avail { banner: OrderState; claim: OrderState; build: OrderState; disband: OrderState; buildKinds?: string[]; moving: boolean; flag: string | null }
/** May this building raise an army now (engine `availRaise`)? on = one is ordered here this turn; ok = may be ordered (or cancelled, when on); why = reason when not. */
export interface RaiseState { on: boolean; ok: boolean; why: string | null }
export interface Notice { kind: 'terms' | 'revoke' | 'levy' | 'unlevy' | 'release' | 'renounce' | 'detach' | 'lower' | 'pledge' | 'withdraw' | 'accept' | 'left'; turn: number; to: string; by: string; at: string; army?: string; banner?: string; owner?: string; title?: string }
/** A private letter. `read` is only told to its recipient. */
export interface Letter { id: number; from: string; to: string; title?: string; text: string; turn: number; at: string; read?: boolean; offer?: Offer }
export type Pact = keyof typeof import('../../../lib/pacts.json');   // the kinds of pact, shared with the server
/** One side of an offer: the pacts it grants and, when money is open in the profile, écus once (ecu) or every turn (ept). */
export interface Side { pacts: Pact[]; ecu?: number; ept?: number }
/** The terms an offer letter carries. till = the last turn it can be accepted in; signed = set once accepted (the one event the game tracks). */
export interface Offer { give: Side; ask: Side; third: string | null; turns: number | null; valid: number; till?: number; signed?: { turn: number; agreement: number } | null }
export interface Agreement { id: number; letter: number; a: string; b: string; give: Side; ask: Side; third: string | null; start: number; end: number | null; broken: number | null }
/** A vassal contract (server: lib/contracts.js): vassal title `tid` bound to the title `liege`. c = tribute in crowns, a = armies of the levy; next = amended terms and the turn they start. levied / designated = army names. */
export interface Contract { tid: string; liege: string; vassal: string; lord: string; c: number; a: number; next: { c: number; a: number; from: number; on?: number } | null; levied: string[]; designated: string[] }
/** next = the designated armies the coming opening hands to this seat: it may already write their orders. */
export interface Contracts { contracts: Contract[]; next: string[] }
export type ContractAct = { act: 'terms'; title: string; c: number; a: number } | { act: 'revoke' | 'renounce' | 'detach'; title: string } | { act: 'levy'; army: string; title?: string } | { act: 'unlevy' | 'release'; army: string };
export interface Pledge { id: number; from: string; to: string; tid: string }
/** What this deployment shows and allows (server: lib/profiles.js). */
export type Feature = 'banner' | 'claim' | 'build' | 'disband' | 'lower' | 'pledge' | 'letters' | 'agreements' | 'agreementMoney' | 'raise' | 'contracts';
export type PropLook = 'on' | 'grey' | 'hidden';
export interface Profile {
  name: 'demo' | 'test' | 'game'; label: string | null; splash: 'demo' | 'test' | null; zoom: boolean; cinematic?: boolean; tips: boolean; restart: boolean; endButton?: boolean;
  script?: string | null; layout?: 'phone' | 'table' | null;   // a scripted demo (lib/scenario.js) and a layout the profile fixes
  features: Record<Feature, boolean>; props: Record<'book' | 'scroll' | 'pile' | 'clock' | 'chest', PropLook>;
}
export interface GameState { turn: number; deadline: string | null; report: string[] | null; state: any }

/** The seat's war chest (server: engine `treasury`). held = in the chest now; chest = after this turn's one-off costs. */
export interface Treasury {
  turn: number; held: number; chest: number; spent: { op: string; kind: string | null; army: string | null; cost: number }[];
  provinces: { name: string; land: number; income: number }[]; buildings: { name: string; kind: string; upkeep: number; building?: boolean }[];
  last?: { turn: number; income: number; upkeep: number; paid: { tribute?: boolean; other: string; out: boolean; due: number; paid: number }[] } | null;   // the last close
  deals?: { id: number | string; tribute?: boolean; other: string; out: boolean; amount: number }[];   // écus agreed with another realm, settled at the close
  joining: { name: string; land: number; income: number }[];   // ground that joins a province when the turn runs
  income: number; upkeep: number; armies: number; raising: number; leaving: number; armyUpkeep: number; nextArmy: number;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Network failure (no answer at all): the browser's own message is "Load failed" / "Failed to fetch"; we say it plainly. */
export class NoAnswer extends Error { constructor() { super('no answer'); } }

async function call<T>(path: string, init?: RequestInit, retry = !init?.method): Promise<T> {   // lectures: une reprise; écritures: seulement si demandé
  let res: Response;
  try {
    res = await fetch('/api/' + path, {
      cache: 'no-store',
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init?.headers,
    });
  } catch {
    if (retry) { await new Promise((r) => setTimeout(r, 1500)); return call<T>(path, init, false); }   // une seule reprise
    throw new NoAnswer();
  }
  let body: any = null;
  try { body = await res.json(); } catch { /* réponse vide */ }
  if (!res.ok) throw new ApiError((body && body.error) || res.statusText || 'erreur', res.status);
  return body as T;
}
const post = <T>(path: string, data?: unknown, retry = false) =>
  call<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) }, retry);
const qs = (o: Record<string, string>) => '?' + new URLSearchParams(o).toString();

export const api = {
  meta: () => call<Meta>('meta'),
  profile: () => call<Profile>('profile'),
  world: () => call<any>('world'),
  state: () => call<GameState>('state'),
  orders: (seat: string, token: string) => call<{ turn: number; orders: Order[] }>('orders' + qs({ seat, token })),
  sendOrders: (seat: string, token: string, orders: Order[], turn?: number) =>
    post<{ ok: boolean; turn: number; count: number }>('orders', { seat, token, orders, turn }, true),   // remplace toute la liste: sans danger à répéter
  claimPreview: (seat: string, token: string, army: string, at?: [number, number]) => post<ClaimPreview>('claim-preview', { seat, token, army, at }),
  claimsOrdered: (seat: string, token: string) => call<{ claims: { seat: string; army: string; color: string; cells: number[]; gw: number; need: number }[] }>('claims-ordered' + qs({ seat, token })),
  avail: (seat: string, token: string, army: string, orders: Order[]) => post<Avail>('avail', { seat, token, army, orders }),
  availRaise: (seat: string, token: string, building: number, orders: Order[]) => post<{ raise: RaiseState }>('avail', { seat, token, building, orders }, true),   // read only
  act: (seat: string, token: string, act: 'lower' | 'unclaim', army: string) => post<{ ok: boolean; army: string; was: string; shown: string }>('act', { seat, token, act, army }, false),   // an act is never retried blindly
  pledges: (seat: string, token: string) => call<{ turn: number; pledges: Pledge[] }>('pledges' + qs({ seat, token })),
  pledgeAct: (seat: string, token: string, data: { act: 'pledge'; title: string; to: string } | { act: 'withdraw'; id: number } | { act: 'accept'; id: number; target: string }) =>
    post<{ ok: boolean; pledges: Pledge[] }>('act', { seat, token, ...data }, false),
  contracts: (seat: string, token: string) => call<Contracts>('contracts' + qs({ seat, token })),
  contractAct: (seat: string, token: string, data: ContractAct) => post<Contracts & { ok: boolean }>('act', { seat, token, ...data }, false),
  letters: (seat: string, token: string) => call<{ letters: Letter[] }>('letters' + qs({ seat, token })),
  sendLetter: (seat: string, token: string, to: string, title: string, text: string, offer?: Offer) => post<{ ok: boolean; letters: Letter[] }>('letters', { seat, token, to, title, text, offer }, false),
  improveLetter: (seat: string, token: string, text: string, toName: string, fromName: string, re?: number, forOffer?: boolean) => post<{ text: string }>('letters/improve', { seat, token, text, toName, fromName, re, forOffer }, false),
  acceptOffer: (seat: string, token: string, id: number, text?: string) => post<{ ok: boolean; agreement: Agreement; letters: Letter[]; agreements: Agreement[] }>('offers/accept', { seat, token, id, text }, false),
  agreements: (seat: string, token: string) => call<{ agreements: Agreement[] }>('agreements' + qs({ seat, token })),
  readLetter: (seat: string, token: string, id: number) => post<{ ok: boolean }>('letters/read', { seat, token, id }, false),
  treasury: (seat: string, token: string, orders: Order[]) => post<Treasury>('treasury', { seat, token, orders }, true),   // read only
  notices: (seat: string, token: string) => call<{ turn: number; notices: Notice[] }>('notices' + qs({ seat, token })),
  demo: {
    info: () => call<DemoInfo>('demo'),
    start: (seat?: string) => post<Seat>('demo/start', { seat }),
    reset: (seat?: string) => post<Seat>('demo/reset', { seat }),
    resolve: (token: string) => post<any>('demo/resolve', { token }, false),
  },
};
