// What a computer lord remembers, and how far he trusts the player (free-play games). The game keeps both, not the model: after each turn
// the board before and after are compared, and what matters to a lord is written in his chronicle, in words the model reads (lib/ai.js).
// Kept with the lord's plan and notes in the game's letter box, never sent to the client: mem = { chronicle, trust, wronged, struck, … }.
//   (memories are written in the past tense: how things stand now is a separate report, lib/situation.js)
//   chronicle  [{ turn, text, major, d }]   d = what it did to his trust. Major events stay for the whole game, minor ones five turns.
//   trust      0 to 100, from the character's own starting point; quiet turns bring it back toward that point, at the character's pace
//   wronged    { turn, why } | null: the player attacked him or broke a pact first. Only then may he claim the player's land (lib/bots.js).
//              It ends when his trust recovers (FORGIVEN) or a new pact is signed.
//   owes       { turn, text } | null: something grave happened and he has not written about it yet (lib/ai.js sees to it that he does)
//   watch      the player's armies are on his land without leave: his own take post, even under a pact
//   alarm      the last turn the player's armies were on his land or claimed it without leave: he raises armies and his sworn ally comes
//   wary       the player's armies besiege him or claim his land now: a pact no longer blinds him
// An attack = a claim on his land, or a threat to his castle: two armies close to it, or one that stays a second turn. An army that only
// crosses his land earns a warning.
'use strict';
const { realmName } = require('./names');
const pacts = require('./pacts');
const { QUIET } = require('./alliances');

const D = 34;
const NEAR = 4.5;                 // d from a castle: as in lib/bots.js (GUARD)
const FORGIVEN = 40;
const MINOR_TURNS = 5, MAX_MAJOR = 20;

// base = trust when the game opens; hurt = how hard a wrong hits; heal = trust regained in a quiet turn
const NATURE = {
  Sussex: { base: 50, hurt: 1, heal: 3 },
  Wiltshire: { base: 45, hurt: 0.8, heal: 4 },     // the Warlord expects blows and bears few grudges
  Hwicce: { base: 60, hurt: 1.3, heal: 1.5 },      // the Merchant trusts easily and forgives slowly
  Surrey: { base: 50, hurt: 0.7, heal: 4 },        // the Schemer would have done the same
};
const FALLBACK = NATURE.Sussex;
const natureOf = (name) => NATURE[name] || FALLBACK;

/** The live agreements between two realms on a turn: { list, passage, peace }. passage = `guest` may cross the land of `realm`. */
function pactsOf(agreements, realm, guest, turn) {
  const list = (agreements || []).filter((a) => ((a.a === realm && a.b === guest) || (a.a === guest && a.b === realm)) && a.broken == null && a.start <= turn && (a.end == null || turn <= a.end));   // through its last turn, as the player's scroll shows it (client/src/lib/offer.ts)
  return { list, passage: list.some((a) => pacts.grantsPassage(a, realm)), peace: list.some(pacts.isPeace) };
}
const pactWords = (a, nameOf) => pacts.all(a).map((p) => pacts.describe(p, a.third && nameOf(a.third))).join(' and ') || 'a payment';

/** Ground that changed hands: { 'from>to': d² } between realm indices (1 = first key), read from the two run-length grids. */
function shifts(before, after) {
  const out = {}; let i = 0, j = 0, ni = before[1], nj = after[1];
  while (i < before.length && j < after.length) {
    const n = Math.min(ni, nj), a = before[i], b = after[j];
    if (a !== b && a >= 0 && b >= 0) out[a + '>' + b] = (out[a + '>' + b] || 0) + n / 64;
    ni -= n; nj -= n;
    if (!ni) { i += 2; ni = before[i + 1]; }
    if (!nj) { j += 2; nj = after[j + 1]; }
  }
  return out;
}
function landIndex(rle, cells) {                    // the owner of each cell asked for, in one pass
  const want = cells.map((c, i) => [c, i]).sort((a, b) => a[0] - b[0]), out = cells.map(() => -1); let end = 0, k = 0;
  for (let i = 0; i < rle.length && k < want.length; i += 2) { end += rle[i + 1]; while (k < want.length && want[k][0] < end) { if (want[k][0] >= 0) out[want[k][1]] = rle[i]; k++; } }
  return out;
}

const fresh = (m, name) => { if (m.trust == null) m.trust = natureOf(name).base; m.chronicle = m.chronicle || []; return m; };

