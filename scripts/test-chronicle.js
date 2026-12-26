// What the computer lords remember, and what it allows them (run: node scripts/test-chronicle.js). Small boards, no engine, no model.
'use strict';
const assert = require('assert'), chronicle = require('../lib/chronicle'), bots = require('../lib/bots');
const D = 34, BW = 40, GW = BW * 8, keys = 'UABCE', NAMES = { U: 'Essex', A: 'Sussex', B: 'Wiltshire', C: 'Hwicce', E: 'Surrey' };
const titles = {}; Object.keys(NAMES).forEach((k, i) => { titles[i + 1] = { rank: 0, holder: k, name: 'Baron of ' + NAMES[k] }; });
// the left half is Essex (U), the right half the lord under test
function land(lord, owner = (x, y) => (x < 20 ? 'U' : lord)) { const o = []; let cur = null, n = 0; for (let y = 0; y < GW; y++) for (let x = 0; x < GW; x++) { const v = keys.indexOf(owner(x / 8, y / 8)) + 1; if (v === cur) n++; else { if (n) o.push(cur, n); cur = v; n = 1; } } o.push(cur, n); return o; }
const army = (id, o, x, y, flag) => ({ id, name: o + id, owner: o, flag: flag || null, x: x * D, y: y * D });
const board = (lord, turnNo, discs, more = {}) => Object.assign({ turnNo, land: land(lord), claims: [], structures: [{ id: 1, kind: 'castle', owner: 'U', x: 8 * D, y: 20 * D }, { id: 2, kind: 'castle', owner: lord, x: 32 * D, y: 20 * D }], discs, led: { titles } }, more);
const nap = (lord, start, end = null) => ({ id: start, a: 'U', b: lord, give: { pacts: ['nap'] }, ask: { pacts: ['nap'] }, start, end, broken: null });
const step = (minds, before, after, agreements = []) => chronicle.record({ before, after, minds, guest: 'U', keys, BW, agreements });
const claim = (id, armyId, on, by) => ({ id, armyId, targetIdx: keys.indexOf(on) + 1, forColor: by });
const say = (minds, k, turn, ag = []) => chronicle.words(minds[k], NAMES[k], 'Essex', ag, k, 'U', turn);
const home = (lord) => [army(1, 'U', 8, 20), army(2, 'U', 9, 21), army(3, lord, 32, 21), army(4, lord, 33, 20)];

const table = {};
for (const lord of ['A', 'B', 'C', 'E']) {
  const minds = { [lord]: { plan: { stance: 'hold', target: '', friends: ['U'] } } }, m = minds[lord], ag = [nap(lord, 1)];
  assert.deepEqual(step(minds, board(lord, 1, home(lord)), board(lord, 2, home(lord)), ag), []);
  assert(m.trust > chronicle.NATURE[NAMES[lord]].base && !m.wronged, 'a pact builds trust');
  // betrayal: an army on his land claims it, in spite of the pact
  const raid = [army(1, 'U', 22, 20), army(2, 'U', 9, 21), ...home(lord).slice(2)];
  const b = step(minds, board(lord, 2, raid), board(lord, 3, raid, { claims: [claim(7, 1, lord, 'U')] }), ag);
  assert.deepEqual(b, [{ id: 1, by: 'U' }]); assert(m.wronged && m.wary && !m.plan.friends.includes('U'));
  assert(/began to claim your land, in spite of your pact/.test(m.chronicle.at(-1).text)); ag[0].broken = 2;
  const low = m.trust; assert(low < chronicle.FORGIVEN, NAMES[lord] + ' trusts at ' + low);
  assert(/just cause against him, for what he did yesterday/.test(say(minds, lord, 3, ag))); if (lord === 'C') console.log('--- what Hwicce reads ---\n' + say(minds, lord, 3, ag) + '\n');
  // then peace: how long he holds the grudge
  let t = 3; while (m.wronged && t < 80) { step(minds, board(lord, t, home(lord)), board(lord, t + 1, home(lord)), ag); t++; }
  assert(!m.wronged && m.chronicle.some((e) => /in spite of your pact/.test(e.text)), 'forgiven, not forgotten'); table[NAMES[lord]] = { 'trust after betrayal': low, 'quiet turns before he lets it rest': t - 3 };
}
console.table(table);
assert(table.Hwicce['quiet turns before he lets it rest'] > table.Sussex['quiet turns before he lets it rest'] && table.Sussex['quiet turns before he lets it rest'] > table.Surrey['quiet turns before he lets it rest']);

