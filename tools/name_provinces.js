// Gives the provinces of a starting state their place names (lib/names.js): English regions in the north-west of the board,
// French ones in the south-east, each list laid north to south. Renames the building, its province and the titles seated there.
// Usage: node tools/name_provinces.js [data/demo-state.json ...]   (default: data/demo-state.json, and data/test-state.json if present)
'use strict';
const fs = require('fs'), path = require('path');
const { ENGLISH, FRENCH } = require('../lib/names');

function nameState(S) {
  const st = S.structures.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));     // north-west first
  const half = Math.ceil(st.length / 2), west = st.slice(0, half), east = st.slice(half);
  if (west.length > ENGLISH.length || east.length > FRENCH.length) throw new Error('more buildings than names');
  const byY = (a, b) => a.y - b.y, renamed = {};
  west.sort(byY).forEach((b, i) => { renamed[b.id] = [b.name, ENGLISH[Math.round(i * (ENGLISH.length - 1) / Math.max(1, west.length - 1))]]; });
  east.sort(byY).forEach((b, i) => { renamed[b.id] = [b.name, FRENCH[Math.round(i * (FRENCH.length - 1) / Math.max(1, east.length - 1))]]; });
  for (const b of S.structures) b.name = renamed[b.id][1];
  for (const p of Object.values(S.led.provinces)) if (renamed[p.building]) p.name = renamed[p.building][1];
  for (const t of Object.values(S.led.titles)) {
    const r = renamed[t.seat]; if (!r) continue;
    t.name = t.rank === 0 ? t.kind + ' of ' + r[1] : String(t.name).replace(' of ' + r[0], ' of ' + r[1]);
  }
  return S;
}

if (require.main === module) {
  const files = process.argv.slice(2);
  if (!files.length) for (const f of ['demo-state.json', 'test-state.json']) { const p = path.join(__dirname, '..', 'data', f); if (fs.existsSync(p)) files.push(p); }
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8')), S = j.state || j;
    nameState(S);
    fs.writeFileSync(f, JSON.stringify(j));
    console.log(f + ': ' + S.structures.map((b) => b.owner + ' ' + b.name).join(', '));
  }
}
module.exports = { nameState };