/** Write what the turn just closed did to each lord. `minds` = { realm: mem } (edited in place), before/after = the two states,
 *  `agreements` = the game's agreements. Returns the agreements broken this turn: [{ id, by }]. */
function record({ before, after, minds, guest, keys, BW, agreements = [], sworn = {} }) {
  const turn = before.turnNo, GW = BW * 8, broken = [], idx = (k) => keys.indexOf(k) + 1, dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) / D;
  const flow = shifts(before.land, after.land), cell = (d) => Math.floor(d.y / D * 8) * GW + Math.floor(d.x / D * 8);
  const lands = landIndex(after.land, after.discs.map(cell)), standsOn = {}; after.discs.forEach((d, i) => { standsOn[d.id] = lands[i]; });
  const were = landIndex(before.land, after.discs.map(cell)), stoodOn = {}; after.discs.forEach((d, i) => { stoodOn[d.id] = were[i]; });      // whose ground it was a turn ago
  const castleOf = (state, k) => state.structures.find((s) => (s.kind === 'castle' || s.kind === 'capital') && s.owner === k);
  // who answers for an army: its own realm, except when a lord lends it: then the banner it flies
  const actor = (d) => (d.owner === guest ? guest : d.flag || d.owner);
  const claimsOf = (state) => (state.claims || []).map((c) => { const d = state.discs.find((x) => x.id === c.armyId); return { id: c.id, by: d ? actor(d) : c.forColor, on: c.targetIdx > 0 ? keys[c.targetIdx - 1] : null }; });
  const had = claimsOf(before), now = claimsOf(after);
  const lordName = (k) => (k === guest ? 'the Baron of ' + realmName(after, k) : realmName(after, k));
  const cap = (s) => s[0].toUpperCase() + s.slice(1), sq = (n) => (n < 6 ? 'a strip' : n < 16 ? 'a good piece' : 'a large part');   // no figures: a lord does not count his fields in squares
  const armies = (n) => (n === 1 ? 'an army' : n + ' armies');

  for (const realm of Object.keys(minds)) {
    const name = realmName(before, realm), nat = natureOf(name), m = fresh(minds[realm], name), me = idx(realm), g = idx(guest), who = lordName(guest);
    let bad = false;
    const note = (text, major, d = 0) => { m.chronicle.push({ turn, text, major: !!major, d: Math.round(d) }); m.trust = Math.max(0, Math.min(100, m.trust + d)); };
    const hurt = (text, major, d) => { bad = true; note(text, major, -d * nat.hurt); };

    // the pacts first: one signed this turn wipes out an older wrong, and binds what follows
    const all = agreements.filter((a) => (a.a === realm && a.b === guest) || (a.a === guest && a.b === realm));
    for (const a of all) if (a.start === turn && a.broken == null) {
      note(`You and ${who} agreed on ${pactWords(a, lordName)}${a.end == null ? ', with no end date' : `, for ${count(a.end - a.start)} days`}.`, true, 8);
      if (pacts.isPeace(a)) { m.wronged = null; m.struck = null; m.alarm = null; }
    }
    const live = pactsOf(agreements, realm, guest, turn);
    /** `by` did `act` ('claim' or 'siege'): the agreements this breaks (lib/pacts.json, brokenBy). Returns whether his word was bound. */
    const breaks = (by, act) => { const hit = live.list.filter((a) => pacts.brokenBy(a, by, act)); for (const a of hit) if (!broken.some((b) => b.id === a.id)) broken.push({ id: a.id, by }); return hit.length > 0; };
    const grave = (text, first = false) => { m.owes = { turn, text, first: first || !!(m.owes && m.owes.turn === turn && m.owes.first) }; };      // first: cannot wait, however lately he wrote
    let faith = false;                                  // the Baron broke a pact this turn: said once, whatever he did
    const wrong = (act, text, d) => {
      const breach = breaks(guest, act), provoked = !breach && !m.wronged && m.struck != null && turn - m.struck <= 10;
      hurt(text + (breach ? ', in spite of your pact: he has broken his word' : provoked ? ', in answer to your own march on his land' : '') + '.', true, d * (provoked ? 0.4 : 1) + (breach && !faith ? 25 : 0));
      if (breach) faith = true;
      if (!provoked) grave(m.chronicle[m.chronicle.length - 1].text, breach || !m.wronged || act === 'siege');
      m.hit = turn;
      if (!provoked && !m.wronged) m.wronged = { turn, why: text };
      if (breach && m.plan && m.plan.friends) m.plan.friends = m.plan.friends.filter((k) => k !== guest);
    };

    // his castle and his land
    const castle = castleOf(after, realm), was = castleOf(before, realm);
    if (was) { const s = after.structures.find((x) => x.id === was.id); if (s && s.owner !== realm) { if (s.owner === guest) wrong('claim', `${cap(who)} took your castle`, 40); else note(`${cap(lordName(s.owner))} took your castle.`, true); } }
    m.foes = m.foes || {};
    for (const c of now) if (c.on === realm && c.by !== realm && !had.some((h) => h.id === c.id)) {
      if (c.by === guest) wrong('claim', `${cap(who)} began to claim your land`, 25);
      else { m.foes[c.by] = turn; note(`${cap(lordName(c.by))} began to claim your land.`, false); }
    }
    for (const k of keys) {
      if (k === realm) continue;
      const lost = flow[me + '>' + idx(k)] || 0, won = flow[idx(k) + '>' + me] || 0;
      const byClaim = had.some((h) => h.by === k && h.on === realm && !now.some((c) => c.id === h.id));
      if (lost >= 2 && k === guest && byClaim) wrong('claim', `${cap(who)} took ${sq(lost)} of your land`, 15);
      else if (lost >= 2) { if (byClaim) m.foes[k] = turn; note(`${cap(lordName(k))} gained ${sq(lost)} of your land.`, byClaim); }
      if (won >= 2) note(`You took ${sq(won)} of the land of ${lordName(k)}.`, true);
      for (const h of had) if (h.by === realm && h.on === k && won < 2 && !now.some((c) => c.id === h.id)) note(`Your claim on the land of ${lordName(k)} failed.`, false);
    }

    // armies lost: in a fight if an enemy stood close, otherwise sent home unpaid
    const there = new Set(after.discs.map((d) => d.name)), fell = (d, foe) => before.discs.concat(after.discs).some((f) => foe(f) && dist(f, d) < 4);
    for (const d of before.discs) if (!there.has(d.name)) {
      const byHim = (f) => actor(f) === guest && f.owner !== realm;
      if (d.owner === realm && fell(d, byHim)) { hurt(`One of your armies was destroyed fighting the men of ${who}.`, true, 8); grave(m.chronicle[m.chronicle.length - 1].text); }
      else if (d.owner === realm && fell(d, (f) => f.owner !== realm && f.owner !== sworn[realm])) note('One of your armies was destroyed in a fight.', true);
      else if (d.owner === realm) note('You sent an army home: your purse could not feed it.', false);
      else if (d.owner === guest && fell(d, (f) => f.owner === realm)) note(`Your men destroyed an army of ${who}.`, true);
    }

    // the Baron's armies: at the castle, on the land, or beside his own
    const his = after.discs.filter((d) => d.owner === guest), atCastle = castle ? his.filter((d) => dist(d, castle) < NEAR) : [];
    m.near = atCastle.length ? (m.near || 0) + 1 : 0;
    const siege = !live.passage && (atCastle.length >= 2 || m.near >= 2), claims = now.some((c) => c.by === guest && c.on === realm);
    if (siege && !m.sieged) wrong('siege', `${cap(who)} threatened your castle with ${armies(atCastle.length)}`, 20);
    else if (siege) { bad = true; note(`${cap(who)} kept ${armies(atCastle.length)} at your castle.`, false, -3 * nat.hurt); }
    else if (atCastle.length && !live.passage) hurt(`An army of ${who} came close to your castle, without your leave.`, false, 5);
    m.sieged = siege; m.wary = siege || claims || after.discs.some((d) => d.owner !== realm && d.owner !== guest && actor(d) === guest && standsOn[d.id] === me && castle && dist(d, castle) < NEAR);
    const onLand = his.filter((d) => standsOn[d.id] === me);
    m.watch = !live.passage && (onLand.length > 0 || atCastle.length > 0);
    if (m.watch || m.wary) m.alarm = turn;
    // he left: none of the armies that stood there remains, not even on ground he has just taken
    const here = new Set([...onLand, ...atCastle].map((d) => d.name)), gone = his.filter((d) => (m.here || []).includes(d.name));
    if (gone.length && !here.size && !live.passage && !his.some((d) => stoodOn[d.id] === me)) note(`${cap(who)} withdrew his men from your land.`, true);
    m.here = live.passage ? [] : [...here];
    if (onLand.length && !atCastle.length && !claims && !live.passage) {
      bad = true;
      if (m.crossed == null || turn - m.crossed >= 3) { hurt(`${cap(who)} ${m.crossed == null ? 'sent' : 'again had'} ${armies(onLand.length)} on${m.crossed == null ? 'to' : ''} your land without your leave.`, false, 4); if (m.crossed == null && !m.owes) grave(m.chronicle[m.chronicle.length - 1].text); m.crossed = turn; }
    }
    const foes = after.discs.filter((d) => d.owner !== guest && actor(d) !== guest && d.owner !== realm && (standsOn[d.id] === me || now.some((c) => c.on === realm && c.by === actor(d))));
    if (!claims && !siege && (m.helped == null || turn - m.helped >= 3) && foes.some((f) => his.some((d) => dist(d, f) < 1.3))) { note(`The men of ${who} stood against your enemies on your land.`, true, 10); if (!m.owes) grave(m.chronicle[m.chronicle.length - 1].text); m.helped = turn; }
    for (const c of now) if (c.by === guest && c.on && c.on !== realm && m.foes[c.on] != null && turn - m.foes[c.on] <= 8 && !had.some((h) => h.id === c.id)) note(`${cap(who)} struck at ${lordName(c.on)}, who had attacked you.`, true, 8);

    // his own doing: marching on the Baron's land, or claiming it, breaks a pact too
    const mine = after.discs.filter((d) => d.owner === realm && actor(d) === realm), marched = m.plan && m.plan.stance === 'attack' && m.plan.target === guest && mine.some((d) => standsOn[d.id] === g);
    const grabbed = now.some((c) => c.by === realm && c.on === guest && !had.some((h) => h.id === c.id));
    if (marched || grabbed) {
      if (!m.wronged && m.struck == null) note(`You marched on the land of ${who}.`, true);
      if (!m.wronged) m.struck = turn;
      if (!faith && breaks(realm, 'claim')) note(`You broke your pact with ${who}.`, true);
    } else if (m.struck != null && turn - m.struck > 10) m.struck = null;

    // money
    m.paid = m.paid || {};
    for (const p of (after.led && after.led.paid) || []) if (p.from === guest && p.to === realm && p.due > 0) {
      if (p.paid < p.due * 0.95) hurt(`${cap(who)} paid you only ${Math.round(p.paid)} of the ${p.due} écus he owed.`, true, 8);
      else if (!m.paid[p.id]) note(`${cap(who)} paid you ${p.due} écus, as agreed.`, true, Math.min(8, 2 + p.due / 10)); else m.trust = Math.min(100, m.trust + 1);
      m.paid[p.id] = 1;
    }
    for (const a of live.list) if (a.end === turn && !broken.some((b) => b.id === a.id)) note(`Your agreement with ${who} (${pactWords(a, lordName)}) ran its full term, and was kept.`, true, 6);

    // time: a quiet turn heals; a pact that holds builds trust
    if (!bad) { if (m.trust < nat.base) m.trust = Math.min(nat.base, m.trust + nat.heal); else if (live.peace) m.trust = Math.min(90, m.trust + 1); }
    if (m.wronged && m.wronged.turn < turn && !bad && m.trust >= FORGIVEN) { m.wronged = null; note(`You have let your quarrel with ${who} rest.`, true); }
    m.trust = Math.round(m.trust * 10) / 10;
    const major = m.chronicle.filter((e) => e.major).slice(-MAX_MAJOR);
    m.chronicle = m.chronicle.filter((e) => (e.major ? major.includes(e) : turn - e.turn < MINOR_TURNS));
  }
  // what the Baron does to one lord, the others hear of: his sworn ally above all
  for (const k of Object.keys(minds)) {
    if (minds[k].hit !== turn) continue;
    const said = [];
    for (const l of Object.keys(minds)) {
      if (l === k) continue;
      const m = minds[l], nat = natureOf(realmName(before, l)), who = lordName(guest), add = (text, d = 0) => { m.chronicle.push({ turn, text, major: true, d: Math.round(d) }); m.trust = Math.max(0, m.trust + d); };
      m.news = m.news || {}; const fresh = m.news[k] == null || turn - m.news[k] > 8; m.news[k] = turn;
      if (sworn[l] === k) {
        if (fresh) add(`${cap(who)} attacked ${lordName(k)}, to whom you are sworn.`, -15 * nat.hurt);
        const ends = pactsOf(agreements, l, guest, turn).list.filter((a) => pacts.isPeace(a) && !broken.some((b) => b.id === a.id));
        for (const a of ends) broken.push({ id: a.id, by: guest });
        if (ends.length) { add(`You ended your agreement with ${who} because he attacked ${lordName(k)}.`); m.owes = { turn, first: true, text: `He has attacked ${lordName(k)}, so your agreement with him is over and your men no longer serve him. Tell him so.` }; if (m.plan && m.plan.friends) m.plan.friends = m.plan.friends.filter((x) => x !== guest); }
      } else if (fresh) { add(`You heard that ${who} attacked ${lordName(k)}.`); if (!m.wronged && !m.offered) said.push(l); }
    }
    // the war is a chance for a lord who is not in it: one of them, once a game, offers his men for hire
    const seller = said.sort((a, b) => minds[b].trust - minds[a].trust)[0];
    if (seller) { minds[seller].offered = true; minds[seller].owes = { turn, first: true, text: `He is at war with ${lordName(k)}. Offer him your men: for ten écus, once, they will fly his banner and fight ${lordName(k)}, for as long as he likes. He must send you a proposal of offensive alliance against ${lordName(k)}, with the ten écus in it.` }; }
  }
  return broken;
}

