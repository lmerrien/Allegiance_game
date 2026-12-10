// Scripted demo: the computer plays a few realms with a set intent, turn after turn, while the guide on the phone tells the story.
// A profile names its script (lib/profiles.js, field `script`). The script lives in the game state as `state.script`
// ({ name, run, phase, since, t }) so a reload, or another device, picks the story up where it is.
//
// Script "essex" (10 Dec): the guest is the Baron of Essex (U). A fight of one army against one, then one ally.
//   march   — turn 12: one Wiltshire (V) army stands by the border and marches on Essex's castle; one Essex army stands between
//             them (the guest is told to select it and march it to block). The same turn, a Sussex (c) army at the tip of Sussex's
//             northern border raises Essex's banner.
//   rescue  — turn 2 on, whether or not the invader was stopped (`forced` if not): the Sussex army, under Essex's banner, marches on it; two against one
//             pushes it back (done once it stands on Wiltshire land, 1 d from Essex's).
//   retreat — one turn: the Wiltshire army withdraws behind its castle, Sussex goes home (an enemy touching the claimant at the start of a turn would break its claim).
//   claim   — the guest claims Wiltshire land next to Essex.
//   done    — the claim has taken land: the guided part is over.
'use strict';

const D = 34;   // engine pixels per d

const SCRIPTS = {
  essex: {
    me: 'U', foe: 'V', ally: 'c',
    // The three armies of the scene, by name, and where each stands when the demo starts (d): Wiltshire's just over the border,
    // Essex's between it and the castle (89.2, 153.4), Sussex's at the tip of its land that reaches towards the fight.
    foeArmy: 'V4', meArmy: 'U4', allyArmy: 'c4',
    foeAt: [99.8, 153.5], meAt: [93.4, 153.4], allyAt: [97.3, 156.7],
    flank: [96.6, 154.35],      // where Sussex's army stands at the end of turn 2: beside Essex's army, touching the invader
    fallback: [108.4, 153.4],   // where the Wiltshire army falls back once driven out: behind its castle
    quiet: 17,                  // d around the scene in which the other realms hold still (no random step into the story)
    centre: [95, 156],
  },
};

const has = (name) => !!SCRIPTS[name];
const shown = (d) => d.levy || d.flag || d.owner;   // the engine's shown(): the colour an army fights for
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = (d) => [d.x / D, d.y / D];
const castleOf = (state, k) => { const c = (state.structures || []).find((s) => s.owner === k && (s.kind === 'castle' || s.kind === 'capital')); return c ? [c.x / D, c.y / D] : null; };
const move = (d, p) => ({ op: 'move', army: d.name, x: +p[0].toFixed(2), y: +p[1].toFixed(2) });

function unrle(a, n) { const o = new Int8Array(n); let p = 0; for (let i = 0; i < a.length; i += 2) { o.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return o; }
function landGrid(state, BW) { const GW = BW * 8; return { GW, cells: unrle(state.land, GW * GW) }; }
const cellAt = (g, p) => g.cells[Math.floor(p[1] * 8) * g.GW + Math.floor(p[0] * 8)];

const army = (state, k, name) => state.discs.find((d) => d.owner === k && d.name === name);
const put = (d, p) => { if (d) { d.x = p[0] * D; d.y = p[1] * D; d.goto = null; d.flag = null; d.flagOrder = null; } };

/** The script's starting state, set when the demo is loaded: the three armies of the scene on their marks, nothing flies a banner. */
function init(name, state) {
  const S = SCRIPTS[name];
  put(army(state, S.foe, S.foeArmy), S.foeAt); put(army(state, S.me, S.meArmy), S.meAt); put(army(state, S.ally, S.allyArmy), S.allyAt);
  state.script = { name, run: Math.random().toString(36).slice(2, 10), phase: 'march', since: state.turnNo || 0, t: 0, cast: { me: S.me, foe: S.foe, ally: S.ally, meArmy: S.meArmy, foeArmy: S.foeArmy, allyArmy: S.allyArmy } };
  return state;
}

/** The scripted realms' orders for the turn about to be resolved (by seat). */
function orders(state) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return {};
  const out = { [S.foe]: [], [S.ally]: [] }, f = army(state, S.foe, S.foeArmy), a = army(state, S.ally, S.allyArmy);
  const home = castleOf(state, S.me), allyHome = castleOf(state, S.ally);
  switch (sc.phase) {
    case 'march':                                                  // Wiltshire's army marches on the castle; Sussex's raises Essex's banner (and stands still)
      if (f && home) out[S.foe].push(move(f, home));
      if (a && a.flag !== S.me) out[S.ally].push({ op: 'flag', army: a.name, color: S.me });
      break;
    case 'rescue':                                                 // Wiltshire keeps pressing; Sussex marches on its army
      if (f && home) out[S.foe].push(move(f, home));
      if (f && a) {                                                // Sussex takes its place at Essex's side, touching the invader without overlapping it (an army driven through a loser crushes it);
        const pa = at(a), pf = at(f), u = army(state, S.me, S.meArmy), pu = u && at(u);   // then it marches exactly as Essex's army does, so the invader is pushed, not squeezed
        if (dist(pa, S.flank) > 0.4 && dist(pa, pf) > 1.05) out[S.ally].push(move(a, S.flank));
        else {
          const v = u && u.goto ? [u.goto.x / D - pu[0], u.goto.y / D - pu[1]] : pu ? [pf[0] - pu[0], pf[1] - pu[1]] : [pf[0] - pa[0], pf[1] - pa[1]];
          out[S.ally].push(move(a, [pa[0] + v[0], pa[1] + v[1]]));
        }
      }
      break;
    case 'retreat': case 'claim':                                  // Wiltshire's army withdraws behind its castle; Sussex goes home
      if (f && dist(at(f), S.fallback) > 0.3) out[S.foe].push(move(f, S.fallback));
      if (a && allyHome && dist(at(a), allyHome) > 0.3) out[S.ally].push(move(a, allyHome));
      break;
    default: break;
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
/** The Wiltshire army is held: it touches a group where `me` has at least as many armies (it cannot push through). */
function held(state, S) {
  const { ds, find, tally } = groups(state), i = ds.findIndex((d) => d.owner === S.foe && d.name === S.foeArmy);
  if (i < 0) return false;
  const t = tally[find(i)];
  return (t[S.me] || 0) > 0 && (t[S.me] || 0) >= (t[shown(ds[i])] || 0);
}
/** The Sussex army is in the same fight as the Wiltshire army. */
function engaged(state, S) {
  const { ds, find, owners } = groups(state), i = ds.findIndex((d) => d.owner === S.foe && d.name === S.foeArmy);
  return i >= 0 && owners[find(i)].has(S.ally);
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
  const f = army(after, S.foe, S.foeArmy), fi = keys.indexOf(S.foe) + 1, mi = keys.indexOf(S.me) + 1;
  switch (sc.phase) {
    case 'march': if (!held(after, S)) sc.forced = true; next('rescue'); break;   // Sussex marches on turn 2 whether or not the invader was stopped
    case 'rescue': {                                               // Sussex must have joined the fight, and the Wiltshire army be pushed 1 d into its own land
      if (!sc.engaged && engaged(after, S)) sc.engaged = true;
      if (!f || (sc.engaged && homeFrom(landGrid(after, BW), f, fi, mi, 1))) { delete sc.engaged; next(f ? 'retreat' : 'claim'); }   // an army still touching ours would break a claim: it first withdraws
      break;
    }
    case 'retreat': next('claim'); break;                          // one turn: the invader walks away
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
