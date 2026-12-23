// Who stands with whom around the guest, and the armies that fight under another lord's banner (free-play games). Rules, not the model.
//   sworn allies — the lords go two by two (SWORN), for the whole game; nothing breaks it. The guest is not told (lib/ai.js keeps it out of
//     the letters until it shows on the map). As soon as the guest's armies are on one's land without leave, the other raises his banner on
//     two armies and marches to him; from then on they take orders as the armies of the lord they help
//     (lib/bots.js, `aid`). They go home three quiet turns after the danger.
//   hired lords — an offensive alliance with the guest, signed for at least PRICE écus: two armies, three when he has five, fly the guest's banner for as long as it
//     lasts. If their lord lives close to the enemy (or to the enemy's ally, once he has come to the rescue) they open a second front there
//     and claim ground, which is the guest's since the claim goes to the banner; otherwise they march beside the guest's armies.
//     A lord can be hired against anyone but his sworn ally; the hire ends if the guest attacks that ally (lib/chronicle.js).
'use strict';
const { realmName } = require('./names');
const pacts = require('./pacts');

const D = 34;
const SWORN = [['Hwicce', 'Wiltshire'], ['Sussex', 'Surrey']];
const PRICE = 10;               // écus, in all: what a lord asks to march with the guest
const FRONT = 20;               // d between castles: close enough to open a second front
const QUIET = 3;                // turns after the last danger before the rescuers go home

const at = (d) => [d.x / D, d.y / D];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const castlesOf = (state) => { const c = {}; for (const s of state.structures) if ((s.kind === 'castle' || s.kind === 'capital') && !c[s.owner]) c[s.owner] = at(s); return c; };

/** The sworn ally of a realm, among `realms` (the computer lords of the game), or null. */
function allyOf(state, realm, realms) {
  const name = realmName(state, realm), pair = SWORN.find((p) => p.includes(name)); if (!pair) return null;
  const other = pair[0] === name ? pair[1] : pair[0];
  return realms.find((k) => k !== realm && realmName(state, k) === other) || null;
}
const allies = (state, realms) => { const o = {}; for (const k of realms) o[k] = allyOf(state, k, realms); return o; };

const liveBetween = (agreements, a, b, turn) => (agreements || []).filter((x) => ((x.a === a && x.b === b) || (x.a === b && x.b === a)) && x.broken == null && x.start <= turn && (x.end == null || turn <= x.end));
/** The offensive alliance that hires `realm` to the guest now, or null. */
const hireOf = (agreements, realm, guest, turn) => liveBetween(agreements, realm, guest, turn).find((a) => a.third && pacts.all(a).includes('off')) || null;

/** What a lord does with an offer of offensive alliance: { sign: true } | { sign: false, why } | null (not such an offer). */
function verdict(state, offer, realm, { ally, minds = {} }) {
  if (!pacts.all(offer).includes('off') || !offer.third) return null;
  const danger = (k) => k && minds[k] && (minds[k].wronged || minds[k].alarm);
  if (offer.third === realm) return { sign: false, why: 'he asks you to march against yourself' };
  if (offer.third === ally) return { sign: false, why: 'you will never march on that lord; give no reason beyond that' };
  if (danger(realm)) return { sign: false, why: 'he is attacking you' };
  if (danger(ally)) return { sign: false, why: 'you will not serve him while he attacks the lord you are sworn to; do not name that reason' };
  const g = offer.give || {}, a = offer.ask || {}, paid = (g.ecu || 0) + (g.ept || 0) * (offer.turns == null ? 99 : offer.turns);
  if (a.ecu || a.ept) return { sign: false, why: 'he asks you to pay for fighting his war' };
  if (paid < PRICE) return { sign: false, why: `the price is missing: you ask ${PRICE} écus, once` };
  return { sign: true };
}

/** The armies that fly another lord's banner on the turn about to be resolved.
 *  aid   = { lord: { for, n } }      rescuers for his sworn ally
 *  hired = { lord: { third, n, front } }   hired by the guest; front = the realm he opens a second front against, or null: beside the guest */
