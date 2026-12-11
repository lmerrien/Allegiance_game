// Scripted demo: the computer plays a realm with a set intent, turn after turn, while the guide on the phone tells the story.
// A profile names its script (lib/profiles.js, field `script`). The script lives in the game state as `state.script`
// ({ name, run, phase, cast }) so a reload, or another device, picks the story up where it is.
//
// Script "essex" v2 (11 Dec): the guest is the Baron of Essex (U), Wiltshire (V) attacks, four armies a side.
//   march  — turn 12: the guest learns to order a march and blocks the one Wiltshire army that stands at the border.
//            Wiltshire's three other armies march too: the guest cannot see it until the turn is played.
//   muster — turn 13 on: all of Wiltshire is at the border; the guest orders all of Essex to bar the way, until every invader is stopped.
//   held   — every Wiltshire army is stopped: the script stops here for now (Wiltshire keeps pressing).
'use strict';

const D = 34;   // engine pixels per d

const SCRIPTS = {
  essex: {
    me: 'U', foe: 'V',
    meArmy: 'U4', foeArmy: 'V4',          // the first pair: the invader at the border and the army that blocks it
    // Where armies stand when the demo starts (d). Essex's castle is at (89.2, 153.4), the border runs near x = 97.
    // V4 is just over the border; V1-V3 stand one turn's march (3 d) behind the front, each facing one Essex army.
    at: {
      V4: [97.7, 154.8], V1: [100.7, 152.5], V2: [100.7, 156.6], V3: [100.7, 150.3],
      U4: [94.3, 154.3], U1: [93.2, 152.5], U2: [94.0, 156.6], U3: [93.2, 150.3],
    },
    // Where each Wiltshire army marches: V4 on Essex's castle, the others straight west, so that they keep their lanes.
    aim: { V4: [89.2, 153.4], V1: [89.2, 152.5], V2: [89.2, 156.6], V3: [89.2, 150.3] },
    quiet: 17,                            // d around the scene in which the other realms hold still (no random step into the story)
    centre: [95, 153],
  },
};

const has = (name) => !!SCRIPTS[name];

/** The script's starting state, set when the demo is loaded: both sides' armies on their marks. */
function init(name, state) {
  const S = SCRIPTS[name];
  for (const d of state.discs) {
    const p = (d.owner === S.me || d.owner === S.foe) && S.at[d.name]; if (!p) continue;
    d.x = p[0] * D; d.y = p[1] * D; d.fx = d.x; d.fy = d.y; d.goto = null; d.flag = null; d.flagOrder = null;   // fx, fy: no "last march" trail
  }
  state.script = { name, run: Math.random().toString(36).slice(2, 10), phase: 'march', cast: { me: S.me, foe: S.foe, meArmy: S.meArmy, foeArmy: S.foeArmy } };
  return state;
}

/** The scripted realm's orders for the turn about to be resolved (by seat): every Wiltshire army marches on Essex. */
function orders(state) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return {};
  return { [S.foe]: state.discs.filter((d) => d.owner === S.foe && S.aim[d.name]).map((d) => ({ op: 'move', army: d.name, x: S.aim[d.name][0], y: S.aim[d.name][1] })) };
}

/** Armies of other realms that may take a random step: not the script's realms, not near the scene. */
function quietArmy(state, d) {
  const sc = state.script, S = sc && SCRIPTS[sc.name]; if (!S) return false;
  return d.owner === S.foe || d.owner === S.me || Math.hypot(d.x / D - S.centre[0], d.y / D - S.centre[1]) < S.quiet;
}

/** Every Wiltshire army touches an Essex army: none can push through. */
function stopped(state, S) {
  const mine = state.discs.filter((d) => d.owner === S.me);
  return state.discs.filter((d) => d.owner === S.foe).every((f) => mine.some((u) => Math.hypot(u.x - f.x, u.y - f.y) < D + 1.5));
}

/** After a turn is resolved: the script's next phase. `before` = the state when the turn began, `after` = the new state. */
function advance(before, after) {
  const sc = Object.assign({}, before.script), S = SCRIPTS[sc.name]; if (!S) return sc;
  if (sc.phase === 'march') { sc.phase = 'muster'; sc.t = 0; }
  else if (sc.phase === 'muster') { sc.t += 1; if (stopped(after, S)) sc.phase = 'held'; }   // the guest has as many turns as it takes
  return sc;
}

module.exports = { SCRIPTS, has, init, orders, quietArmy, advance, stopped };
