// The computer lords' purse: each turn a lord looks at what his realm earns and what it costs to keep, and raises an army at his castle
// when the revenue will carry it. The rules do the sums (the model only plays the letters); a lord's character sets how freely he spends.
// Raising is free, upkeep is what limits it: the n-th army costs n² a turn on top of 16 for the castle, so a realm settles at five or six.
const { realmName } = require('./names');

// reserve = what must be left of the revenue after the new army's upkeep; max = armies held; every = turns between two raises
const POLICY = {
  Wiltshire: { reserve: 0, max: 6, every: 2 },     // the Warlord spends all he earns on soldiers
  Sussex: { reserve: 15, max: 5, every: 3 },
  Surrey: { reserve: 15, max: 5, every: 3 },
  Hwicce: { reserve: 30, max: 4, every: 4 },       // the Merchant keeps a fat purse
};
const WAR = { reserve: -25, max: 6, every: 1 };      // attacked: one army a turn up to six, even if the chest pays for part of it
const FALLBACK = { reserve: 15, max: 5, every: 3 };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** The raise orders of the lords this turn: { realm: [{ op: 'raise', building }] }. `E` = an engine that holds a copy of the game's state. `minds`: `alarm` = the guest is attacking him. */
function orders(E, state, realms, owed = {}, minds = {}) {
  const out = {};
  for (const realm of realms) {
    const pol = minds[realm] && minds[realm].alarm ? WAR : POLICY[realmName(state, realm)] || FALLBACK;
    if ((state.turnNo + hash(realm)) % pol.every) continue;                        // not his turn to recruit
    const t = E.treasury(realm); if (!t) continue;
    const after = t.upkeep + t.nextArmy;
    if (t.armies >= pol.max || t.chest < after + (owed[realm] || 0) || t.income - (owed[realm] || 0) - after < pol.reserve) continue;   // too many, a purse that could not pay, or no surplus
    const site = (state.structures || []).find((b) => b.owner === realm && (b.kind === 'castle' || b.kind === 'capital') && !state.discs.some((d) => d.owner !== realm && d.flag !== realm && Math.hypot(d.x - b.x, d.y - b.y) < 34));
    if (site) out[realm] = [{ op: 'raise', building: site.id }];
  }
  return out;
}

module.exports = { orders, POLICY };
