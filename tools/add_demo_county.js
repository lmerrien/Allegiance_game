// Donne un second titre au château de V dans la démo: un comté siégeant à Hastings, auquel la baronnie de Hastings fait rapport.
// Sert à essayer le cas de deux titres dans un même château (deux jetons, choix du titre à offrir).
// Le comté n'a qu'un vassal: état possible selon B §1 (la condition n'est vérifiée qu'à la fondation).
// usage: node tools/add_demo_county.js [siège=V] [entrée=data/demo-state.json] [sortie=entrée]
'use strict';
const fs = require('fs'), path = require('path');
const SEAT = process.argv[2] || 'V', IN = process.argv[3] || path.join(__dirname, '..', 'data', 'demo-state.json'), OUT = process.argv[4] || IN;
const st = JSON.parse(fs.readFileSync(IN, 'utf8')), T = st.led.titles;
const hashStr = (x) => { let h = 5381; const t = String(x); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return Math.abs(h); };
const NSYMS = 15;   // longueur de SYMS dans vendor/sandbox2.html; symFor(k) = hashStr('sym'+k) % SYMS.length

const baron = Object.keys(T).find((k) => T[k].holder === SEAT && T[k].rank === 0);
if (!baron) throw new Error('pas de baronnie pour ' + SEAT);
const seat = T[baron].seat, castle = st.structures.find((b) => b.id === seat);
if (Object.keys(T).some((k) => T[k].seat === seat && T[k].rank > 0)) { console.log('déjà fait: un titre de rang 1+ siège à', castle.name); process.exit(0); }
const tid = String(Math.max(...Object.keys(T).map(Number)) + 1);
T[tid] = { rank: 1, kind: 'Count', name: 'Count of ' + castle.name, holder: SEAT, seat, parent: null, province: null, sym: hashStr('sym' + tid) % NSYMS };
T[baron].parent = Number(tid);
fs.writeFileSync(OUT, JSON.stringify(st));
console.log(castle.name + ':', T[tid].name, '(titre ' + tid + ') au-dessus de', T[baron].name);
