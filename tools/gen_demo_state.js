// Fabrique l'état « partie en cours » de la démo: joue N tours du vrai moteur avec des robots (claim, build, déplacements).
// usage: node tools/gen_demo_state.js [tours=14] [sortie=data/demo-state.json]
'use strict';
const fs = require('fs'), path = require('path');
const { buildWorld, D } = require('../lib/world'), { createEngine } = require('../lib/engine');
const N = +process.argv[2] || 14, OUT = process.argv[3] || path.join(__dirname, '..', 'data', 'demo-state.json');
const geo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'world-v8-300.json'))), tp = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'player-templates.json')));
const w = buildWorld(geo, 52, tp); let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let E = createEngine({ keys: w.KEYS, BW: w.BW, BH: w.BH, state: w.INIT });
const keys = w.KEYS.split('');
for (let t = 1; t <= N; t++) {
  const st = E.dump(), by = {}; st.discs.forEach(d => (by[d.owner] = by[d.owner] || []).push(d));
  const rej = {}; let ok = 0;
  keys.forEach(k => (by[k] || []).forEach((d, i) => {
    let o;
    if (t <= 8 && i < 2) {
      const a = (i * 3.1 + k.charCodeAt(0)) * 2.399;
      if (t <= 3) o = { op: 'move', army: d.name, x: d.x / D + Math.cos(a) * 3, y: d.y / D + Math.sin(a) * 3 };   // 3 tours en marche pour sortir de ses terres (6 d)
      else if (t === 4 || t === 6) o = { op: 'claim', army: d.name, r: 2 };                                     // puis revendiquer le sol libre
      else if (t === 5 || t === 7) o = null;                                                                      // et tenir la position pendant la revendication
      else o = { op: 'move', army: d.name, x: d.x / D - Math.cos(a) * 2, y: d.y / D - Math.sin(a) * 2 };           // retour vers le château
    }
    else if (t === 9 && i === 0) o = { op: 'build', army: d.name, kind: 'garrison' };
    else { const a = rnd() * 6.283, r = 1 + rnd() * 2; o = { op: 'move', army: d.name, x: d.x / D + Math.cos(a) * r, y: d.y / D + Math.sin(a) * r }; }
    if (!o) return; const res = E.apply(k, o); if (res === 'ok') ok++; else rej[o.op + ':' + res] = (rej[o.op + ':' + res] || 0) + 1;
  }));
  const t0 = Date.now(); E.turn(); console.log('tour', t, 'ok', ok, 'rejets', JSON.stringify(rej), (Date.now() - t0) + ' ms');
}
const s = E.dump(); s.__turn = N + 1; fs.writeFileSync(OUT, JSON.stringify(s)); console.log('écrit', OUT, Math.round(JSON.stringify(s).length / 1024), 'Ko; structures', s.structures.length, 'armées', s.discs.length);
