// Letters between players: private, sent at once (not an order). Kept apart from the game state, so that resolving a turn never
// overwrites them: one extra row of the games table ("<game>.letters"), whose `turn` column is used as a version number.
'use strict';
const MAX_TITLE = 80, MAX_TEXT = 2000, MAX_KEPT = 1000;
const rowId = (game) => game + '.letters';
const row = (game, version, box) => ({ id: rowId(game), turn: version, state: box, report: [], deadline: null });

/** Empty the mail bag (new game, restart of the demo). */
const clear = (store, game) => store.putGame(row(game, 1, { next: 1, letters: [] }));

/** Read-modify-write, retried when another request wrote in between. change(box) edits box and returns the answer. */
async function update(store, game, change) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let r = await store.getGame(rowId(game));
    if (!r) { await clear(store, game); r = await store.getGame(rowId(game)); }
    const box = JSON.parse(JSON.stringify(r.state)), out = change(box);
    if (out === undefined) return { ok: true };                       // nothing to write
    if (await store.updateGameIfTurn(rowId(game), r.turn, { turn: r.turn + 1, state: box })) return { ok: true, out };
  }
  return { ok: false };
}

/** What one seat may see: the letters it sent or received. Whether the other side has opened a letter is never told. */
const view = (box, seat) => box.letters.filter((l) => l.from === seat || l.to === seat)
  .map((l) => (l.to === seat ? l : Object.assign({ id: l.id, from: l.from, to: l.to, title: l.title, text: l.text, turn: l.turn, at: l.at }, l.offer ? { offer: l.offer } : {})));

async function list(store, game, seat) {
  const r = await store.getGame(rowId(game));
  return r ? view(r.state, seat) : [];
}

function send(store, game, { from, to, title, text, turn, offer }) {
  return update(store, game, (box) => {
    const letter = { id: box.next++, from, to, title, text, turn, at: new Date().toISOString(), read: false };
    if (offer) letter.offer = offer;                                  // an offer: the terms travel with the letter, and the signature is written on it
    box.letters = box.letters.concat(letter).slice(-MAX_KEPT);
    return view(box, from);
  });
}

/** The seat has opened one message it received. */
function markRead(store, game, seat, id) {
  return update(store, game, (box) => {
    const letter = box.letters.find((l) => l.id === id && l.to === seat && !l.read);
    if (!letter) return undefined;
    letter.read = true;
    return true;
  });
}

/** The offer in letter `id` was signed: written on the letter itself, so both sides see it (the one event the game tracks). */
function markSigned(store, game, id, signed) {
  return update(store, game, (box) => {
    const letter = box.letters.find((l) => l.id === id && l.offer && !l.offer.signed);
    if (!letter) return undefined;
    letter.offer.signed = signed;
    return true;
  });
}

module.exports = { MAX_TITLE, MAX_TEXT, clear, list, send, markRead, markSigned, update };
