// (The computer lords, lib/ai.js and lib/chronicle.js, live on the demo branch free-play-next only; this table is the same on both branches.)
// The kinds of pact: everything the game knows about each one is in lib/pacts.json, read here (server, computer lords) and by the client
// (client/src/lib/offer.ts). To add a pact: one entry there, in the order the offer screen shows them, and its English in
// client/src/lib/i18n.ts (offer.pacts and short; pactText when it binds both sides, giveText and askText when it does not). `node scripts/test-pacts.js` says what is missing.
//   words     what it is called in a sentence          (read by the computer lords)
//   meaning   what it asks of those it binds           (read by the computer lords)
//   both      binds both sides: chosen on one side of an offer, it stands on both. Otherwise only the side that gives it is bound
//   third     aimed at a third realm: 'against' or 'toward' it, or null
//   peace     a computer lord it binds sends no army against the other (lib/ai.js: `friends`)
//   passage   the other's armies may cross the land of the side that gives it, and stand by his castle
//   brokenBy  the acts that break it, as lib/chronicle.js sees them on the board: 'claim' (claims or takes the other's ground or castle, or
//             marches on it to attack) and 'siege' (armies that threaten his castle). A new kind of act needs a new check there
'use strict';
const TABLE = require('./pacts.json');

const names = () => Object.keys(TABLE);
const of = (side) => ((side && side.pacts) || []).filter((p) => TABLE[p]);
/** The pacts of an offer or an agreement, once each. */
const all = (o) => [...new Set([...of(o.give), ...of(o.ask)])];
/** 'an offensive alliance against Surrey' */
const describe = (p, thirdName) => TABLE[p].words + (TABLE[p].third && thirdName ? ' ' + TABLE[p].third + ' ' + thirdName : '');
/** The pacts of an agreement { a, b, give, ask } that `who` is bound by: those he gives (a pact for both sides is on both). */
const binding = (agreement, who) => of(agreement.a === who ? agreement.give : agreement.ask);
const brokenBy = (agreement, who, act) => binding(agreement, who).some((p) => TABLE[p].brokenBy.includes(act));
const grantsPassage = (agreement, who) => binding(agreement, who).some((p) => TABLE[p].passage);
/** Does signing this offer mean peace between the two? */
const isPeace = (o) => all(o).some((p) => TABLE[p].peace);
/** One line per pact, for the rules a computer lord is given. */
const glossary = () => names().map((p) => `- ${describe(p, 'a third realm')}: ${TABLE[p].meaning}.`).join('\n');

module.exports = { TABLE, names, all, describe, binding, brokenBy, grantsPassage, isPeace, glossary };