function standing(state, { realms, guest, agreements, minds = {} }) {
  const turn = state.turnNo, castles = castlesOf(state), sworn = allies(state, realms), aid = {}, hired = {}, number = (k) => state.discs.filter((d) => d.owner === k).length;
  const danger = (k) => !!(minds[k] && minds[k].alarm);
  for (const k of realms) {
    const h = hireOf(agreements, k, guest, turn);
    if (h && !danger(k)) hired[k] = { third: h.third, n: Math.max(0, Math.min(3, number(k) - 2)), front: null };
  }
  for (const k of realms) {
    const f = sworn[k]; if (!f || hired[k] || danger(k) || !danger(f)) continue;
    aid[k] = { for: f, n: Math.max(0, Math.min(2, number(k) - 2)) };
  }
  for (const k of Object.keys(hired)) {
    const t = hired[k].third, near = (v) => castles[v] && castles[k] && dist(castles[v], castles[k]) <= FRONT, second = sworn[t];
    if (near(t)) hired[k].front = t;
    else if (second && (aid[second] || danger(second)) && near(second) && !liveBetween(agreements, second, guest, turn).some(pacts.isPeace)) hired[k].front = second;   // never against a lord the guest is at peace with
  }
  return { sworn, aid, hired };
}

/** The orders of armies on a second front, all flying the guest's banner: one claims, the others cover it on the enemy's side. */
function frontOrders(state, { realm, victim, guest, keys, BW, armies, land }) {
  const GW = BW * 8, castles = castlesOf(state), V = castles[victim], home = castles[realm], lord = castles[guest], out = []; if (!V || !home || !lord || !armies.length) return out;
  const vi = keys.indexOf(victim) + 1, claiming = new Set((state.claims || []).map((c) => c.armyId));
  const ownerAt = (p) => { const x = Math.floor(p[0] * 8), y = Math.floor(p[1] * 8); return x < 0 || y < 0 || x >= GW || y >= GW ? -1 : land[y * GW + x]; };
  const enemy = (p, r) => state.discs.some((f) => (f.flag || f.owner) !== guest && f.owner !== realm && f.owner !== guest && dist(at(f), p) < r);
  const go = (d, p) => { if (dist(at(d), p) > 0.3) out.push({ op: 'move', army: d.name, x: +p[0].toFixed(2), y: +p[1].toFixed(2) }); };
  let lead = armies.find((d) => claiming.has(d.id));
  if (!lead) lead = armies.find((d) => ownerAt(at(d)) === vi && dist(at(d), V) >= 3.3 && !enemy(at(d), 1.5));
  if (lead && !claiming.has(lead.id)) out.push({ op: 'claim', army: lead.name });
  let goal = lead && at(lead);
  if (!goal) {                                        // the enemy's ground closest to both the guest's land and the hired lord's own
    let bd = Infinity;
    for (let y = Math.max(0, Math.floor((V[1] - 18) * 8)); y < Math.min(GW, (V[1] + 18) * 8); y += 4) for (let x = Math.max(0, Math.floor((V[0] - 18) * 8)); x < Math.min(GW, (V[0] + 18) * 8); x += 4) {
      if (land[y * GW + x] !== vi) continue;
      const p = [x / 8, y / 8]; if (dist(p, V) < 4.5) continue;
      const c = dist(p, home) + dist(p, lord); if (c < bd) { bd = c; goal = p; }
    }
    if (!goal) return out;
    const v = [V[0] - goal[0], V[1] - goal[1]], L = Math.hypot(v[0], v[1]) || 1, step = Math.min(1.5, Math.max(0, L - 4.2)); goal = [goal[0] + v[0] / L * step, goal[1] + v[1] / L * step];
  }
  const u = [V[0] - goal[0], V[1] - goal[1]], L = Math.hypot(u[0], u[1]) || 1; let i = 0;
  for (const d of armies) {
    if (d === lead || claiming.has(d.id)) continue;
    const cover = lead ? 1.05 : 0, side = lead ? (i - (armies.length - 2) / 2) * 1.05 : (i - (armies.length - 1) / 2) * 0.6; i++;
    go(d, [goal[0] + u[0] / L * cover - u[1] / L * side, goal[1] + u[1] / L * cover + u[0] / L * side]);
  }
  return out;
}

/** An army that takes another banner inside its own lord's castle is held by its walls: it walks out first, toward `to`. Returns that point, or null if it is clear of them. */
const WALLS = 1.9;
function stepOut(p, castle, to) {
  if (!castle || dist(p, castle) >= WALLS) return null;
  const v = [to[0] - castle[0], to[1] - castle[1]], L = Math.hypot(v[0], v[1]) || 1; return [castle[0] + v[0] / L * 2.6, castle[1] + v[1] / L * 2.6];
}

module.exports = { stepOut, allies, allyOf, hireOf, verdict, standing, frontOrders, SWORN, PRICE, QUIET };
