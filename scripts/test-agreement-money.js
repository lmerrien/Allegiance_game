// Écus agreed between two realms are settled when the turn closes (run: node scripts/test-agreement-money.js). Test profile: two players, money on.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'agrm-'));
process.env.ADMIN_KEY = 'k'; process.env.PROFILE = 'test'; process.env.GAME_ID = 'test-money';
const { route, store, GAME_ID } = require('../lib/router');
const call = (method, pathname, body, query) => route({ method, pathname, body: body || {}, query: query || {}, headers: { 'x-admin-key': 'k' } });
(async () => {
  const made = await call('POST', '/api/admin/new', {}); assert.equal(made.code, 200, JSON.stringify(made.body));
  const tok = made.body.tokens || made.body, [A, B] = Object.keys(tok).filter((k) => typeof tok[k] === 'string');
  const as = (s) => ({ seat: s, token: tok[s] });
  const chest = async (s) => (await store.getGame(GAME_ID)).state.led.players[s].treasury;
  const fore = async (s) => (await call('POST', '/api/treasury', Object.assign({ orders: [] }, as(s)))).body;
  const net = (f) => f.chest + f.income + f.joining.reduce((x, p) => x + p.income, 0) - f.upkeep;
  // A gives 10 once and 3 each turn? one side only: A gives 10 each turn for 2 turns
  let r = await call('POST', '/api/letters', Object.assign({ to: B, title: 'Tribute', text: 'My lord', offer: { give: { pacts: ['nap'], ept: 10 }, ask: { pacts: ['nap'] }, third: null, turns: 2, valid: 1 } }, as(A)));
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const letter = (await call('GET', '/api/letters', null, as(B))).body.letters.find((l) => l.offer);
  r = await call('POST', '/api/offers/accept', Object.assign({ id: letter.id }, as(B))); assert.equal(r.code, 200, JSON.stringify(r.body));
  const fa = await fore(A), fb = await fore(B);
  assert.deepEqual(fa.deals.map((d) => [d.other, d.out, d.amount]), [[B, true, 10]]); assert.deepEqual(fb.deals.map((d) => [d.other, d.out, d.amount]), [[A, false, 10]]);
  const ea = net(fa) - 10, eb = net(fb) + 10;
  r = await call('POST', '/api/admin/resolve'); assert.equal(r.code, 200, JSON.stringify(r.body));
  assert(Math.abs((await chest(A)) - Math.max(0, ea)) < 0.2, 'A ' + (await chest(A)) + ' vs ' + ea);
  assert(Math.abs((await chest(B)) - eb) < 0.2, 'B ' + (await chest(B)) + ' vs ' + eb);
  assert.equal((await store.getGame(GAME_ID)).state.led.deals, undefined);                 // nothing about the deals leaks into the public state
  const f2 = await fore(A); assert.equal(f2.last.turn, 1); assert.deepEqual(f2.last.paid.map((d) => [d.other, d.out, d.paid]), [[B, true, 10]]);
  assert.deepEqual((await fore(B)).last.paid.map((d) => [d.other, d.out, d.paid]), [[A, false, 10]]);
  // turn 2 still pays, turn 3 no longer (the agreement lasted two turns)
  assert.equal((await fore(A)).deals.length, 1);
  await call('POST', '/api/admin/resolve');
  assert.equal((await fore(A)).deals.length, 0);
  // a payer who cannot cover it: armies go first, and the payee only receives what was really paid
  const g = await store.getGame(GAME_ID); g.state.led.players[A].treasury = 3; const before = await chest(B);
  await store.updateGameIfTurn(GAME_ID, g.turn, { turn: g.turn, state: g.state });
  const ag = await store.getGame(GAME_ID + '.agreements'); ag.state.agreements[0].end = null; await store.putGame(ag);
  const fb2 = net(await fore(B));
  await call('POST', '/api/admin/resolve');
  assert((await chest(A)) >= 0 && (await chest(B)) <= fb2 + 10.2 && (await chest(B)) >= fb2 - 0.2, 'short payer: B ' + (await chest(B)) + ' from ' + before);
  console.log('agreement money: all checks passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
