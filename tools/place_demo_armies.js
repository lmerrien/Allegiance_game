// Replace les armées de la démo: 4 par royaume, sur ses terres, hors du château, sans chevauchement, loin des frontières.
// usage: node tools/place_demo_armies.js [entrée=data/demo-state.json] [sortie=entrée]
'use strict';
const fs = require('fs'), path = require('path'), { D } = require('../lib/world');
const IN = process.argv[2] || path.join(__dirname, '..', 'data', 'demo-state.json'), OUT = process.argv[3] || IN;
const st = JSON.parse(fs.readFileSync(IN, 'utf8')), GW = 2400, N = GW * GW;
const land = new Int8Array(N); { let k = 0; for (let i = 0; i < st.land.length; i += 2) for (let j = 0; j < st.land[i + 1]; j++) land[k++] = st.land[i]; }
let seed = 4242; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const cellAt = (x, y) => land[Math.floor(y / D * 8) * GW + Math.floor(x / D * 8)];
const roomy = (x, y, v, r) => { for (let a = 0; a < 16; a++) { const q = a * Math.PI / 8; for (const k of [r * .5, r]) if (cellAt(x + Math.cos(q) * k * D, y + Math.sin(q) * k * D) !== v) return false; } return cellAt(x, y) === v; };
const by = {}; st.discs.forEach(d => (by[d.owner] = by[d.owner] || []).push(d));
const owners = [...new Set(st.discs.map(d => d.owner))], out = []; let nid = st.nextId, short = [];
for (const k of owners) {
  const cs = st.structures.find(s => s.kind === 'castle' && s.owner === k); if (!cs) { out.push(...by[k]); continue; }
  const v = cellAt(cs.x, cs.y), pts = [];
  for (const [r0, r1, rr] of [[1.8, 5, 1.1], [1.5, 6, .7], [1.3, 7, .35]]) {          // on assouplit la marge si le royaume est étroit
    for (let n = 0; n < 4000 && pts.length < 4; n++) {
      const a = rnd() * 6.2832, r = r0 + rnd() * (r1 - r0), x = cs.x + Math.cos(a) * r * D, y = cs.y + Math.sin(a) * r * D;
      if (!roomy(x, y, v, rr)) continue;
      if (pts.some(p => Math.hypot(p.x - x, p.y - y) < 1.4 * D)) continue;
      pts.push({ x, y });
    }
    if (pts.length >= 4) break;
  }
  if (pts.length < 4) short.push(k);
  const old = by[k].slice().sort((a, b) => a.id - b.id);
  pts.slice(0, 4).forEach((p, i) => {
    const d = old[i] || { id: nid, name: k + (i + 1) }; if (!old[i]) { nid++; Object.assign(d, { owner: k, flag: null, acq: 0, levy: null, levyReq: null, disband: false, goto: null, flagOrder: null }); }
    d.x = p.x; d.y = p.y; d.goto = null; d.flagOrder = null; d.disband = false; d.levyReq = null; out.push(d);
  });
}
st.discs = out; st.nextId = nid; st.claims = []; fs.writeFileSync(OUT, JSON.stringify(st));
console.log('armées', out.length, 'royaumes avec moins de 4:', short.join('') || 'aucun');
