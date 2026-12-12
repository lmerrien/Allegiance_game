// Scripted demo: the computer plays the other realms with a set intent, turn after turn, while the guide on the phone tells the story.
// A profile names its script (lib/profiles.js, field `script`). The script lives in the game state as `state.script`
// ({ name, run, phase, t, cast }) so a reload, or another device, picks the story up where it is.
//
// Script "essex" v2 (11 Dec): the guest is the Baron of Essex (U), Wiltshire (V) attacks, four armies a side, Sussex (c) is the ally.
//   march  — turn 12: the guest learns to order a march and blocks the one Wiltshire army that stands at the border.
//            Wiltshire's three other armies march too: the guest cannot see it until the turn is played.
//   muster — the guest orders all of Essex to bar the way, until every invader is stopped.
//   held   — four against four, nobody can push. The guide explains and asks the guest to write to Sussex (a letter to Sussex moves the story on).
//   banner — Sussex answers yes (a scripted letter) and its four armies raise Essex's banner (this turn).
//   help   — Sussex's armies march to stand behind Essex's, one each.
//   push   — the guest marches Essex's armies on Wiltshire's; each Sussex army makes the same march as the Essex army in front of it
//            (two against one: Wiltshire is pushed back). Once an Essex army stands on Wiltshire land: retreat.
//   retreat — one turn: Wiltshire's armies fall back from the contact (an enemy touching the claimant would break its claim).
//   claim  — the guest claims Wiltshire ground (2 turns); Wiltshire keeps falling back, Sussex's armies chase it to keep it away from the claim.
//   reciprocate — the claim is complete: Sussex writes (scripted letter) asking for the same; the guest raises Sussex's banner on one army.
//   done   — an Essex army flies Sussex's banner.
'use strict';

const D = 34;   // engine pixels per d

const SCRIPTS = {
  essex: {
    me: 'U', foe: 'V', ally: 'c',
    meArmy: 'U4', foeArmy: 'V4',          // the first pair: the invader at the border and the army that blocks it
    // Where armies stand when the demo starts (d). Essex's castle is at (89.2, 153.4), the border runs near x = 97.
    // One lane per pair, Wiltshire one turn's march (3 d) behind the front; Sussex's four stand on its northern land, a few d from the border.
    at: {
      V4: [97.7, 153.4], V1: [100.7, 151.1], V2: [100.7, 154.9], V3: [100.7, 148.9],
      U4: [94.3, 152.9], U1: [93.2, 151.1], U2: [94.0, 154.9], U3: [93.2, 148.9],
      c1: [96.2, 159.6], c2: [97.6, 159.6], c3: [99.0, 159.6], c4: [100.4, 159.6],
    },
    // Where each Wiltshire army marches: V4 on Essex's castle, the others straight west, so that they keep their lanes.
    aim: { V4: [89.2, 153.4], V1: [89.2, 151.1], V2: [89.2, 154.9], V3: [90.0, 148.9] },
    behind: [-1.0, 0],                    // a Sussex army stands right behind (west of) the Essex army it backs: touching it, not Wiltshire's
    column: 92.3,                         // it gets there along this column west of the line, so that it never marches through the fight
    fallback: 106.5,                      // x (d) to which the Wiltshire armies fall back, each along its own lane
    chase: 1.8, chaseMax: 103.0,          // Sussex follows Wiltshire at this distance (d), but not beyond this x
    quiet: 17,                            // d around the scene in which the other realms hold still (no random step into the story)
    centre: [95, 153.5],
  },
};

