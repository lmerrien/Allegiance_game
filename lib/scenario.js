// Scripted demo: the computer plays a few realms with a set intent, turn after turn, while the guide on the phone tells the story.
// A profile names its script (lib/profiles.js, field `script`). The script lives in the game state as `state.script`
// ({ name, run, phase, since, t }) so a reload, or another device, picks the story up where it is.
//
// Script "essex" (10 Dec): the guest is the Baron of Essex (U).
//   march   — turn 12: the guest learns to select and march; Wiltshire (V) gathers on Essex's eastern border;
//             Surrey (b), Essex's ally, raises Essex's banner and waits on its own border.
//   block   — Wiltshire marches on Essex's castle every turn; the guest must stop it (as many armies as Wiltshire in contact).
//             Surrey stays on its side of the border.
//   rescue  — Wiltshire is held: Surrey, under Essex's banner, marches on Wiltshire's armies; together they push them back.
//   retreat — every Wiltshire army is back on Wiltshire land: it withdraws towards its castle, Surrey goes home (one turn).
//   claim   — the guest claims Wiltshire land next to Essex.
//   done    — the claim has taken land: the guided part is over.
'use strict';

const D = 34;   // engine pixels per d

const SCRIPTS = {
  essex: {
    me: 'U', foe: 'V', ally: 'b',
    // Wiltshire's gathering points on its side of the border (turn 12), one per army, in d.
    gather: [[100.6, 152.2], [100.9, 153.6], [100.6, 155.0], [102.0, 153.6]],
    // Surrey's posts just inside its northern border, facing Essex; its armies start the demo there.
    posts: [[86.4, 161.8], [87.6, 162.3], [88.7, 162.8], [89.8, 163.3]],
    // Where Wiltshire falls back once driven out: around its castle, on the far side from Essex.
    fallback: [[107.6, 151.6], [108.4, 153.4], [107.6, 155.2], [109.6, 153.4]],
    quiet: 17,        // d around the scene in which the other realms hold still (no random step into the story)
    centre: [95, 156],
    rescueAfter: 6,   // turns of "block" after which Surrey comes anyway, so the demo never gets stuck
  },
};

const has = (name) => !!SCRIPTS[name];
const shown = (d) => d.levy || d.flag || d.owner;   // the engine's shown(): the colour an army fights for
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = (d) => [d.x / D, d.y / D];
const castleOf = (state, k) => { const c = (state.structures || []).find((s) => s.owner === k && (s.kind === 'castle' || s.kind === 'capital')); return c ? [c.x / D, c.y / D] : null; };
const live = (state, k) => state.discs.filter((d) => d.owner === k);
const move = (d, p) => ({ op: 'move', army: d.name, x: +p[0].toFixed(2), y: +p[1].toFixed(2) });

function unrle(a, n) { const o = new Int8Array(n); let p = 0; for (let i = 0; i < a.length; i += 2) { o.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return o; }
function landGrid(state, BW) { const GW = BW * 8; return { GW, cells: unrle(state.land, GW * GW) }; }
const cellAt = (g, p) => g.cells[Math.floor(p[1] * 8) * g.GW + Math.floor(p[0] * 8)];

/** The script's starting state, set when the demo is loaded: Surrey's armies stand on their posts, nothing flies a banner there. */
function init(name, state) {
  const S = SCRIPTS[name];
  live(state, S.ally).sort((a, b) => a.id - b.id).forEach((d, i) => {
    const p = S.posts[i % S.posts.length]; d.x = p[0] * D; d.y = p[1] * D; d.goto = null; d.flag = null; d.flagOrder = null;
  });
  state.script = { name, run: Math.random().toString(36).slice(2, 10), phase: 'march', since: state.turnNo || 0, t: 0, cast: { me: S.me, foe: S.foe, ally: S.ally } };
  return state;
}

/** The scripted realms' orders for the turn about to be resolved (by seat). */
function orders(state) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return {};
  const out = { [S.foe]: [], [S.ally]: [] }, foes = live(state, S.foe), allies = live(state, S.ally);
  const home = castleOf(state, S.me), allyHome = castleOf(state, S.ally);
  const order = (list) => list.slice().sort((a, b) => a.id - b.id);
  switch (sc.phase) {
    case 'march':                                                  // Wiltshire gathers; Surrey raises Essex's banner (it stands still this turn)
      order(foes).forEach((d, i) => out[S.foe].push(move(d, S.gather[i % S.gather.length])));
      allies.forEach((d) => { if (d.flag !== S.me) out[S.ally].push({ op: 'flag', army: d.name, color: S.me }); });
      break;
    case 'block':                                                  // Wiltshire marches on Essex's castle; Surrey keeps to its own side
      foes.forEach((d) => out[S.foe].push(move(d, home)));
      order(allies).forEach((d, i) => { const p = S.posts[i % S.posts.length]; if (dist(at(d), p) > 0.3) out[S.ally].push(move(d, p)); });
      break;
    case 'rescue': {                                               // Wiltshire keeps pressing; Surrey marches on Wiltshire's armies
      foes.forEach((d) => out[S.foe].push(move(d, home)));
      if (foes.length) {
        const c = foes.reduce((s, d) => [s[0] + d.x / D / foes.length, s[1] + d.y / D / foes.length], [0, 0]);
        allies.forEach((d) => out[S.ally].push(move(d, c)));
      }
      break;
    }
    case 'retreat':                                                // Wiltshire withdraws around its castle; Surrey goes home
      order(foes).forEach((d, i) => out[S.foe].push(move(d, S.fallback[i % S.fallback.length])));
      if (allyHome) allies.forEach((d) => out[S.ally].push(move(d, allyHome)));
      break;
    default: break;                                                // claim, done: their marches carry on, nothing new
  }
  return out;
}

