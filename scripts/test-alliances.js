// Sworn allies and hired lords (lib/alliances.js), on small boards (run: node scripts/test-alliances.js). No engine, no model.
'use strict';
const assert = require('assert'), alliances = require('../lib/alliances'), bots = require('../lib/bots'), ai = require('../lib/ai'), chronicle = require('../lib/chronicle'), economy = require('../lib/economy');
const D = 34, BW = 60, GW = BW * 8, keys = 'UNVcb', NAMES = { U: 'Essex', N: 'Hwicce', V: 'Wiltshire', c: 'Sussex', b: 'Surrey' };
// castles as on the real map: 16 d apart between neighbours
const C = { U: [20, 30], N: [20, 14], V: [34, 22], c: [34, 38], b: [20, 46] }, titles = {}; [...keys].forEach((k, i) => { titles[i + 1] = { rank: 0, holder: k, name: 'Baron of ' + NAMES[k] }; });
const land = []; { let cur = null, n = 0; for (let y = 0; y < GW; y++) for (let x = 0; x < GW; x++) { const p = [x / 8, y / 8], v = [...keys].map((k, i) => [Math.hypot(C[k][0] - p[0], C[k][1] - p[1]), i + 1]).sort((a, b) => a[0] - b[0])[0][1]; if (v === cur) n++; else { if (n) land.push(cur, n); cur = v; n = 1; } } land.push(cur, n); }
let id = 0; const army = (o, x, y, flag) => ({ id: ++id, name: o + id, owner: o, flag: flag || null, x: x * D, y: y * D });
const home = (k, n = 4) => [...Array(n)].map((_, i) => army(k, C[k][0] + i - 1.5, C[k][1] + 2.5));
const board = (discs, more = {}) => Object.assign({ turnNo: 20, land, claims: [], discs, structures: [...keys].map((k, i) => ({ id: i + 1, kind: 'castle', owner: k, x: C[k][0] * D, y: C[k][1] * D })), led: { titles, players: {} } }, more);
const realms = ['N', 'V', 'c', 'b'], guest = 'U', all = (extra = []) => ['U', ...realms].flatMap((k) => home(k)).concat(extra);
const off = (lord, third, more = {}) => Object.assign({ id: 1, a: 'U', b: lord, give: { pacts: ['off'], ecu: 10 }, ask: { pacts: ['off'] }, third, start: 18, end: 40, broken: null }, more);
const s0 = board(all());
assert.deepEqual(alliances.allies(s0, realms), { N: 'V', V: 'N', c: 'b', b: 'c' });

// hiring: ten écus against anyone but the ally, whatever the length
const ask = (lord, third, give, more = {}, minds = {}) => alliances.verdict(s0, Object.assign({ give: Object.assign({ pacts: ['off'] }, give), ask: { pacts: ['off'] }, third, turns: 5 }, more), lord, { ally: alliances.allyOf(s0, lord, realms), minds });
assert(ask('c', 'N', { ecu: 10 }).sign && ask('c', 'V', { ept: 2 }).sign && ask('c', 'N', { ept: 1 }, { turns: null }).sign && ask('N', 'c', { ecu: 10 }).sign);
assert(!ask('c', 'N', { ecu: 9 }).sign && !ask('c', 'b', { ecu: 500 }).sign && !ask('V', 'N', { ecu: 500 }).sign && !ask('V', 'c', { ecu: 10 }, {}, { N: { alarm: true } }).sign);
assert.equal(alliances.verdict(s0, { give: { pacts: ['nap'] }, ask: { pacts: ['nap'] }, third: null }, 'c', { ally: 'b' }), null);

// the guest crosses Hwicce's border: Wiltshire raises Hwicce's banner on two armies, then they march as Hwicce's own
const minds = { N: { watch: true, alarm: true, wronged: false }, V: {}, c: {}, b: {} };
let st = alliances.standing(s0, { realms, guest, agreements: [], minds }); assert.deepEqual(st.aid, { V: { for: 'N', n: 2 } });
const plans = {}; for (const k of realms) plans[k] = { stance: 'hold', target: '', friends: [] };
const play = (s, stand, m = minds) => bots.orders(s, { humans: ['U'], keys, BW, seed: 's', reserved: realms, plans, minds: m, sworn: stand.sworn, aid: stand.aid, random: () => 0.9 });
let raid = all([army('U', 20, 21.5)]), s = board(raid), o = play(s, st);
assert.equal(o.V.filter((x) => x.op === 'flag' && x.color === 'N').length, 2); assert(!o.V.some((x) => x.op === 'move' && o.V.some((y) => y.op === 'flag' && y.army === x.army)), 'an army does not march while it changes banner');
const lent = o.V.filter((x) => x.op === 'flag').map((x) => x.army); s.discs.forEach((d) => { if (lent.includes(d.name)) d.flag = 'N'; });
o = play(s, st); const toward = o.V.filter((x) => x.op === 'move' && lent.includes(x.army)); assert(toward.length === 2 && toward.every((m) => Math.hypot(m.x - C.N[0], m.y - C.N[1]) < 9), JSON.stringify(o.V)); assert(!o.V.some((x) => x.op === 'claim'), 'they do not claim their own lord\'s land');
o = play(s, alliances.standing(s, { realms, guest, agreements: [], minds: { N: {}, V: {}, c: {}, b: {} } }), {}); assert.equal(o.V.filter((x) => x.op === 'flag' && x.color === null).length, 2, 'the danger is over: the banner comes down');
{ const inside = board(all().filter((d) => d.owner !== 'V').concat(army('V', C.V[0], C.V[1]), army('V', 34, 21), army('V', 40, 22))), w = play(inside, alliances.standing(inside, { realms, guest, agreements: [], minds })); assert(w.V.some((x) => x.op === 'move') && !w.V.some((x) => x.op === 'flag' && inside.discs.some((d) => d.name === x.army && Math.hypot(d.x / D - 34, d.y / D - 22) < 1.9)), 'out of the castle before the banner'); }
// Wiltshire attacked too: he stays at home
assert(!alliances.standing(s, { realms, guest, agreements: [], minds: { N: { alarm: true }, V: { alarm: true } } }).aid.V);

