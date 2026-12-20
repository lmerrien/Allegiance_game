// End-to-end check of offers and agreements through the router, with a throw-away file store (run: node scripts/test-agreements.js).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'agr-'));
process.env.ADMIN_KEY = 'k'; process.env.PROFILE = process.env.PROFILE || 'game'; process.env.GAME_ID = 'test-agr';
const { route } = require('../lib/router');
const call = (method, pathname, body, query) => route({ method, pathname, body: body || {}, query: query || {}, headers: { 'x-admin-key': 'k' } });
const offer = (extra) => Object.assign({ give: { pacts: ['nap'] }, ask: { pacts: ['nap', 'pass'] }, third: null, turns: 10, valid: 1 }, extra);
(async () => {
  const made = await call('POST', '/api/admin/new', { realms: 4 }); assert.equal(made.code, 200);
  const tok = made.body.tokens || made.body, seats = Object.keys(tok).filter((k) => typeof tok[k] === 'string'), [A, B, C] = seats;
  const as = (s) => ({ seat: s, token: tok[s] });
  const send = (s, to, o) => call('POST', '/api/letters', Object.assign({ to, title: 'Offer', text: 'My lord' }, as(s), o === undefined ? {} : { offer: o }));
  let r = await send(A, B, offer()); assert.equal(r.code, 200, JSON.stringify(r.body));
  const sent = r.body.letters.find((l) => l.offer); assert(sent.offer.till === 2 && !sent.offer.signed);
  // refusals: a pact must bind both sides, money is closed, third realm needed, no terms
  assert.equal((await send(A, B, offer({ give: { pacts: [] } }))).code, 400);
  assert.equal((await send(A, B, offer({ give: { pacts: ['nap'], ecu: 20 } }))).code, 400);
  assert.equal((await send(A, B, offer({ give: { pacts: ['off'] }, ask: { pacts: ['off'] } }))).code, 400);
  assert.equal((await send(A, B, offer({ give: { pacts: ['off'] }, ask: { pacts: ['off'] }, third: C }))).code, 200);
  assert.equal((await send(A, B, { give: { pacts: [] }, ask: { pacts: [] } })).code, 400);
  assert.equal((await send(A, B, offer({ valid: 12 }))).code, 400);
  // the receiver sees the offer; the sender cannot accept his own; a third party cannot
  const inbox = (await call('GET', '/api/letters', null, as(B))).body.letters, mine = inbox.find((l) => l.offer && l.from === A);
  assert(mine);
  assert.equal((await call('POST', '/api/offers/accept', Object.assign({ id: mine.id }, as(A)))).code, 409);
  assert.equal((await call('POST', '/api/offers/accept', Object.assign({ id: mine.id }, as(C)))).code, 409);
  r = await call('POST', '/api/offers/accept', Object.assign({ id: mine.id, text: 'With pleasure.' }, as(B))); assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(r.body.agreement.start, 1); assert.equal(r.body.agreement.end, 11); assert.equal(r.body.agreements.length, 1);
  // a second tap finds the same agreement, and both sides see the signature
  r = await call('POST', '/api/offers/accept', Object.assign({ id: mine.id }, as(B))); assert.equal(r.code, 200); assert.equal(r.body.agreements.length, 1);
  const back = (await call('GET', '/api/letters', null, as(A))).body.letters.find((l) => l.id === mine.id); assert(back.offer.signed && back.offer.signed.turn === 1);
  assert.equal((await call('GET', '/api/agreements', null, as(A))).body.agreements.length, 1);
  const thanks = (await call('GET', '/api/letters', null, as(A))).body.letters.filter((l) => l.from === B && l.to === A && l.title === 'Offer accepted');   // the answer reached the sender, once
  assert.equal(thanks.length, 1); assert.equal(thanks[0].text, 'With pleasure.');
  assert.equal((await call('GET', '/api/agreements', null, as(C))).body.agreements.length, 0);
  console.log('agreements: all checks passed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
