// The goal of a free-play game: grow the player's territory by half (GOAL_FACTOR, default 1.5) from what it was on the first day.
// Territory = the land the player holds, whatever province it is in, counted in square units (d²) from the land grid (run-length coded).
// The baseline and the win are kept in their own row, `<game>.goal`: { base, target, won: null | { turn, area } }. Once won it stays won
// (the player may keep playing; the land can fall again).
'use strict';

const FACTOR = +process.env.GOAL_FACTOR || 1.5;
const rowId = (game) => game + '.goal';

/** The land of `seat`, in d². keys = the realm letters in order (the land grid holds the index + 1). */
function area(state, keys, seat) {
  const v = keys.indexOf(seat) + 1; let n = 0;
  for (let i = 0; i < state.land.length; i += 2) if (state.land[i] === v) n += state.land[i + 1];
  return Math.round(n / 64);
}

/** A new or restarted game: today's territory becomes the baseline. */
async function start(store, game, state, keys, seat) {
  const base = area(state, keys, seat);
  await store.putGame({ id: rowId(game), turn: 1, state: { base, target: Math.ceil(base * FACTOR), won: null }, report: [], deadline: null });
}

/** { base, target, now, won } for the state given, or null when the game has no goal row. */
async function read(store, game, state, keys, seat) {
  const r = await store.getGame(rowId(game)); if (!r) return null;
  return { base: r.state.base, target: r.state.target, won: r.state.won, now: area(state, keys, seat) };
}

/** After a turn is resolved: record the win the first time the target is reached. */
async function check(store, game, state, keys, seat, turn) {
  const r = await store.getGame(rowId(game)); if (!r || r.state.won) return;
  const now = area(state, keys, seat);
  if (now >= r.state.target) await store.putGame(Object.assign({}, r, { state: Object.assign({}, r.state, { won: { turn, area: now } }) }));
}

module.exports = { area, start, read, check, FACTOR };
