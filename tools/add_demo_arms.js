// Armoiries des titres et armoiries portées (doc 43) dans l'état de démo: passe le led par le moteur, qui les complète (fixArms).
// La première baronnie de chaque royaume garde les armoiries du royaume (son rang); les autres titres prennent les premières libres.
// usage: node tools/add_demo_arms.js [entrée=data/demo-state.json] [sortie=entrée]
'use strict';
const fs = require('fs'), path = require('path'), { createEngine } = require('../lib/engine');
const ROOT = path.join(__dirname, '..'), IN = process.argv[2] || path.join(ROOT, 'data', 'demo-state.json'), OUT = process.argv[3] || IN;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const WORLD = ['world-v8-300.json', 'world-v6.json'].map(f => path.join(ROOT, 'data', f)).find(f => fs.existsSync(f)), geo = JSON.parse(fs.readFileSync(WORLD, 'utf8'));
const st = JSON.parse(fs.readFileSync(IN, 'utf8')), keys = ALPHA.split('').filter(k => k in st.led.players).join('');   // même ordre que keysOf() du serveur
const E = createEngine({ keys, BW: geo.size[0], BH: geo.size[1], state: st }); E.load(JSON.parse(JSON.stringify(st)));
st.led = E.dump().led;
fs.writeFileSync(OUT, JSON.stringify(st));
const T = st.led.titles, n = Object.keys(T).filter(k => T[k].arms != null).length;
console.log('titres armoriés', n, '/', Object.keys(T).length, '·', ['U', 'V'].map(k => k + ' porte ' + (T[st.led.players[k].bear] || { name: '—' }).name + ' (' + (T[st.led.players[k].bear] || {}).arms + ')').join(' · '));