const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n) => NUM[n] || String(n);
/** When, as a lord says it: a turn is a day. Something that happened in the turn just closed happened yesterday. */
const ago = (then, turn) => { const n = turn - then; return n <= 0 ? 'today' : n === 1 ? 'yesterday' : count(n) + ' days ago'; };
const left = (end, turn) => (end <= turn ? 'ends today' : end === turn + 1 ? 'ends tomorrow' : `ends in ${count(end - turn)} days`);
const cap1 = (t) => t[0].toUpperCase() + t.slice(1);
/** His memory and his mood, as the model reads them. */
function words(mem, name, guestName, agreements, realm, guest, turn, nameOf = (k) => k) {
  const m = fresh(Object.assign({}, mem), name), who = 'the Baron of ' + guestName, t = m.trust;
  const mood = t < 15 ? `You hold ${who} for an enemy` : t < FORGIVEN ? `You distrust ${who}` : t < 60 ? `You are cautious with ${who}: neither friend nor enemy yet` : t < 78 ? `You trust ${who}` : `You trust ${who} as a proven friend`;
  const moved = m.chronicle.filter((e) => (t < FORGIVEN ? e.d < 0 : t >= 60 ? e.d > 0 : false)).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  const live = pactsOf(agreements, realm, guest, turn).list;
  return [
    'WHAT HAPPENED BEFORE, from your chronicle (true, but past: armies have moved since):' + (m.chronicle.length ? '\n' + m.chronicle.map((e) => `- ${cap1(ago(e.turn, turn))}: ${e.text}`).join('\n') : ' nothing of note yet.'),
    `${mood}${moved ? `, above all because of what happened ${ago(moved.turn, turn)}: ${moved.text}` : '.'}`,
    'Agreements in force with him: ' + (live.length ? live.map((a) => pactWords(a, nameOf) + (a.end == null ? ' (no end date)' : ` (${left(a.end, turn)})`)).join('; ') : 'none') + '.',
    m.wronged ? `You have just cause against him, for what he did ${ago(m.wronged.turn, turn)}: if you attack him, your men will claim his land.` : 'You have no just cause against him: he has neither attacked you nor broken a pact first. Your men would march on his land if you attacked, but they would not claim any of it. Do not threaten to take his land.',
  ].join('\n');
}

/** What lib/bots.js needs to know of each lord. */
const mindsOf = (by, turn = 0) => { const o = {}; for (const k of Object.keys(by || {})) o[k] = { wronged: !!by[k].wronged, wary: !!by[k].wary, watch: !!by[k].watch, alarm: by[k].alarm != null && turn - by[k].alarm <= QUIET }; return o; };

module.exports = { landIndex, record, words, mindsOf, ago, left, count, pactsOf, shifts, NATURE, FORGIVEN };
