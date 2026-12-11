// Precomputes the board wall (distance to the sea, Float32 per grid cell) into data/wall.gz, so the first turn of a cold server does not build it (~2-4 s).
// The wall depends only on where the sea is. The engine checks a hash of the sea cells and builds the wall itself when it does not match, so a stale file is harmless.
//   node tools/bake_wall.js           (after any change to the sea of the map)
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { createEngine } = require('../lib/engine');
const A = (() => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'demo-state.json'), 'utf8')); return j.state || j; })();
const keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('').filter((k) => A.led.players[k]).join('');
const s = JSON.parse(JSON.stringify(A));
const E = createEngine({ keys, BW: 300, BH: 300, state: s }); E.load(s);
const t0 = Date.now(), w = E.wall();
const head = Buffer.alloc(4); head.writeUInt32LE(w.k >>> 0, 0);
const out = zlib.gzipSync(Buffer.concat([head, Buffer.from(w.d.buffer, w.d.byteOffset, w.d.byteLength)]), { level: 9 });
const file = path.join(__dirname, '..', 'data', 'wall.gz');
fs.writeFileSync(file, out);
console.log('wall built in', Date.now() - t0, 'ms; key', w.k, '->', file, (out.length / 1e6).toFixed(2), 'MB (raw', (w.d.byteLength / 1e6).toFixed(1), 'MB)');