const has = (name) => !!SCRIPTS[name];
function unrle(a, n) { const o = new Int8Array(n); let p = 0; for (let i = 0; i < a.length; i += 2) { o.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return o; }
const landGrid = (state, BW) => { const GW = BW * 8; return { GW, cells: unrle(state.land, GW * GW) }; };
const cellAt = (g, p) => g.cells[Math.floor(p[1] * 8) * g.GW + Math.floor(p[0] * 8)];
const army = (state, owner, name) => state.discs.find((d) => d.owner === owner && d.name === name);
const at = (d) => [d.x / D, d.y / D];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const move = (d, p) => ({ op: 'move', army: d.name, x: +p[0].toFixed(2), y: +p[1].toFixed(2) });

/** The script's starting state, set when the demo is loaded: every army of the scene on its mark. */
function init(name, state) {
  const S = SCRIPTS[name];
  for (const d of state.discs) {
    const p = [S.me, S.foe, S.ally].includes(d.owner) && S.at[d.name]; if (!p) continue;
    d.x = p[0] * D; d.y = p[1] * D; d.fx = d.x; d.fy = d.y; d.goto = null; d.flag = null; d.flagOrder = null;   // fx, fy: no "last march" trail
  }
  state.script = { name, run: Math.random().toString(36).slice(2, 10), phase: 'march', t: 0, cast: { me: S.me, foe: S.foe, ally: S.ally, meArmy: S.meArmy, foeArmy: S.foeArmy } };
  return state;
}

/** Essex's armies in lane order, north to south, each with the Sussex army that backs it. */
function lanes(state, S) {
  const us = state.discs.filter((d) => d.owner === S.me).sort((a, b) => a.y - b.y);   // north first: the westmost Sussex army has the longest way
  const cs = state.discs.filter((d) => d.owner === S.ally).sort((a, b) => a.name < b.name ? -1 : 1);
  return us.map((u, i) => ({ u, c: cs[i] })).filter((l) => l.c);
}

/** The march a stored order gives an army this turn (d), or null. */
function marchOf(d, mine) {
  const o = (mine || []).filter((x) => x.op === 'move' && x.army === d.name).pop();
  const to = o ? [+o.x, +o.y] : d.goto ? [d.goto.x / D, d.goto.y / D] : null; if (!to) return null;
  const v = [to[0] - d.x / D, to[1] - d.y / D], L = Math.hypot(v[0], v[1]); if (L < 0.05) return null;
  const k = Math.min(1, 3 / L);                                     // an army covers 3 d a turn
  return [v[0] * k, v[1] * k];
}

/** The scripted realms' orders for the turn about to be resolved (by seat). `mine` = the guest's stored orders for this turn. */
function orders(state, mine) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return {};
  const out = { [S.foe]: [], [S.ally]: [] };
  const pressing = ['march', 'muster', 'held', 'banner', 'help', 'push'].includes(sc.phase);
  for (const d of state.discs) if (d.owner === S.foe && S.aim[d.name]) {                 // Wiltshire presses on, then falls back along its lane
    const p = pressing ? S.aim[d.name] : [S.fallback, d.y / D]; if (dist(at(d), p) > 0.3) out[S.foe].push(move(d, p));
  }
  const cs = state.discs.filter((d) => d.owner === S.ally && S.at[d.name]);
  if (sc.phase === 'banner') for (const c of cs) { if (c.flag !== S.me) out[S.ally].push({ op: 'flag', army: c.name, color: S.me }); }
  else if (sc.phase === 'help') for (const { u, c } of lanes(state, S)) {
    const p = [u.x / D + S.behind[0], u.y / D + S.behind[1]], cx = c.x / D, cy = c.y / D;
    if (dist(at(c), p) < 0.15) continue;
    out[S.ally].push(move(c, cx > S.column + 0.6 && cy > 157.4 ? [S.column, 156.8]   // west along the south, under the fight,
      : cy > p[1] + 0.6 ? [S.column, p[1] + 0.3] : p));                          // then north up the column, then east to its lane
  } else if (sc.phase === 'push') for (const { u, c } of lanes(state, S)) {   // each Sussex army marches as the Essex army in front of it does
    const m = marchOf(u, mine); if (m) out[S.ally].push(move(c, [c.x / D + m[0], c.y / D + m[1]]));
  } else if (['retreat', 'claim', 'reciprocate'].includes(sc.phase)) for (const { u, c } of lanes(state, S)) {   // Sussex chases the Wiltshire army of its lane, a little behind it
    const f = state.discs.filter((d) => d.owner === S.foe).sort((a, b) => Math.abs(a.y - u.y) - Math.abs(b.y - u.y))[0]; if (!f) continue;
    const p = [Math.min(S.chaseMax, f.x / D - S.chase), u.y / D + 1.0]; if (p[0] > c.x / D + 0.3) out[S.ally].push(move(c, p));
  }
  return out;
}

