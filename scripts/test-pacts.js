// The table of pacts (lib/pacts.json) is complete, and a pact added to it works everywhere without other code (run: node scripts/test-pacts.js).
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const pacts = require('../lib/pacts'), agreements = require('../lib/agreements');
const i18n = fs.readFileSync(path.join(__dirname, '../client/src/lib/i18n.ts'), 'utf8'), offer = i18n.slice(i18n.indexOf('  offer: {'), i18n.indexOf('  agree: {'));
const texts = (key) => { const m = offer.match(new RegExp('\\b' + key + ': \\{([^}]*(?:\\{0\\}[^}]*)*)\\}')); assert(m, 'i18n offer.' + key); return m[1]; };
for (const p of pacts.names()) {
  const t = pacts.TABLE[p];
  assert(t.words && t.meaning, p + ': words and meaning'); for (const k of ['both', 'peace', 'passage']) assert.equal(typeof t[k], 'boolean', p + '.' + k);
  assert([null, 'against', 'toward'].includes(t.third), p + '.third'); assert(Array.isArray(t.brokenBy) && t.brokenBy.every((a) => ['claim', 'siege'].includes(a)), p + '.brokenBy: an act nobody checks');
  for (const key of ['pacts', 'short', ...(t.both ? ['pactText'] : ['giveText', 'askText'])]) assert(new RegExp('\\b' + p + ':').test(texts(key)), `client/src/lib/i18n.ts: offer.${key}.${p} is missing`);
}
// a new pact, for this test only: each keeps his armies away from the other's castle, but land may still be claimed
pacts.TABLE.keep = { words: 'a truce of the castles', meaning: 'neither lord threatens the castle of the other', both: true, third: null, peace: false, passage: false, brokenBy: ['siege'] };
const terms = (give, ask) => agreements.cleanOffer({ give: { pacts: give }, ask: { pacts: ask }, turns: 9, valid: 1 }, { from: 'U', to: 'A', keys: 'UA', turn: 1 });
assert.deepEqual(terms(['keep'], ['keep']).offer.give.pacts, ['keep']); assert(terms(['keep'], []).error); assert(/truce of the castles: neither lord threatens/.test(pacts.glossary()));
console.log('pacts: all checks passed');
