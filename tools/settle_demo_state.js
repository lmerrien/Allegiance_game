// Settles data/demo-state.json: runs one turn with no orders on a copy, so the land the generator leaves (loose "marches" that join
// a province, slivers to absorb) is already tidied when the demo starts. Without it the guest's first turn takes about twice as long
// as every later one (measured: 98 s against 45 s on a slow machine; ~80 s on Vercel). Run once after tools/gen_demo_state.js:
//   node tools/settle_demo_state.js [file]            (settle, then prime)
//   node tools/settle_demo_state.js --prime [file]    (prime only: no turn is played)
// "Prime" = store state.fix, the proof that the land is already tidy, so the very first turn skips the tidying passes too (lib/engine.js, fast turns).
// The turn number, the dispatches and the treasuries stay as they were; the land, the provinces and the titles are the settled ones.
'use strict';
const fs = require('fs'), path = require('path');
const { createEngine } = require('../lib/engine');
const args = process.argv.slice(2), primeOnly = args.includes('--prime'), file = args.find((a) => a !== '--prime') || path.join(__dirname, '..', 'data', 'demo-state.json');
const orig = JSON.parse(fs.readFileSync(file, 'utf8')), A = orig.state || orig;
const keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('').filter((k) => A.led.players[k]).join('');
let B = A;
if (!primeOnly) {
const s = JSON.parse(JSON.stringify(A));
const E = createEngine({ keys, BW: 300, BH: 300, state: s }); E.load(s);
const t0 = Date.now(); E.turn(); console.log('settling turn:', ((Date.now() - t0) / 1000).toFixed(0), 's');
const out = E.dump(); B = out.state || out;
B.turnNo = A.turnNo; B.reports = A.reports; if (A.__turn !== undefined) B.__turn = A.__turn;
for (const k of Object.keys(B.led.players)) if (A.led.players[k]) B.led.players[k].treasury = A.led.players[k].treasury;
const un = (r, n) => { const o = new Int8Array(n); let p = 0; for (let i = 0; i < r.length; i += 2) { o.fill(r[i], p, p + r[i + 1]); p += r[i + 1]; } return o; };
const la = un(A.land, 2400 * 2400), lb = un(B.land, 2400 * 2400); let n = 0; for (let i = 0; i < la.length; i++) if (la[i] !== lb[i]) n++;
console.log('cells of land settled:', n);
}
// prime: the land must come out of the passes unchanged
{
  const s2 = JSON.parse(JSON.stringify(B)), E2 = createEngine({ keys, BW: 300, BH: 300, state: s2, fast: true }); E2.load(s2);
  const t1 = Date.now(), fix = E2.prime(), after = E2.dump(), same = JSON.stringify((after.state || after).land) === JSON.stringify(B.land);
  console.log('prime:', ((Date.now() - t1) / 1000).toFixed(0), 's; land unchanged:', same, '; fix:', JSON.stringify(fix));
  if (!same || !fix.a || !fix.s) { console.error('the land is not settled (or holds a march): run without --prime'); process.exit(1); }
  B.fix = fix;
}
fs.writeFileSync(file, JSON.stringify(orig.state ? Object.assign({}, orig, { state: B }) : B));
console.log('written', file);