/** Armies of other realms that may take a random step: not the script's realms, not near the scene. */
function quietArmy(state, d) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return false;
  return [S.foe, S.me, S.ally].includes(d.owner) || dist(at(d), S.centre) < S.quiet;
}

/** Every Wiltshire army touches an Essex army: none can push through. */
function stopped(state, S) {
  const mine = state.discs.filter((d) => d.owner === S.me);
  return state.discs.filter((d) => d.owner === S.foe).every((f) => mine.some((u) => Math.hypot(u.x - f.x, u.y - f.y) < D + 1.5));
}

/** After a turn is resolved: the script's next phase. `before` = the state when the turn began, `after` = the new state,
 *  `start` = the demo's starting file (to see which land was Wiltshire's), keys = realm letters in order, BW = board width in d. */
function advance(before, after, start, keys, BW) {
  const sc = Object.assign({}, before.script), S = SCRIPTS[sc.name]; if (!S) return sc;
  const to = (phase) => { sc.phase = phase; sc.t = 0; };
  sc.t = (sc.t || 0) + 1;
  const fi = keys.indexOf(S.foe) + 1, mi = keys.indexOf(S.me) + 1;
  switch (sc.phase) {
    case 'march': to('muster'); break;
    case 'muster': if (stopped(after, S)) to('held'); break;       // the guest has as many turns as it takes
    case 'banner': if (after.discs.filter((d) => d.owner === S.ally && S.at[d.name]).every((c) => c.flag === S.me)) to('help'); break;
    case 'help': {                                                 // all four stand behind their Essex army (or have had long enough)
      const L = lanes(after, S);
      if (sc.t >= 6 || (L.length && L.every(({ u, c }) => dist(at(c), [u.x / D + S.behind[0], u.y / D + S.behind[1]]) < 0.4))) to('push');
      break;
    }
    case 'push': {                                                 // an Essex army stands on Wiltshire land
      const g = landGrid(after, BW);
      if (after.discs.some((d) => d.owner === S.me && cellAt(g, at(d)) === fi)) to('retreat');
      break;
    }
    case 'retreat': to('claim'); break;                            // one turn: Wiltshire's armies pull away
    case 'claim': {                                                // done once Essex holds at least half a square d of what was Wiltshire's
      const g0 = landGrid(start, BW), g1 = landGrid(after, BW); let n = 0;
      for (let c = 0; c < g1.cells.length; c++) if (g1.cells[c] === mi && g0.cells[c] === fi && ++n >= 32) break;
      if (n >= 32) to('reciprocate');
      break;
    }
    case 'reciprocate':                                           // Sussex's banner is up on an Essex army: Sussex takes Essex's banners down again
      if (after.discs.some((d) => d.owner === S.me && d.flag === S.ally)) {
        for (const d of after.discs) if (d.owner === S.ally && d.flag === S.me) { d.flag = null; d.flagOrder = null; }
        to('done');
      }
      break;
    default: break;
  }
  return sc;
}

/** A letter has been sent: does it move the story on? Returns the new script, or null. */
function onLetter(state, from, to) {
  const sc = state.script, S = sc && SCRIPTS[sc.name];
  if (!S || sc.phase !== 'held' || from !== S.me || to !== S.ally) return null;
  return Object.assign({}, sc, { phase: 'banner', t: 0 });
}
/** Sussex's answer, a scripted letter. */
const reply = () => ({
  title: 'Re: Help against Wiltshire',
  text: 'Baron of Essex,\n\nWiltshire’s march on you is an insult to us all. You shall have our help. Four of my armies will raise your banner at once, then march to your side. An army that flies your banner fights as yours.\n\nClose the turn, and they will be with you.\n\nThe Lord of Sussex',
});

/** A scripted letter that arrives when the story enters a phase (or null). */
const letterFor = (phase) => phase === 'reciprocate' ? {
  from: 'c', to: 'U', title: 'A favour in return',
  text: 'Baron of Essex,\n\nYou have taken your ground, and my armies kept Wiltshire off it. Now I ask the same of you: let one of your armies fly my banner, so that your friends and mine see that Essex stands with Sussex.\n\nRaise it on an army that stands on your own ground.\n\nThe Lord of Sussex',
} : null;

module.exports = { SCRIPTS, has, init, orders, quietArmy, advance, stopped, onLetter, reply, letterFor };