{ // an honest neighbour is never "wronged"; one army that only crosses earns a warning, two at the castle are an attack
  const minds = { A: {} }, cross = [army(1, 'U', 24, 20), ...home('A').slice(1)];
  step(minds, board('A', 1, home('A')), board('A', 2, cross)); assert(!minds.A.wronged && /sent an army onto your land without your leave/.test(minds.A.chronicle[0].text));
  const pass = { A: {} }; step(pass, board('A', 1, home('A')), board('A', 2, cross), [{ id: 9, a: 'U', b: 'A', give: { pacts: [] }, ask: { pacts: ['pass'] }, start: 0, end: null, broken: null }]); assert.equal(pass.A.chronicle.length, 0);
  const near = [army(1, 'U', 29, 20), ...home('A').slice(1)]; step(minds, board('A', 2, cross), board('A', 3, near)); assert(!minds.A.wronged);
  step(minds, board('A', 3, near), board('A', 4, near)); assert(minds.A.wronged && minds.A.wary, 'a second turn at the castle is a threat');
  const p = { ...nap('A', 4) }; step(minds, board('A', 4, home('A')), board('A', 5, home('A')), [p]); assert(!minds.A.wronged && !minds.A.wary, 'a new pact ends the quarrel');
}
{ // he marched first: the answer is not a wrong; and breaking his own word is written down
  const minds = { A: { plan: { stance: 'attack', target: 'U', friends: [] } } }, out = [army(1, 'U', 8, 20), army(2, 'U', 22, 21), army(3, 'A', 17, 20), army(4, 'A', 33, 20)];
  assert.deepEqual(step(minds, board('A', 5, home('A')), board('A', 6, out), [nap('A', 1)]), [{ id: 1, by: 'A' }]);
  step(minds, board('A', 6, out), board('A', 7, out, { claims: [claim(3, 2, 'A', 'U')] })); assert(!minds.A.wronged && /in answer to your own march/.test(minds.A.chronicle.at(-1).text));
}
{ // a pact holds through the turn the scroll shows as its last, and not one more; per-turn écus are still paid once for each turn agreed
  const until = (end, turn) => { const minds = { A: {} }, raid = [army(1, 'U', 22, 20), ...home('A').slice(1)]; return step(minds, board('A', turn, raid), board('A', turn + 1, raid, { claims: [claim(7, 1, 'A', 'U')] }), [nap('A', 1, end)]).length; };
  assert.deepEqual([until(6, 5), until(6, 6), until(6, 7)], [1, 1, 0]);
  const kept = { A: {} }; step(kept, board('A', 5, home('A')), board('A', 6, home('A')), [nap('A', 1, 6)]); assert(!kept.A.chronicle.some((e) => /full term/.test(e.text)));
  step(kept, board('A', 6, home('A')), board('A', 7, home('A')), [nap('A', 1, 6)]); assert(kept.A.chronicle.some((e) => /full term/.test(e.text)));
}
{ // help, land that changes hands, a claim of his that fails
  const minds = { A: {} }, foe = [army(1, 'U', 25, 20), ...home('A').slice(1), army(5, 'B', 26, 20)];
  step(minds, board('A', 1, foe), board('A', 2, foe, { claims: [claim(4, 5, 'A', 'B')] }), [{ id: 9, a: 'U', b: 'A', give: { pacts: ['def'] }, ask: { pacts: ['def'] }, start: 0, end: null, broken: null }]);
  assert(minds.A.chronicle.some((e) => /Wiltshire began to claim/.test(e.text)) && minds.A.chronicle.some((e) => /stood against your enemies/.test(e.text)) && minds.A.trust > 55);
  const next = board('A', 3, foe); next.land = land('A', (x, y) => (x < 20 ? 'U' : x > 24 && x < 28 && y > 18 && y < 22 ? 'B' : 'A'));
  step(minds, board('A', 2, foe, { claims: [claim(4, 5, 'A', 'B')] }), next); assert(minds.A.chronicle.some((e) => /Wiltshire gained a large part of your land|Wiltshire gained a good piece of your land/.test(e.text)), JSON.stringify(minds.A.chronicle));
}
{ // the armies: a pact no longer blinds a besieged lord, and he claims the guest's ground only with just cause
  const go = (s, plan, mind) => bots.orders(s, { humans: ['U'], keys, BW, seed: 's', reserved: ['A'], plans: { A: plan }, minds: { A: mind }, random: () => 0.9 }).A || [];
  const siege = board('A', 5, [army(1, 'U', 31, 20), army(2, 'U', 32, 21), army(3, 'A', 34, 20), army(4, 'A', 34, 22)]), friend = { stance: 'hold', target: '', friends: ['U'] };
  assert.equal(go(siege, friend, {}).length, 0); assert.equal(go(siege, friend, { wary: true }).length, 2);
  // a claim ordered this turn on his land: an army that can arrive meets it; one too far away does not; under a pact too
  const claimer = (x) => board('A', 5, [army(1, 'U', x, 20), army(3, 'A', 26, 20), army(4, 'A', 33, 22)]), seen = (s, ordered) => (bots.orders(s, { humans: ['U'], keys, BW, seed: 's', reserved: ['A'], plans: { A: friend }, ordered, random: () => 0.9 }).A || []).filter((o) => o.op === 'move' && Math.abs(o.x - s.discs[0].x / D) < 0.1);
  assert.equal(seen(claimer(23), []).length, 0); assert.deepEqual(seen(claimer(23), [{ army: 'U1', target: 2 }]).map((o) => o.army), ['A3']); assert.equal(seen(claimer(21), [{ army: 'U1', target: 2 }]).length, 0);
  // intruders on his land, out of reach: enough armies close on the claim, too few stand together before the castle; nobody wanders off
  const invaded = (n) => board('A', 5, [...Array(n)].map((_, i) => army(i + 1, 'U', 22 + i * 0.6, 20 + i)).concat([army(8, 'A', 32, 22), army(9, 'A', 34, 18)]), { claims: [claim(7, 1, 'A', 'U')] });
  const few = go(invaded(4), { stance: 'hold', target: '', friends: [] }, { wary: true }), many = go(invaded(1), { stance: 'hold', target: '', friends: [] }, { wary: true });
  assert(few.length === 2 && few.every((o) => o.op === 'move' && Math.hypot(o.x - 32, o.y - 20) < 2 && o.x < 32), JSON.stringify(few)); assert(many.length === 2 && many.every((o) => Math.abs(o.x - 22) < 0.5), JSON.stringify(many));
  const crossing = Object.assign(invaded(1), { claims: [] }); assert(go(crossing, friend, { watch: true }).every((o) => o.x < 32 && o.x > 27), 'under a pact he keeps an eye on men who cross without leave');
  const inland = board('A', 5, [army(1, 'U', 5, 5), army(3, 'A', 17, 20), army(4, 'A', 32, 22)]), war = { stance: 'attack', target: 'U', friends: [] };
  assert(!go(inland, war, {}).some((o) => o.op === 'claim')); assert(go(inland, war, { wronged: true }).some((o) => o.op === 'claim' && o.army === 'A3'));
  const held = Object.assign({}, inland, { claims: [claim(8, 3, 'U', 'A')] }), opt = { humans: ['U'], keys, plans: { A: war } };
  assert.deepEqual(bots.staleClaims(held, Object.assign({ minds: { A: { wronged: true } } }, opt)), []); assert.deepEqual(bots.staleClaims(held, Object.assign({ minds: { A: {} } }, opt)), [8]);
}
{ // now and before: the report follows the board, the memory stays; and he notes when the men have left
  const { report } = require('../lib/situation'), now = (st, realm = 'A', ally = null) => report(st, { realm, guest: 'U', keys, ally }).join('\n');
  const minds = { A: {} }, quiet = board('A', 5, home('A')), close = board('A', 6, [army(1, 'U', 29, 20), ...home('A').slice(1)]), left = board('A', 7, home('A'));
  step(minds, quiet, close); assert(/one army close to your castle/.test(now(close))); assert(/came close to your castle/.test(minds.A.chronicle.at(-1).text));
  step(minds, close, left); assert(/withdrew his men/.test(minds.A.chronicle.at(-1).text)); assert(/No army of the Baron of Essex is on your land or close to your castle/.test(now(left)) && !/close to your castle\./.test(now(left).split('\n').slice(1).join('\n')));
  assert(minds.A.chronicle.every((e) => !/\b(stands|has|threatens|waits)\b/.test(e.text)), 'memories are in the past tense');
  // he takes the ground he stands on: that is no withdrawal
  const on = [army(1, 'U', 22, 20), ...home('A').slice(1)], m2 = { A: {} }, won = board('A', 7, on); won.land = land('A', (x) => (x < 24 ? 'U' : 'A'));
  step(m2, board('A', 5, on), board('A', 6, on, { claims: [claim(7, 1, 'A', 'U')] })); assert(/claiming a piece of your land/.test(now(board('A', 6, on, { claims: [claim(7, 1, 'A', 'U')] })))); step(m2, board('A', 6, on, { claims: [claim(7, 1, 'A', 'U')] }), won); assert(!m2.A.chronicle.some((e) => /withdrew/.test(e.text)));
  // lent armies are counted by the banner they fly, and named
  const mixed = board('A', 8, [army(1, 'U', 8, 20), army(5, 'B', 24, 20, 'U'), army(6, 'C', 26, 22, 'A'), army(3, 'A', 32, 21), army(4, 'A', 12, 20)]), t = now(mixed, 'A', 'C');
  assert(/one army on your land/.test(t) && /two armies in all, one of them lent/i.test(t) && /One army of Hwicce fights under your banner/.test(t) && /one army near your castle, one army on the land of the Baron of Essex/.test(t), t); const parts = now(board('A', 8, [army(1, 'U', 8, 20), army(2, 'A', 32, 21), army(3, 'A', 22, 38), army(4, 'A', 19, 20), army(5, 'A', 33, 20, 'U')]), 'A');
  assert(/You have four armies: one army near your castle, one army further out on your side of the border, one army on the land of the Baron of Essex, one army under the banner of the Baron of Essex\./.test(parts), parts); console.log('--- how things stand ---\n' + t + '\n');
}
{ // the form of a letter: greeting and signature off (the game adds its own), the rest untouched
  const { tidy, subject } = require('../lib/ai');
  assert.equal(tidy('To the Baron of Essex, greetings from the Lord of Hwicce. You broke our pact. I will defend my castle. The Lord of Hwicce', 'Hwicce', 'Essex'), 'You broke our pact. I will defend my castle.');
  assert.equal(tidy('Baron of Essex,\n\nYour men stand on my fields.\n\nThe Baron of Hwicce', 'Hwicce', 'Essex'), 'Your men stand on my fields.');
  assert.equal(tidy('Leave my land, or answer to the Baron of Hwicce.', 'Hwicce', 'Essex'), 'Leave my land, or answer to the Baron of Hwicce.');
  assert.equal(tidy('My lord of Essex, your armies stand on my land.', 'Hwicce', 'Essex'), 'Your armies stand on my land.');
  assert.equal(subject('To the Baron of Essex'), ''); assert.equal(subject('Your men on my fields'), 'Your men on my fields');
}
console.log('chronicle: all checks passed');
