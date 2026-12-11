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
//            (two against one: Wiltshire is pushed back).
//   done   — Wiltshire has been pushed back.
'use strict';

const D = 34;   // engine pixels per d

const SCRIPTS = {
  essex: {
    me: 'U', foe: 'V', ally: 'c',
    meArmy: 'U4', foeArmy: 'V4',          // the first pair: the invader at the border and the army that blocks it
    // Where armies stand when the demo starts (d). Essex's castle is at (89.2, 153.4), the border runs near x = 97.
    // One lane per pair, Wiltshire one turn's march (3 d) behind the front; Sussex's four stand on its northern land, a few d from the border.
    at: {
      V4: [97.7, 154.8], V1: [100.7, 152.5], V2: [100.7, 156.6], V3: [100.7, 150.3],
      U4: [94.3, 154.3], U1: [93.2, 152.5], U2: [94.0, 156.6], U3: [93.2, 150.3],
      c1: [93.4, 161.8], c2: [95.6, 162.2], c3: [97.7, 162.4], c4: [99.6, 162.2],
    },
    // Where each Wiltshire army marches: V4 on Essex's castle, the others straight west, so that they keep their lanes.
    aim: { V4: [89.2, 153.4], V1: [89.2, 152.5], V2: [89.2, 156.6], V3: [89.2, 150.3] },
    behind: [-1.0, 0],                    // a Sussex army stands right behind (west of) the Essex army it backs: touching it, not Wiltshire's
    column: 92.3,                         // it gets there along this column west of the line, so that it never marches through the fight
    pushed: 2,                            // d the Wiltshire armies must be driven back for the story to end
    quiet: 17,                            // d around the scene in which the other realms hold still (no random step into the story)
    centre: [95, 155],
  },
};

const has = (name) => !!SCRIPTS[name];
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
  if (sc.phase !== 'done') for (const d of state.discs) if (d.owner === S.foe && S.aim[d.name]) out[S.foe].push(move(d, S.aim[d.name]));   // Wiltshire keeps pressing
  const cs = state.discs.filter((d) => d.owner === S.ally && S.at[d.name]);
  if (sc.phase === 'banner') for (const c of cs) { if (c.flag !== S.me) out[S.ally].push({ op: 'flag', army: c.name, color: S.me }); }
  else if (sc.phase === 'help') for (const { u, c } of lanes(state, S)) {
    const p = [u.x / D + S.behind[0], u.y / D + S.behind[1]], cx = c.x / D, cy = c.y / D;
    if (dist(at(c), p) < 0.15) continue;
    out[S.ally].push(move(c, cx > S.column + 0.6 && cy > 158.5 ? [S.column, 160.2]   // west along the south, under the fight,
      : cy > p[1] + 0.6 ? [S.column, p[1] + 0.3] : p));                          // then north up the column, then east to its lane
  } else if (sc.phase === 'push') for (const { u, c } of lanes(state, S)) {   // each Sussex army marches as the Essex army in front of it does
    const m = marchOf(u, mine); if (m) out[S.ally].push(move(c, [c.x / D + m[0], c.y / D + m[1]]));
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

/** After a turn is resolved: the script's next phase. `before` = the state when the turn began, `after` = the new state. */
function advance(before, after) {
  const sc = Object.assign({}, before.script), S = SCRIPTS[sc.name]; if (!S) return sc;
  const to = (phase) => { sc.phase = phase; sc.t = 0; };
  sc.t = (sc.t || 0) + 1;
  switch (sc.phase) {
    case 'march': to('muster'); break;
    case 'muster': if (stopped(after, S)) to('held'); break;       // the guest has as many turns as it takes
    case 'banner': if (after.discs.filter((d) => d.owner === S.ally && S.at[d.name]).every((c) => c.flag === S.me)) to('help'); break;
    case 'help': {                                                 // all four stand behind their Essex army (or have had long enough)
      const L = lanes(after, S);
      if (sc.t >= 6 || (L.length && L.every(({ u, c }) => dist(at(c), [u.x / D + S.behind[0], u.y / D + S.behind[1]]) < 0.4))) {
        to('push'); sc.x0 = {}; for (const d of after.discs) if (d.owner === S.foe) sc.x0[d.name] = +(d.x / D).toFixed(2);
      }
      break;
    }
    case 'push': if (after.discs.filter((d) => d.owner === S.foe).every((d) => d.x / D >= (sc.x0[d.name] ?? 0) + S.pushed)) to('done'); break;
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

module.exports = { SCRIPTS, has, init, orders, quietArmy, advance, stopped, onLetter, reply };
