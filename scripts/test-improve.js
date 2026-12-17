// "Help me write" through the router, with the Anthropic API replaced by a stub (run: node scripts/test-improve.js).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-')); process.env.ADMIN_KEY = 'k'; process.env.PROFILE = 'test'; process.env.GAME_ID = 'test-imp';
const { route } = require('../lib/router');
const call = (method, pathname, body, query) => route({ method, pathname, body: body || {}, query: query || {}, headers: { 'x-admin-key': 'k' } });
(async () => {
  const made = await call('POST', '/api/admin/new', {}); const tok = made.body.tokens || made.body, [A, B] = Object.keys(tok).filter((k) => typeof tok[k] === 'string');
  const req = { seat: A, token: tok[A], text: 'no', toName: 'Wiltshire', fromName: 'Essex' };
  let r = await call('POST', '/api/letters/improve', req); assert.equal(r.code, 503);                      // no key: the client falls back to the plain rules
  process.env.ANTHROPIC_API_KEY = 'x'; let seen;
  global.fetch = async (url, o) => { seen = JSON.parse(o.body); return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'My lord of Wiltshire, we decline.' }] }) }; };
  r = await call('POST', '/api/letters/improve', req); assert.equal(r.code, 200); assert(r.body.text.startsWith('My lord'));
  assert(seen.messages[0].content.includes('The player\'s words:\nno') && seen.model);
  global.fetch = async () => ({ ok: false, status: 500 }); r = await call('POST', '/api/letters/improve', req); assert.equal(r.code, 502);
  for (let i = 0; i < 6; i++) r = await call('POST', '/api/letters/improve', req); assert.equal(r.code, 429);
  assert.equal((await call('POST', '/api/letters/improve', Object.assign({}, req, { token: 'bad' }))).code, 403);
  console.log('improve: all checks passed'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
