// Agreements between two players (design: Allegiance — negotiation screen). The game does not negotiate and does not enforce:
// an offer is a letter that carries its terms (lib/letters.js), silence is a valid answer, and the only event the game tracks is
// "accepted as is", which creates an agreement. Kept apart from the game state, like the letters, in one extra row of the games
// table ("<game>.agreements") whose `turn` column is a version number.
'use strict';
const PACTS = ['nap', 'def', 'off', 'pass', 'neu'];          // non-aggression, defensive alliance, offensive alliance, right of passage, neutrality
const MIRRORED = ['nap', 'def', 'off'];                      // a pact that binds both sides: chosen on one side, it stands on both
const WITH_THIRD = ['off', 'neu'];                           // aimed at a third realm
const MAX_TURNS = 99, MAX_VALID = 9, MAX_MONEY = 9999;
const rowId = (game) => game + '.agreements';
const row = (game, version, box) => ({ id: rowId(game), turn: version, state: box, report: [], deadline: null });
const clear = (store, game) => store.putGame(row(game, 1, { next: 1, agreements: [] }));

async function update(store, game, change) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let r = await store.getGame(rowId(game));
    if (!r) { await clear(store, game); r = await store.getGame(rowId(game)); }
    const box = JSON.parse(JSON.stringify(r.state)), out = change(box);
    if (out === undefined) return { ok: true };
    if (await store.updateGameIfTurn(rowId(game), r.turn, { turn: r.turn + 1, state: box })) return { ok: true, out };
  }
  return { ok: false };
}

/** Check what a client sent and return the offer as it is kept, or { error }. `keys` = the seats of the game, `money` = whether
 *  écus may be offered yet (payments are a later step: off, the amounts are refused). `turn` = the turn the letter is sent in. */
function cleanOffer(raw, { from, to, keys, turn, money }) {
  if (!raw || typeof raw !== 'object') return { error: 'No terms.' };
  const side = (s) => {
    s = s && typeof s === 'object' ? s : {};
    const pacts = PACTS.filter((p) => Array.isArray(s.pacts) && s.pacts.includes(p));
    const out = { pacts };
    for (const k of ['ecu', 'ept']) if (s[k]) {
      const n = Math.floor(+s[k]);
      if (!money) return { error: 'Écus cannot be offered yet.' };
      if (!(n >= 1 && n <= MAX_MONEY)) return { error: 'An amount of écus must be between 1 and ' + MAX_MONEY + '.' };
      out[k] = n;
    }
    if (out.ecu && out.ept) return { error: 'Choose écus once or per turn, not both, on the same side.' };
    return out;
  };
  const give = side(raw.give), ask = side(raw.ask);
  if (give.error || ask.error) return { error: give.error || ask.error };
  for (const p of MIRRORED) if (give.pacts.includes(p) !== ask.pacts.includes(p)) return { error: 'A pact binds both sides.' };
  if (['ecu', 'ept'].some((k) => give[k] && ask[k])) return { error: 'Écus go one way only.' };
  if (!give.pacts.length && !ask.pacts.length && !['ecu', 'ept'].some((k) => give[k] || ask[k])) return { error: 'The offer holds no terms.' };
  const needsThird = [...give.pacts, ...ask.pacts].some((p) => WITH_THIRD.includes(p));
  let third = null;
  if (needsThird) {
    third = String(raw.third || '');
    if (third.length !== 1 || third === from || third === to || !keys.includes(third)) return { error: 'Name the third realm.' };
  }
  const open = raw.turns == null || raw.turns === '' || raw.turns === false;
  const turns = open ? null : Math.floor(+raw.turns);
  if (!open && !(turns >= 1 && turns <= MAX_TURNS)) return { error: 'An agreement lasts between 1 and ' + MAX_TURNS + ' turns.' };
  const valid = Math.floor(+raw.valid);
  if (!(valid >= 0 && valid <= MAX_VALID)) return { error: 'An offer stays open between 0 and ' + MAX_VALID + ' turns.' };
  return { offer: { give, ask, third, turns, valid, till: turn + valid, signed: null } };
}

/** The offer as the letter shows it: is it still open on `turn`? */
const lapsed = (offer, turn) => !offer.signed && turn > offer.till;

/** Sign the offer carried by letter `id`: the agreement is made once (a second tap finds it). Returns { agreement } or { error }. */
function accept(store, game, { seat, id, turn }) {
  const lettersId = game + '.letters';
  return (async () => {
    const lr = await store.getGame(lettersId); if (!lr) return { error: 'No such offer.' };
    const letter = lr.state.letters.find((l) => l.id === id);
    if (!letter || !letter.offer || letter.to !== seat) return { error: 'No such offer.' };
    const offer = letter.offer;
    let made = null, error = null;
    const r = await update(store, game, (box) => {
      const had = box.agreements.find((a) => a.letter === id);
      if (had) { made = had; return undefined; }
      if (offer.signed) { error = 'This offer was already signed.'; return undefined; }
      if (turn > offer.till) { error = 'This offer has lapsed.'; return undefined; }
      const a = { id: box.next++, letter: id, a: letter.from, b: letter.to, give: offer.give, ask: offer.ask, third: offer.third,
        start: turn, end: offer.turns == null ? null : turn + offer.turns, broken: null };
      box.agreements.push(a); made = a; return a;
    });
    if (!r.ok) return { error: 'Try again.' };
    if (error) return { error };
    return { agreement: made };
  })();
}

/** An agreement one side did not respect (seen by lib/chronicle.js): its seal is broken from `turn` on, and it pays nothing more. */
function breakPact(store, game, id, turn) {
  return update(store, game, (box) => { const a = box.agreements.find((x) => x.id === id && x.broken == null); if (!a) return undefined; a.broken = turn; return true; });
}

/** Seen from one seat: the agreements it is a party to. */
async function list(store, game, seat) {
  const r = await store.getGame(rowId(game));
  return r ? r.state.agreements.filter((a) => a.a === seat || a.b === seat) : [];
}

/** The payments due when `turn` closes: [{ id, from, to, amount }]. An agreement signed in turn T pays its one-off écus when T closes, and its
 *  per-turn écus at the close of every turn from T on, for as many turns as it lasts. A broken agreement pays nothing. */
async function dealsFor(store, game, turn) {
  const r = await store.getGame(rowId(game)), out = [];
  for (const a of r ? r.state.agreements : []) {
    if (a.broken != null || turn < a.start || (a.end != null && turn >= a.end)) continue;
    const pay = (side, from, to) => {
      if (side.ecu && turn === a.start) out.push({ id: a.id, from, to, amount: side.ecu });
      if (side.ept) out.push({ id: a.id, from, to, amount: side.ept });
    };
    pay(a.give, a.a, a.b); pay(a.ask, a.b, a.a);
  }
  return out;
}

module.exports = { dealsFor, PACTS, MIRRORED, WITH_THIRD, clear, cleanOffer, lapsed, accept, breakPact, list };
