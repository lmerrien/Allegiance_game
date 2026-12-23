// The fast land clean-up of the server (absorbQuick, lib/engine.js) gives exactly what the engine's own absorb() gives (run: node scripts/test-absorb.js state.json [cases]).
// state.json = a saved game row (DATA_DIR/<id>.game.json). The land is messed up at random (blobs, slivers, ground cut off), then tidied by both.
'use strict';
const assert = require('assert'), fs = require('fs'), { createEngine } = require('../lib/engine'), geo = require('../lib/world');
const row = JSON.parse(fs.readFileSync(process.argv[2])), state = row.state, cases = +process.argv[3] || 5, BW = Math.round(Math.sqrt(state.land.reduce((t, n, i) => (i % 2 ? t + n : t), 0)) / 8), GW = BW * 8;
const keys = [...new Set(state.structures.map((s) => s.owner))].sort().join('');
const un = (a) => { const o = new Int32Array(GW * GW); let p = 0; for (let i = 0; i < a.length; i += 2) { o.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return o; };
const rl = (a) => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; o.push(a[i], j - i); i = j; } return o; };
let sd = 11; const R = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
let slow = 0, fast = 0, moved = 0;
for (let k = 0; k < cases; k++) {
  const s = JSON.parse(JSON.stringify(state)), land = un(s.land), prov = un(s.prov), n = 3 + Math.floor(R() * 12), max = Math.max(...prov.filter((_, i) => i % 97 === 0));
  for (let b = 0; b < n; b++) {
    const st = s.structures[Math.floor(R() * s.structures.length)], cx = st.x / 34 * 8 + (R() - 0.5) * 160, cy = st.y / 34 * 8 + (R() - 0.5) * 160, r = 2 + R() * 26, own = 1 + Math.floor(R() * keys.length), flat = R() < 0.4 ? 5 : 1;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(GW, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(GW, cx + r); x++) { const c = y * GW + x; if (land[c] >= 0 && Math.hypot(x - cx, (y - cy) * flat) < r) { land[c] = own; prov[c] = 0; } }
  }
  s.land = rl(land); s.prov = rl(prov); delete s.fix;
  const run = (env) => { if (env) process.env.SLOW_ABSORB = '1'; else delete process.env.SLOW_ABSORB; const E = createEngine({ keys, BW, BH: BW, state: JSON.parse(JSON.stringify(s)), fast: true }); E.setFix({}); E.load(JSON.parse(JSON.stringify(s))); const t = Date.now(); E.prime(); const ms = Date.now() - t; return [E.dump(), ms]; };
  const [a, ta] = run(true), [b, tb] = run(false); slow += ta; fast += tb;
  assert.deepEqual(b.land, a.land, 'land, case ' + k); assert.deepEqual(b.prov, a.prov, 'prov, case ' + k); assert.deepEqual(b.led, a.led); if (JSON.stringify(a.land) !== JSON.stringify(s.land)) moved++;
}
console.log(`absorb: ${cases} cases identical (${moved} where the land changed); ${Math.round(slow / cases)} ms before, ${Math.round(fast / cases)} ms now`);