// Sussex hired against Wiltshire: a second front, and the claim is ordered under the guest's banner
st = alliances.standing(s0, { realms, guest, agreements: [off('c', 'V')], minds: {} }); assert.deepEqual(st.hired, { c: { third: 'V', n: 2, front: 'V' } });
let b = ai.bannerOrders(s0, guest, { c: 2 }, { hired: st.hired, keys, BW }); assert.equal(b.orders.c.filter((x) => x.op === 'flag' && x.color === 'U').length, 2); assert.equal(b.held.size, 2);
const front = board([...home('U'), ...home('N'), army('V', 40, 15), ...home('c', 2), army('c', 28, 27.5, 'U'), army('c', 29, 27.6, 'U'), ...home('b')]); b = ai.bannerOrders(front, guest, { c: 2 }, { hired: st.hired, keys, BW });
assert.equal(b.orders.c.filter((x) => x.op === 'claim').length, 1, JSON.stringify(b.orders.c));
// hired against Hwicce, too far for him: beside the guest; once Wiltshire has come to the rescue, a front against Wiltshire, unless the guest is at peace with him
const against = [off('c', 'N')]; assert.equal(alliances.standing(s0, { realms, guest, agreements: against, minds: {} }).hired.c.front, null);
assert.equal(alliances.standing(s0, { realms, guest, agreements: against, minds }).hired.c.front, 'V');
assert.equal(alliances.standing(s0, { realms, guest, agreements: against.concat(off('V', null, { id: 2, give: { pacts: ['nap'] }, ask: { pacts: ['nap'] }, third: null })), minds }).hired.c.front, null);
assert.deepEqual(alliances.standing(s0, { realms, guest, agreements: [off('c', 'N', { end: 19 })], minds }).hired, {}, 'the term is over');

{ // the guest turns on the ally of the lord he hired: the hire ends, and he is told; the others hear of the war, one of them offers his men
  const m = { N: {}, V: {}, c: {}, b: {} }, before = board(all([army('U', 26, 40)])), after = Object.assign({}, before, { turnNo: 21, claims: [{ id: 5, armyId: before.discs.at(-1).id, targetIdx: keys.indexOf('c') + 1, forColor: 'U' }] });
  const broken = chronicle.record({ before, after, minds: m, guest, keys, BW, agreements: [off('b', 'N')], sworn: alliances.allies(before, realms) });
  assert.deepEqual(broken, [{ id: 1, by: 'U' }]); assert(m.c.wronged && !m.b.wronged && /your men no longer serve him/.test(m.b.owes.text));
  assert.equal([m.N, m.V].filter((x) => x.owes && /ten écus/.test(x.owes.text)).length, 1); assert(m.N.chronicle.some((e) => /You heard that/.test(e.text)));
}
{ // armies lost are remembered
  const m = { N: {} }, foe = army('U', 21, 17), before = board(all([foe])), dead = before.discs.find((d) => d.owner === 'N'), after = Object.assign({}, before, { turnNo: 21, discs: before.discs.filter((d) => d !== dead) });
  chronicle.record({ before, after, minds: m, guest, keys, BW, sworn: {} }); assert(m.N.chronicle.some((e) => /destroyed fighting the men of the Baron of Essex/.test(e.text)) && m.N.owes);
}
{ // attacked, a lord recruits every turn up to six
  const E = (armies, chest, income) => ({ treasury: () => ({ armies, chest, income, upkeep: 16 + armies * (armies + 1) * (2 * armies + 1) / 6, nextArmy: (armies + 1) ** 2 }) }), n = (e, m) => [0, 1, 2, 3].filter((t) => economy.orders(e, Object.assign({}, s0, { turnNo: t }), ['N'], {}, m).N).length;
  assert.equal(n(E(4, 199, 102), {}), 0); assert.equal(n(E(4, 199, 102), { N: { alarm: true } }), 4); assert.equal(n(E(5, 199, 102), { N: { alarm: true } }), 4); assert.equal(n(E(6, 199, 102), { N: { alarm: true } }), 0);
}
console.log('alliances: all checks passed');
