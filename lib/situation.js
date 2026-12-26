// How things stand now around a computer lord, in words, read from the board alone (free-play games). Kept apart from his chronicle
// (lib/chronicle.js), which tells what happened before: a lord speaks of armies in the present only from this report.
'use strict';
const { realmName } = require('./names');
const { landIndex, count } = require('./chronicle');

const D = 34, WALLS = 4.5, DAY = 3;                                    // d: close to a castle (as in lib/chronicle.js), a day's march
const armies = (n) => (n === 1 ? 'one army' : count(n) + ' armies');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** `land` = the state's run-length grid, `keys` = the realms in the grid's order, `ally` = his sworn ally or null. Returns lines of text. */
function report(state, { realm, guest, keys, ally = null }) {
  const GW = Math.round(Math.sqrt(state.land.reduce((t, n, i) => (i % 2 ? t + n : t), 0))), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / D;
  const castles = {}; for (const s of state.structures) if ((s.kind === 'castle' || s.kind === 'capital') && !castles[s.owner]) castles[s.owner] = s;
  const home = castles[realm], owners = landIndex(state.land, state.discs.map((d) => Math.floor(d.y / D * 8) * GW + Math.floor(d.x / D * 8)));
  const on = new Map(state.discs.map((d, i) => [d, owners[i] > 0 ? keys[owners[i] - 1] : null])), side = (d) => d.flag || d.owner;
  const who = (k) => (k === guest ? 'the Baron of ' + realmName(state, k) : realmName(state, k)), away = (d) => (home ? dist(d, home) : Infinity);
  const days = (d) => { const n = Math.max(1, Math.ceil(away(d) / DAY)); return n === 1 ? "a day's march" : count(n) + " days' march"; }, nearest = (l) => l.slice().sort((a, b) => away(a) - away(b))[0];
  const claims = (state.claims || []).map((c) => ({ d: state.discs.find((d) => d.id === c.armyId), on: c.targetIdx > 0 ? keys[c.targetIdx - 1] : null })).filter((c) => c.d);
  const lines = [];

  // the Baron: his own armies, and those of other lords that fly his banner
  const his = state.discs.filter((d) => d.owner !== realm && (d.owner === guest || side(d) === guest)), here = his.filter((d) => on.get(d) === realm), close = his.filter((d) => away(d) < WALLS);
  const lent = his.filter((d) => d.owner !== guest).length, by = here.filter((d) => !close.includes(d));
  if (close.length) lines.push(`${cap(who(guest))} has ${armies(close.length)} close to your castle.`);
  if (by.length) lines.push(`He has ${armies(by.length)} ${close.length ? 'elsewhere ' : ''}on your land, the nearest ${days(nearest(by))} from your castle.`);
  if (!close.length && !here.length) {
    const next = nearest(his); lines.push(`No army of ${who(guest)} is on your land or close to your castle${next ? `; the nearest is ${days(next)} away` : ''}.`);
  } else if (!close.length) lines.push('None of his armies is close to your castle.');
  const taking = claims.filter((c) => c.on === realm);
  for (const k of new Set(taking.map((c) => (c.d.owner === guest ? guest : side(c.d))))) lines.push(`${cap(who(k))} is claiming a piece of your land at this moment.`);
  if (!taking.length) lines.push('Nobody is claiming your land.');
  if (castles[guest]) { const g = his.filter((d) => dist(d, castles[guest]) < 6).length; lines.push(`He has ${armies(his.length)} in all${lent ? `, ${count(lent)} of them lent by other lords` : ''}; ${g ? armies(g) + ' near his own castle' : 'none near his own castle'}.`); }

  // the others on his land, then his own men
  const strangers = {}; for (const d of state.discs) { const k = side(d); if (d.owner !== realm && k !== guest && d.owner !== guest && k !== realm && on.get(d) === realm) strangers[k] = (strangers[k] || 0) + 1; }
  for (const k of Object.keys(strangers)) lines.push(`${cap(who(k))} has ${armies(strangers[k])} on your land.`);
  const helpers = ally ? state.discs.filter((d) => d.owner === ally && d.flag === realm).length : 0; if (helpers) lines.push(`${cap(armies(helpers))} of ${realmName(state, ally)} fight${helpers === 1 ? 's' : ''} under your banner.`);
  const own = state.discs.filter((d) => d.owner === realm), mine = own.filter((d) => side(d) === realm), out = (d) => on.get(d) && on.get(d) !== realm, at = mine.filter((d) => !out(d) && away(d) < 6).length, far = mine.filter((d) => !out(d) && away(d) >= 6).length, abroad = {};
  for (const d of mine) if (out(d)) abroad[on.get(d)] = (abroad[on.get(d)] || 0) + 1;
  const parts = [`${at ? armies(at) : 'none'} near your castle`].concat(Object.keys(abroad).map((k) => `${armies(abroad[k])} on the land of ${who(k)}`));
  if (far) parts.splice(1, 0, `${armies(far)} further out on your side of the border`);
  const served = {}; for (const d of own) if (side(d) !== realm) served[side(d)] = (served[side(d)] || 0) + 1;
  for (const k of Object.keys(served)) parts.push(`${armies(served[k])} under the banner of ${who(k)}`);
  lines.push(`You have ${own.length ? armies(own.length) : 'no army'}${own.length ? ': ' + parts.join(', ') : ''}.`);
  for (const k of new Set(claims.filter((c) => c.d.owner === realm && side(c.d) === realm && c.on && c.on !== realm).map((c) => c.on))) lines.push(`Your men are claiming land of ${who(k)}.`);
  return lines;
}

module.exports = { report };