/** Armies of other realms that may take a random step: not the script's realms, not near the scene. */
function quietArmy(state, d) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return false;
  return d.owner === S.foe || d.owner === S.ally || d.owner === S.me || dist(at(d), S.centre) < S.quiet;
}

/** Groups of touching armies at the end of a turn (as the engine forms them), with the count of each colour in each group. */
function groups(state) {
  const ds = state.discs, n = ds.length, parent = ds.map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(ds[i].x - ds[j].x, ds[i].y - ds[j].y) < D + 1.5) parent[find(j)] = find(i);
  const tally = {}, owners = {};
  ds.forEach((d, i) => { const r = find(i), c = shown(d); (tally[r] = tally[r] || {})[c] = (tally[r][c] || 0) + 1; (owners[r] = owners[r] || new Set()).add(d.owner); });
  return { ds, find, tally, owners };
}
/** Every army of `foe` is held: it touches a group where the colour `me` has at least as many armies (they cannot push through). */
function held(state, me, foe) {
  const { ds, find, tally } = groups(state);
  const foes = ds.map((d, i) => [d, i]).filter(([d]) => d.owner === foe);
  return foes.length > 0 && foes.every(([d, i]) => { const t = tally[find(i)]; return (t[me] || 0) > 0 && (t[me] || 0) >= (t[shown(d)] || 0); });
}
/** An army of `ally` is in the same fight as an army of `foe`. */
function engaged(state, ally, foe) {
  const { ds, find, owners } = groups(state);
  return ds.some((d, i) => d.owner === foe && owners[find(i)].has(ally));
}
/** The army stands on its own realm's land, at least r d from any land of `me` (pushed well back over the border). */
function homeFrom(g, d, own, me, r) {
  const p = at(d); if (cellAt(g, p) !== own) return false;
  for (let k = 0; k < 24; k++) for (const q of [r / 2, r]) if (cellAt(g, [p[0] + q * Math.cos(k * Math.PI / 12), p[1] + q * Math.sin(k * Math.PI / 12)]) === me) return false;
  return true;
}

/**
 * After a turn is resolved: the script's next phase. `before` = the state when the turn began, `after` = the new state,
 * `start` = the demo's starting file (to see which land was Wiltshire's), keys = realm letters in order, BW = board width in d.
 */
function advance(before, after, start, keys, BW) {
  const sc = Object.assign({}, before.script), S = SCRIPTS[sc.name]; if (!S) return sc;
  const next = (phase) => { sc.phase = phase; sc.since = after.turnNo; sc.t = 0; };
  sc.t = (sc.t || 0) + 1;
  const foes = live(after, S.foe), fi = keys.indexOf(S.foe) + 1, mi = keys.indexOf(S.me) + 1;
  switch (sc.phase) {
    case 'march': next('block'); break;
    case 'block': if (held(after, S.me, S.foe) || sc.t >= S.rescueAfter) { if (!held(after, S.me, S.foe)) sc.forced = true; next('rescue'); } break;
    case 'rescue': {                                               // Surrey must have joined the fight, and Wiltshire be pushed 1 d into its own land
      if (!sc.engaged && engaged(after, S.ally, S.foe)) sc.engaged = true;
      const g = landGrid(after, BW);
      if (!foes.length || (sc.engaged && foes.every((d) => homeFrom(g, d, fi, mi, 1)))) { delete sc.engaged; next('retreat'); }
      break;
    }
    case 'retreat': next('claim'); break;
    case 'claim': {                                                // done once Essex holds at least half a square d of what was Wiltshire's
      const g0 = landGrid(start, BW), g1 = landGrid(after, BW); let n = 0;
      for (let c = 0; c < g1.cells.length; c++) if (g1.cells[c] === mi && g0.cells[c] === fi && ++n >= 32) break;
      if (n >= 32) next('done');
      break;
    }
    default: break;
  }
  return sc;
}

module.exports = { SCRIPTS, has, init, orders, quietArmy, advance, held, engaged };
