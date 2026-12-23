// Computer players of a free-play game (no script, no guide): the realms around the guest play with simple intents.
//   defend — armies march on a foreign army that stands on their land or close to their castle (two on one when they can: that pushes it)
//   contest — a claim on their land (under way, or ordered this turn: claim orders are shown to all) is met by one army, if one can reach it this turn
//   post   — while intruders are on their land, the armies at home do not wander: enough of them close on the claim (even over two turns) or stand
//            between the intruders and the castle; too few, and they stay together in front of the castle
//   claim  — an army standing on ground that is not its realm's, with no enemy near, claims it
//   rival  — one neighbour of the guest at a time marches on the guest's land; another takes its place every twelve turns
//            (but claims his ground only when he attacked it or broke a pact first: lib/chronicle.js)
//   raid   — about half the other realms send armies over a neighbour's border, and change target every few turns
//   gather — the others keep their armies spread around their castle
// The other neighbours (not Sussex, which a model plays) each get a battlefield style from the seed, a different one each (hidden, readable in how armies move):
//   turtle      — armies stay around the castle, never raid, never march on the guest
//   raider      — all but one army hit a neighbour's ground near the castle (as above)
//   stack       — the armies gather in one force and march together on one realm's ground, leaving the castle empty; one army claims at a time
//   opportunist — stays home until a neighbour (the guest too) has less than half its armies near its own castle, then sends all but one at its ground
//   aid    — armies lent to a sworn ally (lib/alliances.js) raise his banner, then take their orders here as if they were his
// Everybody around the guest starts with four armies, like the guest (NEIGHBOUR_ARMIES can set another number).
// Only realms near the guest think; the rest of the world takes small random steps (cheaper, and their claims would slow every turn).
// The choices depend on the game's seed and the turn, so two private games drift apart as soon as their players do.
'use strict';

const alliances = require('./alliances');

const D = 34;                 // engine pixels per d
const REACH = 45;             // d from the guest's castle: realms inside it play with intent
const GUARD = 4.5;            // d from a castle: a foreign army this close is a threat (armies on the realm's own land are ignored)
const CALL = 8;               // d from that army: only a realm's armies this close answer it
const MARCH = 3;               // d: what an army can be counted on to march in a turn
const NEIGHBOUR = 24;         // d between castles: a neighbour of the guest
const TOUCH = 0.9;            // d between two armies marching to lock one another
const STYLES = ['turtle', 'raider', 'stack', 'opportunist'];
const NEIGHBOUR_ARMIES = +process.env.NEIGHBOUR_ARMIES || 4;   // each neighbour of the guest starts a free-play game with at most this many armies

