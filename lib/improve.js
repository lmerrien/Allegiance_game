// "Help me write": a short call to Claude Haiku that turns a player's few words into a courteous letter of a medieval lord. The key stays on the server
// (ANTHROPIC_API_KEY). The model may not add terms, numbers or promises: the words keep the meaning the player gave them.
'use strict';
const MODEL = process.env.IMPROVE_MODEL || 'claude-haiku-5-5', MAX_PER_TURN = 6, MAX_IN = 1200, TIMEOUT_MS = 15000;
const used = new Map();                                                  // `${seat}:${turn}` -> calls (per instance: a brake against runaway cost, not accounting)

const SYSTEM = `You help a player of a medieval diplomacy game write a letter from one lord to another. You receive the few words the player wrote and you rewrite them as a courteous, dignified letter of a medieval lord, in English.
Rules:
- Keep exactly the meaning and the intent of the player's words. A bare "no" becomes a polite, firm refusal; "yes" an acceptance; a threat stays a threat, in measured words. Never turn a refusal into an acceptance or the reverse.
- Add no facts, terms, numbers, dates, names, promises or demands that are not in the player's words or in the offer you are given. If the offer's terms are given, you may refer to them in general words only.
- Begin with "My lord of <recipient>," and end with a closing line such as "I remain, my lord, your faithful servant," followed by the sender's name on its own line.
- Three to six sentences between the greeting and the closing at most, longer only if the player wrote a lot. No title line, no quotation marks, no commentary: output the letter only.
- Refer to the realms only by the names you are given. Do not mention being an AI.`;

const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);

async function improve({ seat, turn, text, toName, fromName, re, forOffer }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { status: 503, error: 'The scribe is not available.' };
  const k = seat + ':' + turn, n = used.get(k) || 0;
  if (n >= MAX_PER_TURN) return { status: 429, error: 'The scribe is tired for this turn.' };
  used.set(k, n + 1); if (used.size > 2000) used.delete(used.keys().next().value);
  const body = clean(text, MAX_IN).trim(); if (!body) return { status: 400, error: 'Nothing to improve.' };
  let user = `Recipient: ${clean(toName, 60)}\nSender: ${clean(fromName, 60)}\n`;
  if (re) user += `\nThe letter being answered (subject: ${clean(re.title, 100)}):\n${clean(re.text, 800)}\n` + (re.offer ? `Terms of the offer, as recorded: ${clean(JSON.stringify({ they_give: re.offer.give, they_ask: re.offer.ask }), 400)}\n` : '');
  if (forOffer) user += `\nThis letter goes with a formal proposal whose terms are shown to the recipient separately. Do not list, repeat or summarise any terms, pacts, amounts or durations: only embellish the player's own wording, as a courteous covering letter.\n`;
  user += `\nThe player's words:\n${body}`;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch((process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '') + '/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 600, system: SYSTEM, messages: [{ role: 'user', content: user }] }),
    });
    if (!r.ok) { console.error('improve: API', r.status); return { status: 502, error: 'The scribe could not be reached.' }; }
    const j = await r.json(), out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    if (!out) return { status: 502, error: 'The scribe wrote nothing.' };
    return { text: out.slice(0, 2000) };
  } catch (e) { console.error('improve:', e.name); return { status: 502, error: 'The scribe could not be reached.' }; }
  finally { clearTimeout(timer); }
}

module.exports = { improve };
