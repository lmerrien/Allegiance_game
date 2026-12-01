// Fait grandir les terres des royaumes dans l'état de démo pour qu'on croie à une partie avancée (terres libres seulement, sans province).
// usage: node tools/grow_demo_land.js entrée.json sortie.json
'use strict';
const fs = require('fs'); const [inF, outF] = [process.argv[2], process.argv[3]];
const st = JSON.parse(fs.readFileSync(inF, 'utf8')), GW = 2400, N = GW * GW;
const unrle = a => { const o = new Int8Array(N); let k = 0; for (let i = 0; i < a.length; i += 2) for (let j = 0; j < a[i + 1]; j++) o[k++] = a[i]; return o; };
const rle = a => { const o = []; let cur = a[0], n = 0; for (let i = 0; i < a.length; i++) { if (a[i] === cur) n++; else { o.push(cur, n); cur = a[i]; n = 1; } } o.push(cur, n); return o; };
const land = unrle(st.land); let seed = 777; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
let nR = 0; for (let c = 0; c < N; c++) if (land[c] > nR) nR = land[c]; const R = [0]; for (let v = 1; v <= nR; v++) R.push((v % 7 === 0 ? 1.25 : .82 + rnd() * .4));   // rayon d'expansion en cellules (8 par d)
const CAP = (+process.argv[4] || 9.8) * 8;   // portée maximale (cellules) depuis les terres de départ: au-delà, terre libre protégée par les barbares
const dist = new Float32Array(N).fill(1e9), heap = []; // tas binaire de [priorité, cellule]
const push = (p, c) => { heap.push([p, c]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = 2 * i + 1, b = a + 1, m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
for (let c = 0; c < N; c++) if (land[c] > 0) { dist[c] = 0; push(0, c); }
const noise = (x, y) => 1 + .55 * Math.sin(x * .021 + 1.3) * Math.sin(y * .017 + .4) + .35 * Math.sin((x + y) * .043) * Math.cos((x - y) * .031);
const owner = new Int8Array(land);
while (heap.length) { const [p, c] = pop(); if (p > dist[c] + 1e-6) continue; const v = owner[c], x = c % GW, y = (c / GW) | 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GW) continue; const n = ny * GW + nx; if (land[n] !== 0 || owner[n] !== 0) continue;
    const nd = p + noise(nx, ny) / R[v]; if (nd > CAP) continue; owner[n] = v; dist[n] = nd; push(nd, n); } }
// les cellules gagnées: land = propriétaire, prov = 0 (terre du royaume sans province)
const prov = unrle(st.prov); let gained = 0; for (let c = 0; c < N; c++) if (owner[c] > 0 && land[c] === 0) { land[c] = owner[c]; gained++; }
st.land = rle(land); st.prov = rle(prov); fs.writeFileSync(outF, JSON.stringify(st)); console.log('cellules gagnées', gained, '(≈', Math.round(gained / 64), 'd²)');