function unrle(a, n) { const o = new Int8Array(n); let p = 0; for (let i = 0; i < a.length; i += 2) { o.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return o; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const at = (d) => [d.x / D, d.y / D];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const move = (d, p) => ({ op: 'move', army: d.name, x: +p[0].toFixed(2), y: +p[1].toFixed(2) });

/** The guest's neighbours (castles within NEIGHBOUR of the guest's, at most four, nearest first): `all` of them, and `near`, those that
 *  play by these rules (not the planned or `reserved` realms: lib/ai.js, the one a model plays). Each of `near` gets a battlefield style
 *  from the seed, a different one each; `rival` is the one that presses the guest this turn (never a turtle). */
function choose(state, { humans, seed, plans = {}, reserved = [] }) {
  const castles = {};
  for (const s of state.structures) if ((s.kind === 'castle' || s.kind === 'capital') && !castles[s.owner]) castles[s.owner] = at(s);
  const home = castles[humans[0]] || at(state.discs.find((d) => humans.includes(d.owner)) || state.discs[0]);
  const all = Object.keys(castles).sort().filter((k) => !humans.includes(k) && dist(castles[k], home) < NEIGHBOUR)
    .sort((a, b) => dist(castles[a], home) - dist(castles[b], home)).slice(0, 4);
  const near = all.filter((k) => !plans[k] && !reserved.includes(k)), order = STYLES.slice().sort((a, b) => hash(seed + a) - hash(seed + b)), styles = {};
  near.forEach((k, i) => { styles[k] = order[i % order.length]; });
  const movers = near.filter((k) => styles[k] !== 'turtle');
  return { all, near, styles, rival: movers.length ? movers[(hash(seed) + Math.floor(state.turnNo / 12)) % movers.length] : null };
}

/** Orders by seat for every realm but `humans`, for the turn about to be resolved. keys = realm letters in order, BW = board width in d.
 *  ordered = claims the guest has ordered this turn: [{ army: name, target: realm index }].
 *  sworn = { realm: its sworn ally }, aid = { realm: { for, n } }: n of its armies serve that ally (lib/alliances.js).
 *  minds = what a lord's memory allows (lib/chronicle.js): { [realm]: { wronged: he may claim the guest's ground, wary: the guest attacks him now } }.
 *  plans = what a realm has decided for itself (lib/ai.js): { [realm]: { stance: 'attack' | 'hold', target, friends } }. */
function orders(state, { humans, keys, BW, seed, plans = {}, reserved = [], held = new Set(), minds = {}, ordered = [], sworn = {}, aid = {}, random = Math.random }) {
  const sel = choose(state, { humans, seed, plans, reserved });
  const GW = BW * 8, land = unrle(state.land, GW * GW), out = {};
  const ownerAt = (p) => { const x = Math.floor(p[0] * 8), y = Math.floor(p[1] * 8); return x < 0 || y < 0 || x >= GW || y >= GW ? -1 : land[y * GW + x]; };
  const castles = {};
  for (const s of state.structures) if ((s.kind === 'castle' || s.kind === 'capital') && !castles[s.owner]) castles[s.owner] = at(s);
  const home = castles[humans[0]] || at(state.discs.find((d) => humans.includes(d.owner)) || state.discs[0]);
  const claiming = new Set((state.claims || []).map((c) => c.armyId));
  const byRealm = {}, side = (f) => f.flag || f.owner;                // side: whom an army fights for, its banner
  for (const d of state.discs) if (!humans.includes(d.owner) && !held.has(d.name)) (byRealm[d.owner] = byRealm[d.owner] || []).push(d);
  const ownerOf = new Map(state.discs.map((d) => [d.name, d.owner]));
  const give = (realm, o) => { const k = ownerOf.get(o.army) || realm; (out[k] = out[k] || []).push(o); };       // a lent army's orders are given by its own lord
  for (const k of Object.keys(sworn)) {                               // rescuers: the banner first (they stand still that turn), then they serve the ally they help
    const f = sworn[k], n = (aid[k] && aid[k].n) || 0, own = byRealm[k]; if (!f || !own) continue;
    const to = castles[f] || home, flying = own.filter((d) => d.flag === f), serve = flying.slice(0, n);
    for (const d of flying.slice(n)) give(k, { op: 'flag', army: d.name, color: null });
    const fresh = own.filter((d) => !d.flag && !d.levy && !claiming.has(d.id)).sort((a, b) => dist(at(a), to) - dist(at(b), to)).slice(0, n - serve.length);
    for (const d of fresh) { const out1 = alliances.stepOut(at(d), castles[k], to); give(k, out1 ? move(d, out1) : { op: 'flag', army: d.name, color: f }); }
    byRealm[k] = own.filter((d) => !flying.includes(d) && !fresh.includes(d));
    if (serve.length) byRealm[f] = (byRealm[f] || []).concat(serve);
  }
  const wander = (realm, d, around, r0, r1) => { const a = random() * 6.283, r = r0 + random() * (r1 - r0); give(realm, move(d, [around[0] + Math.cos(a) * r, around[1] + Math.sin(a) * r])); };

  // the guest's rival: one of the neighbours, for twelve turns
  const mine = keys.indexOf(humans[0]) + 1;
  const { rival, styles } = sel;
  /** A realm's ground (by index) nearest to a point, a little way in toward its middle (or null if it holds none near). */
  const groundOf = (idx, middle, from) => {
    let best = null, bd = 30 * 30;
    for (let y = Math.max(0, Math.floor((middle[1] - 20) * 8)); y < Math.min(GW, (middle[1] + 20) * 8); y += 2)
      for (let x = Math.max(0, Math.floor((middle[0] - 20) * 8)); x < Math.min(GW, (middle[0] + 20) * 8); x += 2) {
        if (land[y * GW + x] !== idx) continue;
        const d2 = (x / 8 - from[0]) ** 2 + (y / 8 - from[1]) ** 2; if (d2 < bd) { bd = d2; best = [x / 8, y / 8]; }
      }
    if (!best) return null;
    const v = [middle[0] - best[0], middle[1] - best[1]], L = Math.hypot(v[0], v[1]) || 1;
    return [best[0] + v[0] / L * 1.8, best[1] + v[1] / L * 1.8];
  };

  for (const realm of Object.keys(byRealm).sort()) {
    const armies = byRealm[realm].filter((d) => !claiming.has(d.id)), castle = castles[realm] || (armies[0] && at(armies[0]));
    if (!castle) continue;
    if (dist(castle, home) > REACH) { for (const d of armies) if (random() < 0.75) wander(realm, d, at(d), 0.8, 2.5); continue; }
    const me = keys.indexOf(realm) + 1;
    const plan = plans[realm], ally = sworn[realm], friends = ((plan && plan.friends) || []).concat(ally ? [ally] : []), spared = friends.map((k) => keys.indexOf(k) + 1);
    const mind = minds[realm] || {}, taker = !!mind.wronged && !friends.includes(humans[0]);           // may claim the guest's ground: only when the guest attacked him or broke a pact first
    // a friend's army is no threat, unless it is claiming this realm's land or its lord is attacking (a pact must not blind a lord)
    const hostile = (f) => (humans.includes(side(f)) && mind.wary) || (state.claims || []).some((c) => c.armyId === f.id && c.targetIdx === me);
    const foreign = state.discs.filter((f) => f.owner !== realm && (hostile(f) || (f.flag !== realm && !friends.includes(side(f)))));
    const free = new Set(armies), style = styles[realm] || null;

    // stack: one force, gathered, then marched on one realm's ground; no defence, one claimer at a time
    if (style === 'stack' && !plan) {
      if (byRealm[realm].some((d) => claiming.has(d.id)) || !armies.length) continue;
      const c = [armies.reduce((t, d) => t + d.x / D, 0) / armies.length, armies.reduce((t, d) => t + d.y / D, 0) / armies.length];
      const byWall = (p) => Object.keys(castles).some((k) => k !== realm && dist(castles[k], p) < 3.2);   // a claim circle may not touch another castle
      const lone = armies.find((d) => { const g = ownerAt(at(d)); return g >= 0 && g !== me && (g !== mine || taker) && !byWall(at(d)) && !foreign.some((f) => dist(at(f), at(d)) < 1.5); });
      if (lone) { give(realm, { op: 'claim', army: lone.name }); continue; }
      if (Math.max(...armies.map((d) => dist(at(d), c))) > 2.5) { for (const d of armies) if (dist(at(d), c) > 0.4) give(realm, move(d, c)); continue; }
      const victims = Object.keys(castles).filter((k) => k !== realm && dist(castles[k], castle) < 30).sort();
      const v = realm === rival ? humans[0] : victims.length ? victims[hash(seed + realm + Math.floor(state.turnNo / 10)) % victims.length] : null;
      let goal = v && groundOf(keys.indexOf(v) + 1, castles[v], c);
      for (const k of Object.keys(castles)) if (goal && k !== realm && dist(castles[k], goal) < 3.6) {      // stop short of a castle: no claim can be made beside it
        const w = [goal[0] - castles[k][0], goal[1] - castles[k][1]], L = Math.hypot(w[0], w[1]) || 1;
        goal = [castles[k][0] + w[0] / L * 3.7, castles[k][1] + w[1] / L * 3.7];
      }
      if (goal) armies.forEach((d, i) => give(realm, move(d, [goal[0] + (i % 2) * 0.6, goal[1] + Math.floor(i / 2) * 0.6])));
      continue;
    }

    // defend: the nearest threat first, two armies on each
    const threats = foreign.filter((f) => dist(at(f), castle) < GUARD).sort((a, b) => dist(at(a), castle) - dist(at(b), castle));
    for (const f of threats) {
      const p = at(f), near = [...free].filter((d) => dist(at(d), p) < CALL).sort((a, b) => dist(at(a), p) - dist(at(b), p)).slice(0, 2);
      near.forEach((d, i) => {
        free.delete(d);
        const v = [p[0] - d.x / D, p[1] - d.y / D], L = Math.hypot(v[0], v[1]) || 1, side = i ? 0.35 : -0.35;
        if (L > TOUCH) give(realm, move(d, [p[0] - v[1] / L * side, p[1] + v[0] / L * side]));   // close enough already: hold, so as to keep the lock
      });
    }

    // contest: contact breaks a claim. One army on each, the nearest, and only if it arrives this turn: claims far from his armies go unopposed
    for (const f of state.discs) {
      if (f.owner === realm || !((state.claims || []).some((c) => c.armyId === f.id && c.targetIdx === me) || ordered.some((o) => o.army === f.name && o.target === me))) continue;
      if (threats.includes(f) && [...armies].some((d) => !free.has(d) && dist(at(d), at(f)) < CALL)) continue;      // already answered above
      const p = at(f), near = [...free].filter((x) => dist(at(x), p) <= MARCH + TOUCH).sort((a, b) => dist(at(a), p) - dist(at(b), p)); if (!near.length) continue;
      const force = foreign.filter((x) => dist(at(x), p) < MARCH + 0.5).length; if (near.length * 2 < force) continue;       // every enemy that can join the fight counts: no lone army into a trap
      for (const d of near.slice(0, force > 2 ? 2 : 1)) { free.delete(d); if (dist(at(d), p) > TOUCH) give(realm, move(d, p)); }
    }

    // claim: any army left standing outside its realm, with no enemy near it
    for (const d of [...free]) {
      const g = ownerAt(at(d));
      if (g < 0 || g === me || (g === mine && !taker) || spared.includes(g) || g === keys.indexOf(d.owner) + 1 || foreign.some((f) => dist(at(f), at(d)) < 1.5)) continue;
      free.delete(d); give(realm, { op: 'claim', army: d.name });
    }
    // (a bot claims the guest's ground only when the guest wronged it first: an honest guest keeps what he has won)

    // raid or gather
    const raider = style === 'raider' || (!style && !plan && hash(seed + realm) % 2 === 0);
    const rest = [...free].sort((a, b) => (a.name < b.name ? -1 : 1));
    let target = realm === rival ? groundOf(mine, home, castle) : null;
    if (plan && plan.stance === 'attack' && castles[plan.target] && plan.target !== ally) target = groundOf(keys.indexOf(plan.target) + 1, castles[plan.target], castle);
    if (!target && style === 'opportunist' && !plan && rest.length > 1) {       // the neighbour with the fewest armies left at home
      let best = null, low = 0.5;
      for (const k of Object.keys(castles).sort()) {
        if (k === realm || friends.includes(k) || dist(castles[k], castle) > 24) continue;
        const arm = state.discs.filter((d) => d.owner === k); if (!arm.length) continue;
        const share = arm.filter((d) => dist(at(d), castles[k]) < 9).length / arm.length;
        if (share < low) { low = share; best = k; }
      }
      if (best) target = groundOf(keys.indexOf(best) + 1, castles[best], castle);
    }
    if (!target && raider && rest.length > 1) {
      // points of foreign ground around the castle: the target is one of the nearest, the same one for six turns
      const found = [];
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * 6.283;
        for (let r = 4; r <= 18; r += 1) {
          const p = [castle[0] + Math.cos(a) * r, castle[1] + Math.sin(a) * r], g = ownerAt(p);
          if (g < 0) break;                                       // the sea
          if (g !== me) { found.push({ r, p: [p[0] + Math.cos(a) * 1.5, p[1] + Math.sin(a) * 1.5] }); break; }
        }
      }
      found.sort((a, b) => a.r - b.r);
      if (found.length) target = found[hash(seed + realm + Math.floor(state.turnNo / 6)) % Math.min(5, found.length)].p;
    }
    // post: who is on this realm's ground unasked, and what the armies left at home do about it
    const guests = state.discs.filter((f) => f.owner !== realm && f.flag !== realm && ownerAt(at(f)) === me && dist(at(f), castle) < 16
      && (hostile(f) || !friends.includes(side(f)) || (mind.watch && humans.includes(f.owner)))).sort((a, b) => dist(at(a), castle) - dist(at(b), castle));
    const homers = target ? rest.slice(-1) : rest, posts = new Map();
    if (guests.length && homers.length) {
      const taken = guests.find((f) => (state.claims || []).some((c) => c.armyId === f.id && c.targetIdx === me) || ordered.some((o) => o.army === f.name && o.target === me));
      const goal = taken || guests[0], g = at(goal), force = foreign.filter((f) => dist(at(f), g) < MARCH + 0.5).length;
      const v = [g[0] - castle[0], g[1] - castle[1]], L = Math.hypot(v[0], v[1]) || 1, u = [v[0] / L, v[1] / L], enough = homers.filter((d) => dist(at(d), g) < 13).length >= Math.max(1, force);
      const out = enough && taken ? L : Math.min(L, enough ? Math.min(4, L / 2) : 1.6);       // how far from the castle, on the line to the intruders
      homers.forEach((d, i) => { const side = (i - (homers.length - 1) / 2) * (enough && taken ? 0.35 : 1.05); posts.set(d, [castle[0] + u[0] * out - u[1] * side, castle[1] + u[1] * out + u[0] * side]); });
    }
    rest.forEach((d, i) => {
      if (posts.has(d)) { if (dist(at(d), posts.get(d)) > 0.4) give(realm, move(d, posts.get(d))); return; }
      if (target && i < rest.length - 1) {                        // one army always stays at home
        const p = [target[0], target[1] + (i - (rest.length - 2) / 2) * 1.3];
        if (dist(at(d), p) > 0.4) give(realm, move(d, p));
      } else if (dist(at(d), castle) > 7) give(realm, move(d, [(d.x / D + castle[0]) / 2, (d.y / D + castle[1]) / 2]));
      else if (random() < 0.5) wander(realm, d, castle, 2, 5);
    });
  }
  return out;
}

/** Claims on the guest's ground that a lord no longer has the right or the wish to hold (forgiven, or friends again): ids of the claims to drop. */
function staleClaims(state, { humans, keys, plans = {}, minds = {} }) {
  const mine = keys.indexOf(humans[0]) + 1;
  return (state.claims || []).filter((c) => {
    if (c.targetIdx !== mine) return false;
    const d = state.discs.find((x) => x.id === c.armyId); if (!d || humans.includes(d.owner) || humans.includes(d.flag)) return false;
    const k = d.flag || d.owner;
    return !(minds[k] && minds[k].wronged) || ((plans[k] && plans[k].friends) || []).includes(humans[0]);
  }).map((c) => c.id);
}

/** A new game: every neighbour of the guest starts with at most NEIGHBOUR_ARMIES armies, the ones the model plays included. Edits `state` in place. */
function thin(state, { humans, seed }) {
  const { all } = choose(state, { humans, seed });
  for (const k of all) {
    const keep = state.discs.filter((d) => d.owner === k).sort((a, b) => (a.name < b.name ? -1 : 1)).slice(0, NEIGHBOUR_ARMIES);
    state.discs = state.discs.filter((d) => d.owner !== k || keep.includes(d));
  }
  return all;
}

module.exports = { unrle, orders, choose, thin, staleClaims, REACH, STYLES };
