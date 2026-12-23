// Logique de l'API, indépendante du transport (utilisée par server.js en local et par api/index.js sur Vercel).
// route({method, pathname, query, body, headers}) -> {code, body}. Sans état entre requêtes (sauf le drapeau de résolution, par instance et par partie).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { buildWorld } = require('./world'), { makeStore } = require('./store'), letters = require('./letters'), agreements = require('./agreements'), scenario = require('./scenario'), bots = require('./bots'), ai = require('./ai'), goal = require('./goal');
const economy = require('./economy');
const { pickProfile, freeProfile, publicProfile, ORDER_FEATURE, ACT_FEATURE } = require('./profiles'), { realmName, renameLike } = require('./names');

const ROOT = path.join(__dirname, '..');
const PROFILE = pickProfile();                                          // demo | test | game (lib/profiles.js)
const GAME_ID = PROFILE.game, TURN_HOURS = +process.env.TURN_HOURS || 0;
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
let ADMIN_KEY = process.env.ADMIN_KEY;
if (!ADMIN_KEY) { ADMIN_KEY = crypto.randomBytes(12).toString('hex'); console.log("ADMIN_KEY (temporaire, définis-la en variable d'environnement):", ADMIN_KEY); }
const WORLD_FILE = ['world-v8-300.json', 'world-v6.json'].map(f => path.join(ROOT, 'data', f)).find(f => fs.existsSync(f));   // carte v8 (300 × 300 d) si présente, sinon v6
const geo = JSON.parse(fs.readFileSync(WORLD_FILE, 'utf8'));
const templates = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'player-templates.json'), 'utf8'));
const store = makeStore();
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const keysOf = state => ALPHA.split('').filter(k => k in state.led.players).join('');   // jsonb ne conserve pas l'ordre des clés
const deadlineFromNow = () => TURN_HOURS ? new Date(Date.now() + TURN_HOURS * 3600e3).toISOString() : null;
// --- Free play: besides the deployment's one game, each visitor may hold a private one. A request names it with ?g=free-…; the whole
// request then works on that game (its seats, orders and state) with the free-play profile. Without g, nothing changes.
const context = new AsyncLocalStorage();
const FREE_ID = /^free-[0-9a-f]{20}$/;
const gameId = () => (context.getStore() || {}).id || GAME_ID;
const prof = () => (context.getStore() || {}).profile || PROFILE;
const resolvingGames = new Set();                                       // per instance, like before, but one flag per game
const resolving = () => resolvingGames.has(gameId());
const planningGames = new Set();                                        // free play: the turn is closing and the model is choosing its plan
// --- Mode démo (profils demo et test): une partie « en cours » préparée, des sièges jouables, les autres joués au hasard à chaque clôture ---
const DEMO = PROFILE.name !== 'game', DEMO_SEATS = (PROFILE.seats || 'UV').split(''), DEMO_SEAT = process.env.DEMO_SEAT || DEMO_SEATS[0];
const DEMO_FILE = [PROFILE.state, 'demo-state.json'].filter(Boolean).map(f => path.join(ROOT, 'data', f)).find(f => fs.existsSync(f)) || path.join(ROOT, 'data', 'demo-state.json');
const featureOn = f => prof().features[f] !== false;
const offWhy = f => `« ${f} » n'est pas ouvert dans ce profil (${prof().name})`;
// Scripted demo (lib/scenario.js): the profile names a script.
const SCRIPT = DEMO && scenario.has(PROFILE.script) ? PROFILE.script : null;
let startState = null;                                                  // the demo's starting file: which land was whose when the story began
const demoStart = () => { if (!startState) { const j = JSON.parse(fs.readFileSync(DEMO_FILE, 'utf8')); startState = j.state || j; } return startState; };


const ok = (body, code = 200) => ({ code, body });
const err = (code, error, extra) => ({ code, body: Object.assign({ error }, extra) });

async function seatOk(seat, token) { if (!seat || !token) return false; const seats = await store.getSeats(gameId()); return !!(seats[seat] && seats[seat].token_hash === sha(token)); }

async function newGame(nRealm) {
  const { createEngine } = require('./engine');                       // chargé à la demande: les routes légères n'y touchent pas
  const w = buildWorld(geo, nRealm, templates), E = createEngine({ keys: w.KEYS, BW: w.BW, BH: w.BH, state: w.INIT });
  const tokens = {}, seats = {};
  w.KEYS.split('').forEach(k => { tokens[k] = crypto.randomBytes(12).toString('hex'); seats[k] = { token_hash: sha(tokens[k]), name: null }; });
  await store.clearOrders(gameId());                                    // une nouvelle partie repart sans ordres (ils sont rangés par numéro de tour)
  await store.putGame({ id: gameId(), turn: 1, state: E.dump(), report: [], deadline: deadlineFromNow() });
  await store.putSeats(gameId(), seats);
  if (featureOn('letters')) await letters.clear(store, gameId());
  if (featureOn('agreements')) await agreements.clear(store, gameId());
  return tokens;
}

async function resolveTurn(extra) {
  const id = gameId();
  if (resolving()) throw new Error('déjà en cours');
  resolvingGames.add(id); const t0 = Date.now();
  try {
    const game = await store.getGame(gameId()); if (!game) throw new Error('pas de partie');
    const { createEngine } = require('./engine'), turn = game.turn, all = await store.getOrders(gameId(), turn), log = [];
    const fast = !!prof().fastTurn && process.env.FAST_TURN !== '0';           // the demo skips the whole-map land passes when the land is as they left it (lib/engine.js)
    const E = createEngine({ keys: keysOf(game.state), BW: geo.size[0], BH: geo.size[1], state: game.state, fast }); E.load(game.state); if (fast) E.setFix(game.state.fix);
    for (const seat of Array.from(new Set(Object.keys(all).concat(Object.keys(extra || {})))).sort()) for (const o of (all[seat] || []).concat((extra && extra[seat]) || [])) { const r = E.apply(seat, o); if (r !== 'ok') log.push(`${seat} ${o.op} ${o.army || o.building || ''}: ${r}`); }
    if (featureOn('agreements')) E.setDeals(await agreements.dealsFor(store, gameId(), turn));       // écus agreed between realms, settled at the close
    const newTurn = E.turn(); E.setDeals(null); const state = E.dump(); if (fast) state.fix = E.fix();
    if (game.state.script) state.script = scenario.advance(game.state, state, demoStart(), keysOf(game.state), geo.size[0]);   // the story's next step
    // Where every army stood when the turn began: the clients replay the march from here (hourglass sheet, "Replay the last turn").
    const from = {}; for (const d of game.state.discs) from[d.id] = [d.x, d.y];
    state.replay = { turn, from };
    const swapped = await store.updateGameIfTurn(gameId(), turn, { turn: newTurn, state, report: E.report(), deadline: deadlineFromNow() });
    if (!swapped) throw new Error('le tour a déjà été résolu par une autre requête');
    const lt = state.script && game.state.script && state.script.phase !== game.state.script.phase && scenario.letterFor(state.script.phase);
    if (lt) await letters.send(store, gameId(), Object.assign({}, lt, { turn: newTurn }));          // the story's letter for the phase it has just entered
    console.log(`tour ${turn} résolu en ${Date.now() - t0} ms; ordres rejetés: ${log.length}`);
    return { turn: newTurn, rejected: log, ms: Date.now() - t0 };
  } finally { resolvingGames.delete(id); }
}

async function loadDemo() {
  if (!fs.existsSync(DEMO_FILE)) throw new Error('data/demo-state.json manquant (node tools/gen_demo_state.js)');
  const j = JSON.parse(fs.readFileSync(DEMO_FILE, 'utf8')), turn = j.turn || j.__turn || 1, state = j.state || j; delete state.__turn;
  if (prof().script && SCRIPT) scenario.init(SCRIPT, state);                            // the scripted demo starts its story (and places its armies)
  if (context.getStore()) bots.thin(state, { humans: prof().seats.split(''), seed: gameId() });   // free play: every neighbour of the guest starts with four armies
  const seats = {}; keysOf(state).split('').forEach(k => { seats[k] = { token_hash: sha(crypto.randomBytes(12).toString('hex')), name: null }; });
  await store.clearOrders(gameId());                                    // sinon les ordres d'un essai précédent reviennent quand son numéro de tour est de nouveau atteint
  await store.putGame({ id: gameId(), turn, state, report: [], deadline: null }); await store.putSeats(gameId(), seats);
  if (featureOn('letters')) await letters.clear(store, gameId());
  if (context.getStore()) await goal.start(store, gameId(), state, keysOf(state), prof().seats[0]);   // free play: today's territory is the baseline of the goal
  if (context.getStore() && featureOn('letters')) await ai.opening(store, gameId(), prof().seats[0], state, keysOf(state), turn);   // free play: Sussex opens the talks, in its own words
  if (featureOn('agreements')) await agreements.clear(store, gameId());
  return turn;
}
/** A new private game: the demo's starting position, no script. The link (g + token) is what brings the player back to it. */
const FREE_DAILY_GAMES = +process.env.FREE_DAILY_GAMES || 200;       // new private games a day, all visitors together: a public link must not fill the database
async function freeAllowance() {
  const day = new Date().toISOString().slice(0, 10), id = 'free.usage';
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await store.getGame(id);
    if (!r) { await store.putGame({ id, turn: 1, state: { day, n: 1 }, report: [], deadline: null }); return true; }
    const n = r.state.day === day ? r.state.n : 0;
    if (n >= FREE_DAILY_GAMES) return false;
    if (await store.updateGameIfTurn(id, r.turn, { turn: r.turn + 1, state: { day, n: n + 1 } })) return true;
  }
  return false;
}
async function newFreeGame() {
  const id = 'free-' + crypto.randomBytes(10).toString('hex');
  return context.run({ id, profile: freeProfile(PROFILE, ai.enabled()) }, async () => {
    const turn = await loadDemo(), seat = prof().seats[0];
    return { g: id, seat, token: await demoToken(seat), turn };
  });
}
// Sièges jouables de la démo: deux royaumes voisins (U et V), pour tester à deux joueurs (un téléphone chacun). Un jeton neuf par entrée; l'autre siège garde le sien.
const demoSeatOf = s => DEMO_SEATS.includes(s) ? s : DEMO_SEAT;
async function demoToken(seat) { const t = crypto.randomBytes(12).toString('hex'); await store.putSeats(gameId(), { [demoSeatOf(seat)]: { token_hash: sha(t), name: 'démo' } }); return t; }
async function demoTokenOk(token) { for (const s of DEMO_SEATS) if (await seatOk(s, token)) return true; return false; }
// ordres au hasard pour tous les sièges sauf celui de la démo: la plupart des armées font un petit pas (≤ 2,5 d) autour de leur position
async function randomOrders(state, mine) {
  const { D } = require('./world'), out = state.script ? scenario.orders(state, mine) : {}; let n = 0;   // the script's realms play their part; nobody wanders into the scene
  for (const d of state.discs) { if (DEMO_SEATS.includes(d.owner) || (state.script && scenario.quietArmy(state, d)) || Math.random() > .75) continue;
    const a = Math.random() * 6.283, r = .8 + Math.random() * 1.7; (out[d.owner] = out[d.owner] || []).push({ op: 'move', army: d.name, x: d.x / D + Math.cos(a) * r, y: d.y / D + Math.sin(a) * r }); n++; }
  return out;
}

// Un moteur réutilisé pour les requêtes /api/avail (le construire coûte ~2 s; le recharger avec l'état, une fraction). Synchrone, donc sans risque d'entrelacement.
let availE = null, availKeys = null;
function availEngine(keys, state) {
  if (!availE || availKeys !== keys) { const { createEngine } = require('./engine'); availE = createEngine({ keys, BW: geo.size[0], BH: geo.size[1], state }); availKeys = keys; }
  return availE;
}


// --- Actes (effet immédiat, hors résolution de tour). Premier acte: « lower » (baisser une bannière).
// Qui peut baisser: le joueur de l'armée, ou le joueur dont la bannière est portée. Nul autre. Une armée levée garde la bannière de son seigneur.
function lowerCheck(seat, d) {
  if (!d || !d.alive && d.alive !== undefined) return { ok: false, why: 'No such army.' };
  if (d.levy) return { ok: false, why: 'A levied army keeps its lord’s banner.' };
  if (!d.flag || d.flag === d.owner) return { ok: false, why: 'This army flies no foreign banner.' };
  if (seat !== d.owner && seat !== d.flag) return { ok: false, why: 'Only the army’s player or the banner’s owner may lower it.' };
  return { ok: true, as: seat === d.owner ? 'army' : 'banner' };
}
let actChain = Promise.resolve();                                        // les actes d'une même instance passent l'un après l'autre (lecture-modification-écriture)
const serial = fn => { const r = actChain.then(fn, fn); actChain = r.catch(() => {}); return r; };
async function actLower(seat, armyName) {
  const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
  const d = g.state.discs.find(x => x.name === armyName), c = lowerCheck(seat, d); if (!c.ok) return err(409, c.why);
  const was = d.flag; d.flag = null;
  if (seat === d.owner) d.flagOrder = null;                              // l'armée n'attend plus de changement de bannière
  const other = seat === d.owner ? was : d.owner;                        // l'autre partie: avertie
  const notices = (g.state.notices || []).concat([{ kind: 'lower', turn: g.turn, army: d.name, to: other, by: seat, banner: was, owner: d.owner, at: new Date().toISOString() }]);
  g.state.notices = notices.slice(-200);                                 // effacés à la résolution (dumpGame ne les reprend pas)
  if (!(await store.updateGameIfTurn(gameId(), g.turn, { state: g.state }))) return err(409, 'tour périmé');
  if (seat === d.owner) {                                                // retire aussi l'ordre de bannière en attente de cette armée
    const all = await store.getOrders(gameId(), g.turn), mine = all[seat] || [], kept = mine.filter(o => !(o.op === 'flag' && o.army === d.name));
    if (kept.length !== mine.length) await store.putOrders(gameId(), g.turn, seat, kept);
  }
  return ok({ ok: true, army: d.name, shown: d.owner, was, notified: other });
}

// Withdraw a claim that began in an earlier turn (immediate, like Lower): the army is the player's own, the claim ends, the ground stays as it is.
async function actUnclaim(seat, armyName) {
  const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
  const d = g.state.discs.find(x => x.name === armyName); if (!d || d.owner !== seat) return err(409, 'This is not your army.');
  const claims = g.state.claims || [], cl = claims.find(c => c.armyId === d.id); if (!cl) return err(409, 'This army holds no claim.');
  g.state.claims = claims.filter(c => c !== cl);
  if (g.state.led && g.state.led.claim_prov) delete g.state.led.claim_prov[d.name];
  if (!(await store.updateGameIfTurn(gameId(), g.turn, { state: g.state }))) return err(409, 'tour périmé');
  const all = await store.getOrders(gameId(), g.turn), mine = all[seat] || [], kept = mine.filter(o => !(o.op === 'claim' && o.army === d.name));   // a claim order of this turn for the same army goes too
  if (kept.length !== mine.length) await store.putOrders(gameId(), g.turn, seat, kept);
  return ok({ ok: true, army: d.name, turns: cl.turns || 0 });
}

// --- Le serment (pledge, B §3): envoyer, retirer, accepter. Les règles sont celles du moteur; un serment en attente n'est connu que des deux parties.
const PRIVATE_LINE = /^\S (pledges|withdraws the pledge of) /;
const publicLines = lines => (lines || []).filter(l => !PRIVATE_LINE.test(l));
function publicState(state) {
  const { notices, led, reports, ...rest } = state, { pledges, pledgeSeq, acts, paid, ...pubLed } = led;
  return Object.assign(rest, { led: Object.assign(pubLed, { acts: publicLines(acts) }), reports: (reports || []).map(r => Object.assign({}, r, { lines: publicLines(r.lines) })) });
}
const livePledges = (led, seat) => (led.pledges || []).filter(p => (p.from === seat || p.to === seat) && led.titles[p.tid] && led.titles[p.tid].holder === p.from);

async function actPledge(seat, body) {
  const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
  const E = availEngine(keysOf(g.state), g.state); E.load(JSON.parse(JSON.stringify(g.state)));   // copie: le moteur modifie ce qu'il charge
  const led = g.state.led, before = (led.pledges || []).find(p => p.id === +body.id);
  const tid = body.act === 'pledge' ? String(body.title) : before && before.tid, title = led.titles[tid];
  const oldLiege = title && title.parent != null && led.titles[title.parent] ? led.titles[title.parent].holder : null;
  const why = body.act === 'pledge' ? E.pledge(seat, tid, String(body.to)) : body.act === 'withdraw' ? E.withdraw(seat, body.id) : E.accept(seat, body.id, body.target);
  if (why) return err(409, why);
  const after = E.dump();
  g.state.led = after.led;
  const byId = new Map(after.discs.map(d => [d.id, d]));                 // une levée gardée par l'ancien suzerain change des armées de mains
  g.state.discs.forEach(d => { const n = byId.get(d.id); if (n) for (const k of ['owner', 'flag', 'flagOrder', 'levy', 'levyReq', 'acq']) d[k] = n[k]; });
  const note = (kind, to) => ({ kind, turn: g.turn, to, by: seat, title: title.name, at: new Date().toISOString() });
  const add = body.act === 'pledge' ? [note('pledge', String(body.to))] : body.act === 'withdraw' ? [note('withdraw', before.to)]
    : [note('accept', before.from)].concat(oldLiege && oldLiege !== seat && oldLiege !== before.from ? [Object.assign(note('left', oldLiege), { by: before.from })] : []);
  g.state.notices = (g.state.notices || []).concat(add).slice(-200);
  if (!(await store.updateGameIfTurn(gameId(), g.turn, { state: g.state }))) return err(409, 'tour périmé');
  return ok({ ok: true, pledges: livePledges(g.state.led, seat) });
}

// Point touché pour choisir le sol d'un claim (en d), arrondi au centième.
function cleanAt(p) {
  if (!Array.isArray(p)) return undefined;
  const q = [Math.round(+p[0] * 100) / 100, Math.round(+p[1] * 100) / 100]; return q.every(Number.isFinite) ? q : undefined;
}

async function route(req) {
  const g = (req.query || {}).g;
  if (!g) return handle(req);
  if (!(DEMO && PROFILE.freePlay && FREE_ID.test(g))) return err(404, 'pas de partie');
  return context.run({ id: g, profile: freeProfile(PROFILE, ai.enabled()) }, async () => (await store.getGameMeta(g)) ? handle(req) : err(404, 'pas de partie'));
}

async function handle({ method, pathname: p, query = {}, body = {}, headers = {} }) {
  const isAdmin = !context.getStore() && (headers['x-admin-key'] || '') === ADMIN_KEY;
  if (p === '/api/meta') { const g = await store.getGameMeta(gameId()); return ok({ game: gameId(), exists: !!g, turn: g && g.turn, deadline: g && g.deadline, resolving: resolving(), realms: g ? g.keys : '' }); }
  if (p === '/api/profile') return ok(publicProfile(prof()));          // ce que ce déploiement montre: écran-titre, zoom, puces, accessoires
  if (p === '/api/world') return ok(geo);
  if (p === '/api/state') { const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie'); const out = { turn: g.turn, deadline: g.deadline, report: publicLines(g.report), state: publicState(g.state) }; if (context.getStore()) out.goal = await goal.read(store, gameId(), g.state, keysOf(g.state), prof().seats[0]); return ok(out); }   // avis et serments en attente sont privés (/api/notices, /api/pledges)
  if (p === '/api/orders' && method === 'GET') {
    if (!(await seatOk(query.seat, query.token))) return err(403, 'jeton invalide');
    const g = await store.getGameMeta(gameId()); if (!g) return err(404, 'pas de partie');
    const all = await store.getOrders(gameId(), g.turn); return ok({ turn: g.turn, orders: all[query.seat] || [] });
  }
  if (p === '/api/orders' && method === 'POST') {
    const g = await store.getGameMeta(gameId()); if (!g) return err(404, 'pas de partie');
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    if (resolving()) return err(503, 'tour en cours de résolution, réessaie dans quelques secondes');
    if (body.turn != null && body.turn !== g.turn) return err(409, 'tour périmé', { turn: g.turn });
    if (!Array.isArray(body.orders) || body.orders.length > 300) return err(400, 'orders: tableau de 300 max');
    const shut = body.orders.map(o => o && ORDER_FEATURE[o.op]).find(f => f && !featureOn(f)); if (shut) return err(403, offWhy(shut));
    const clean = body.orders.map(o => ({ op: String(o.op), army: o.army && String(o.army), building: o.building, x: o.x, y: o.y, r: o.r, kind: o.kind && String(o.kind), color: o.color, on: o.on, at: cleanAt(o.at) }));
    await store.putOrders(gameId(), g.turn, body.seat, clean); return ok({ ok: true, turn: g.turn, count: clean.length });
  }
  if (p === '/api/act' && method === 'POST') {                          // actes immédiats (pas des ordres): { seat, token, act:'lower', army }
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    if (resolving()) return err(503, 'tour en cours de résolution, réessaie dans quelques secondes');
    const fa = ACT_FEATURE[body.act]; if (fa && !featureOn(fa)) return err(403, offWhy(fa));
    if (body.act === 'lower') return serial(() => actLower(body.seat, String(body.army)));
    if (body.act === 'unclaim') return serial(() => actUnclaim(body.seat, String(body.army)));
    if (['pledge', 'withdraw', 'accept'].includes(body.act)) return serial(() => actPledge(body.seat, body));
    return err(400, 'acte inconnu');
  }
  if (p === '/api/pledges' && method === 'GET') {                       // serments en attente, envoyés ou reçus par ce siège
    if (!(await seatOk(query.seat, query.token))) return err(403, 'jeton invalide');
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    return ok({ turn: g.turn, pledges: livePledges(g.state.led, query.seat) });
  }
  if (p === '/api/letters' || p === '/api/letters/read' || p === '/api/letters/improve') {              // private letters between players, sent at once
    if (!featureOn('letters')) return err(403, offWhy('letters'));
    const who = method === 'GET' ? query : body;
    if (!(await seatOk(who.seat, who.token))) return err(403, 'jeton invalide');
    if (p === '/api/letters' && method === 'GET') return ok({ letters: await letters.list(store, gameId(), who.seat) });
    if (method !== 'POST') return err(405, 'méthode');
    if (p === '/api/letters/improve') {                                  // "Help me write": the player's words, rewritten as a courteous letter (lib/improve.js)
      const g = await store.getGameMeta(gameId()); if (!g) return err(404, 'pas de partie');
      let re = null; if (body.re != null) re = (await letters.list(store, gameId(), who.seat)).find(l => l.id === +body.re && l.to === who.seat) || null;
      const r = await require('./improve').improve({ seat: who.seat, turn: g.turn, text: body.text, toName: body.toName, fromName: body.fromName, re, forOffer: !!body.forOffer });
      return r.error ? err(r.status, r.error) : ok({ text: r.text });
    }
    if (p === '/api/letters/read') return (await serial(() => letters.markRead(store, gameId(), who.seat, +body.id))).ok ? ok({ ok: true }) : err(409, 'Try again.');
    const g = await store.getGameMeta(gameId()); if (!g) return err(404, 'pas de partie');
    const to = String(body.to), title = String(body.title || '').replace(/\s+/g, ' ').trim(), text = String(body.text || '').trim();
    if (to.length !== 1 || to === who.seat || !g.keys.includes(to)) return err(400, 'No such player.');
    if (context.getStore() && !(await ai.isLord(store, gameId(), to, prof().seats[0]))) return err(400, 'Only the lords around you answer letters in this game.');
    if (!title) return err(400, 'The message needs a title.');
    if (title.length > letters.MAX_TITLE) return err(400, `A title holds ${letters.MAX_TITLE} characters at most.`);
    if (!text) return err(400, 'The message is empty.');
    if (text.length > letters.MAX_TEXT) return err(400, `A message holds ${letters.MAX_TEXT} characters at most.`);
    let offer;                                                           // an offer: a letter that carries terms (profile feature `agreements`)
    if (body.offer != null) {
      if (!featureOn('agreements')) return err(403, offWhy('agreements'));
      const c = agreements.cleanOffer(body.offer, { from: who.seat, to, keys: g.keys, turn: g.turn, money: featureOn('agreementMoney') });
      if (c.error) return err(400, c.error);
      offer = c.offer;
    }
    const r = await serial(() => letters.send(store, gameId(), { from: who.seat, to, title, text, turn: g.turn, offer }));
    if (r.ok && prof().script) await serial(async () => {                       // a scripted story may be waiting for this letter: its answer comes at once
      const g2 = await store.getGame(gameId()), ns = g2 && g2.state.script && scenario.onLetter(g2.state, who.seat, to); if (!ns) return;
      g2.state.script = ns; if (await store.updateGameIfTurn(gameId(), g2.turn, { state: g2.state })) await letters.send(store, gameId(), Object.assign({ from: to, to: who.seat, turn: g2.turn }, scenario.reply()));
    });
    return r.ok ? ok({ ok: true, letters: await letters.list(store, gameId(), who.seat) }) : err(409, 'The message did not leave. Try again.');
  }
  if (p === '/api/ai/answer' && method === 'POST') {                  // free play: the model that plays Sussex answers the player's letters
    if (!context.getStore() || !featureOn('letters')) return err(403, offWhy('letters'));
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    const g = await store.getGame(gameId());
    return ok({ answered: await ai.answer(store, gameId(), body.seat, g.state, keysOf(g.state)) });
  }
  if (p === '/api/agreements' && method === 'GET') {                    // the agreements this seat is a party to
    if (!featureOn('agreements')) return err(403, offWhy('agreements'));
    if (!(await seatOk(query.seat, query.token))) return err(403, 'jeton invalide');
    return ok({ agreements: await agreements.list(store, gameId(), query.seat) });
  }
  if (p === '/api/offers/accept' && method === 'POST') {                // sign an offer as it stands: the agreement is made, whatever the sender holds
    if (!featureOn('agreements')) return err(403, offWhy('agreements'));
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    if (resolving()) return err(503, 'tour en cours de résolution, réessaie dans quelques secondes');
    const g = await store.getGameMeta(gameId()); if (!g) return err(404, 'pas de partie');
    const id = +body.id, words = String(body.text || '').trim().slice(0, letters.MAX_TEXT), out = await serial(async () => {
      const first = ((await letters.list(store, gameId(), body.seat)).find(l => l.id === id) || {}).offer;
      const was = !!(first && first.signed);
      const r = await agreements.accept(store, gameId(), { seat: body.seat, id, turn: g.turn }); if (r.error) return r;
      const m = await letters.markSigned(store, gameId(), id, { turn: g.turn, agreement: r.agreement.id });
      if (!m.ok) return { error: 'Try again.' };
      if (!was) await letters.send(store, gameId(), { from: body.seat, to: r.agreement.a, title: 'Offer accepted', text: words || 'Your proposal is accepted.', turn: g.turn });   // the answer: a letter to the sender, who also finds the new agreement
      return r;
    });
    if (out.error) return err(409, out.error);
    return ok({ ok: true, agreement: out.agreement, letters: await letters.list(store, gameId(), body.seat), agreements: await agreements.list(store, gameId(), body.seat) });
  }
  if (p === '/api/notices' && method === 'GET') {                       // avis adressés à ce siège pour le tour en cours
    if (!(await seatOk(query.seat, query.token))) return err(403, 'jeton invalide');
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    return ok({ turn: g.turn, notices: (g.state.notices || []).filter(n => n.to === query.seat) });
  }
  if (p === '/api/claim-preview' && method === 'POST') {                // claim proposé, sans le donner: { seat, token, army, at? } → { ok, why, cells, gw, target, cands }
    if (!featureOn('claim')) return err(403, offWhy('claim'));
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    const keys = keysOf(g.state), E = availEngine(keys, g.state); E.load(g.state);
    return ok(E.claimPreview(body.seat, String(body.army), cleanAt(body.at)));
  }
  if (p === '/api/claims-ordered' && method === 'GET') {                // the land other realms have ordered a claim on this turn (their claim orders are shown to all, like a claim in progress): { claims:[{ seat, army, color, cells, gw, need }] }
    if (!featureOn('claim')) return ok({ claims: [] });
    if (!(await seatOk(query.seat, query.token))) return err(403, 'jeton invalide');
    const gm = await store.getGameMeta(gameId()); if (!gm) return err(404, 'pas de partie');
    const all = await store.getOrders(gameId(), gm.turn);
    const wanted = Object.keys(all).filter(sd => sd !== query.seat && (all[sd] || []).some(o => o && o.op === 'claim' && o.army));
    if (!wanted.length) return ok({ claims: [] });                        // the common case, polled every few seconds by every phone: no game state loaded, no engine
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    const keys = keysOf(g.state), E = availEngine(keys, g.state); E.load(g.state); const out = [];
    for (const sd of wanted) {                                           // my own are already on my map
      for (const o of (all[sd] || [])) {
        if (!o || o.op !== 'claim' || !o.army) continue;
        const r = E.claimPreview(sd, String(o.army), cleanAt(o.at)); if (!r.ok) continue;
        const d = g.state.discs.find(x => x.name === String(o.army));
        out.push({ seat: sd, army: String(o.army), color: (d && (d.levy || d.flag)) || sd, cells: r.cells, gw: r.gw, need: r.need });
      }
    }
    return ok({ claims: out });
  }
  if (p === '/api/avail' && method === 'POST') {                        // quels ordres cette armée peut-elle recevoir, compte tenu des ordres en cours (envoyés dans la requête)
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    if (!Array.isArray(body.orders) || body.orders.length > 300) return err(400, 'orders: tableau de 300 max');
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    if (body.building != null) {                                                       // a building instead of an army: may it raise an army? (the Raise chip)
      if (!featureOn('raise')) return err(403, offWhy('raise'));
      const keys = keysOf(g.state), E = availEngine(keys, g.state); E.load(g.state);
      for (const o of body.orders) if (o) E.apply(body.seat, o);
      const r = E.availRaise(body.seat, +body.building); return r ? ok({ raise: r }) : err(404, 'bâtiment inconnu');
    }
    const army = g.state.discs.find(x => x.name === String(body.army)); if (!army) return err(404, 'armée inconnue');
    const lw = lowerCheck(body.seat, army), lower = lw.ok ? { ok: true, as: lw.as, banner: army.flag } : { ok: false, why: lw.why };
    if (army.owner !== body.seat) return ok({ lower });                                  // armée étrangère: seul l'acte « baisser » peut s'appliquer (si elle porte ta bannière)
    const keys = keysOf(g.state), E = availEngine(keys, g.state); E.load(g.state);
    for (const o of body.orders) if (o && o.army !== body.army) E.apply(body.seat, o);   // d'abord les autres armées (elles peuvent occuper la place), puis celle-ci
    for (const o of body.orders) if (o && o.army === body.army) E.apply(body.seat, o);
    const r = E.avail(body.seat, String(body.army)); return r ? ok(Object.assign(r, { lower })) : err(404, 'armée inconnue');
  }
  if (p === '/api/treasury' && method === 'POST') {                     // private war chest of one seat, pending orders counted: { seat, token, orders }
    if (!(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide');
    if (!Array.isArray(body.orders) || body.orders.length > 300) return err(400, 'orders: tableau de 300 max');
    const g = await store.getGame(gameId()); if (!g) return err(404, 'pas de partie');
    const keys = keysOf(g.state), E = availEngine(keys, g.state); E.load(g.state);
    if (featureOn('agreements')) E.setDeals(await agreements.dealsFor(store, gameId(), g.turn));
    const before = E.treasury(body.seat); if (!before) return err(404, 'siège inconnu');
    const spent = [];                                                    // one-off costs of this turn's orders (builds), each measured on the chest
    let chest = before.chest;
    for (const o of body.orders) { if (!o) continue; E.apply(body.seat, o); const now = E.treasury(body.seat).chest;
      if (now !== chest) { spent.push({ op: String(o.op), kind: o.kind ? String(o.kind) : null, army: o.army ? String(o.army) : null, cost: Math.round((chest - now) * 10) / 10 }); chest = now; } }
    const me = g.state.led.players[body.seat], last = g.turn > 1 ? { turn: g.turn - 1, income: me.income || 0, upkeep: me.upkeep || 0,   // how the last close went: income, upkeep, and the agreed payments it settled
      paid: (g.state.led.paid || []).filter(d => d.from === body.seat || d.to === body.seat).map(d => ({ other: d.from === body.seat ? d.to : d.from, out: d.from === body.seat, due: d.due, paid: d.paid })) } : null;
    return ok(Object.assign(E.treasury(body.seat), { turn: g.turn, held: before.chest, spent, last }));
  }
  if (p === '/api/admin/new' && method === 'POST') {
    if (!isAdmin) return err(403, 'admin');
    if ((await store.getGameMeta(gameId())) && !body.force) return err(409, 'une partie existe déjà (force:true pour écraser)');
    return ok({ game: gameId(), turn: 1, tokens: await newGame(Math.min(52, +body.realms || 52)) });
  }
  if (p === '/api/admin/token' && method === 'POST') {                  // nouveau jeton pour un siège (jeton perdu ou à renouveler)
    if (!isAdmin) return err(403, 'admin');
    const seats = await store.getSeats(gameId()); if (!seats[body.seat]) return err(404, 'siège inconnu');
    const t = crypto.randomBytes(12).toString('hex'); await store.putSeats(gameId(), { [body.seat]: { token_hash: sha(t), name: seats[body.seat].name } });
    return ok({ seat: body.seat, token: t });
  }
  if (p === '/api/admin/resolve' && method === 'POST') { if (!isAdmin) return err(403, 'admin'); try { return ok(await resolveTurn()); } catch (e) { return err(409, e.message); } }
  if (p === '/api/demo' && method === 'GET') {
    if (!DEMO) return ok({ demo: false, seat: null, seats: [] });
    const j = JSON.parse(fs.readFileSync(DEMO_FILE, 'utf8')), all = keysOf(j.state || j);   // index du royaume = rang de sa clé (teinte de sa bannière côté client)
    const st = j.state || j, top = k => { let b = null; for (const t of Object.values(st.led.titles)) if (t.holder === k && (!b || t.rank > b.rank)) b = t; return b ? b.name : null; };
    return ok({ demo: true, seat: DEMO_SEAT, turn: j.turn || j.__turn || st.turnNo, script: SCRIPT, seats: DEMO_SEATS.map(k => ({ seat: k, index: all.indexOf(k), name: realmName(st, k), title: top(k) })) });
  }
  if (DEMO && PROFILE.freePlay && p === '/api/free/new' && method === 'POST') return (await freeAllowance()) ? ok(await newFreeGame()) : err(429, 'Today\u2019s new games are all taken. Please come back tomorrow.');
  if (DEMO && p === '/api/demo/start' && method === 'POST' && !context.getStore()) {            // « Entrer dans le royaume »: crée la partie si besoin, remet un jeton au siège de la démo
    const m0 = await store.getGameMeta(gameId()), j0 = JSON.parse(fs.readFileSync(DEMO_FILE, 'utf8'));
    if (!m0 || m0.turn < (j0.turn || j0.__turn || 1) || (PROFILE.fresh && !body.resume)) await loadDemo();   // pas de partie, ou un ancien essai (tour antérieur à l'état de démo): on charge la démo; the scripted demo starts its story again
    else { const g0 = await store.getGame(gameId()); if (g0 && renameLike(g0.state, j0.state || j0)) await store.updateGameIfTurn(gameId(), g0.turn, { state: g0.state }); }   // partie commencée avant les noms de lieux actuels: on la renomme, sans perdre la partie
    const g = await store.getGameMeta(gameId()), gs = await store.getGame(gameId()); availEngine(keysOf(gs.state), gs.state);   // chauffe le moteur des vérifications d'ordres
    const seat = demoSeatOf(body.seat); return ok({ seat, token: await demoToken(seat), turn: g.turn });
  }
  if (DEMO && p === '/api/demo/reset' && method === 'POST') { if (resolving()) return err(503, 'résolution en cours'); if (context.getStore() && !(await seatOk(body.seat, body.token))) return err(403, 'jeton invalide'); const turn = await loadDemo(), seat = demoSeatOf(body.seat); return ok({ seat, token: await demoToken(seat), turn }); }
  if (DEMO && p === '/api/demo/resolve' && method === 'POST') {          // bouton « Clore le tour »: les autres royaumes jouent au hasard, puis le moteur résout
    if (!(await demoTokenOk(body.token))) return err(403, 'jeton invalide');
    try { const g = await store.getGame(gameId()); const all = await store.getOrders(gameId(), g.turn);
      if (!context.getStore()) return ok(await resolveTurn(await randomOrders(g.state, all[DEMO_SEAT])));
      if (planningGames.has(gameId()) || resolving()) return err(503, 'The turn is already closing.');    // a second tap must not call the model again
      const keys = keysOf(g.state), seat = prof().seats[0];
      const id = gameId(); planningGames.add(id);
      try {
      let lords = null;
      try { lords = await ai.standing(store, id, seat, g.state); } catch (e) { console.error('lords:', e.stack); }   // what each lord decided when he last saw the board; a failure of the lords never stops the turn
      const planned = ai.enabled() && lords;                                                                // no model: the realms play by the common rules, but still remember
      const minds = lords ? lords.minds : {}, plans = planned ? lords.plans : {}, stale = bots.staleClaims(g.state, { humans: prof().seats.split(''), keys, plans, minds });
      if (stale.length) { g.state.claims = g.state.claims.filter((c) => !stale.includes(c.id)); if (!(await store.updateGameIfTurn(id, g.turn, { state: g.state }))) return err(409, 'tour périmé'); }
      let banners = { orders: {}, held: new Set() };
      try { if (lords) banners = ai.bannerOrders(g.state, seat, lords.lends, { hired: lords.hired, keys, BW: geo.size[0] }); } catch (e) { console.error('banners:', e.stack); }       // lent armies: the banner first, then a march beside the guest's armies
      const claimsOrdered = [];                                                              // the guest's claim orders of this turn, which every player can see on the map: the lords see them too
      try {
        const asked = ((await store.getOrders(id, g.turn))[seat] || []).filter((o) => o && o.op === 'claim' && o.army);
        if (asked.length) { const E = availEngine(keys, g.state); E.load(JSON.parse(JSON.stringify(g.state))); for (const o of asked) { const r = E.claimPreview(seat, String(o.army), cleanAt(o.at)); if (r.ok) claimsOrdered.push({ army: String(o.army), target: r.target }); } }
      } catch (e) { console.error('claims ordered:', e.stack); }
      const others = bots.orders(g.state, { humans: prof().seats.split(''), keys, BW: geo.size[0], seed: gameId(), reserved: planned ? lords.realms : [], plans, held: banners.held, minds, ordered: claimsOrdered, sworn: lords ? lords.sworn : {}, aid: lords ? lords.aid : {} });
      for (const k of Object.keys(banners.orders)) others[k] = (others[k] || []).concat(banners.orders[k]);
      try {                                                                                  // the lords raise armies their revenue can carry
        const E = availEngine(keys, g.state); E.load(JSON.parse(JSON.stringify(g.state)));
        const owed = {}; if (featureOn('agreements')) for (const d of await agreements.dealsFor(store, gameId(), g.turn)) owed[d.from] = (owed[d.from] || 0) + d.amount;   // agreed payments come off a lord's revenue
        const purse = economy.orders(E, g.state, ai.realmsOf(g.state, seat), owed, minds);
        for (const k of Object.keys(purse)) others[k] = (others[k] || []).concat(purse[k]);
      } catch (e) { console.error('economy:', e.stack); }
      const done = await resolveTurn(others);
      const g2 = await store.getGame(gameId()); if (g2) await goal.check(store, gameId(), g2.state, keysOf(g2.state), seat, g2.turn);   // the goal is judged when the turn has run
      try {                                                                                  // the lords note what happened, then think and write with it in mind
        if (g2) await ai.remember(store, id, seat, g.state, g2.state, keys, geo.size[0]);
        if (g2 && ai.enabled()) await ai.react(store, id, seat, g2.state, keys);
      } catch (e) { console.error('lords:', e.stack); }
      return ok(done);
      } finally { planningGames.delete(id); } } catch (e) { console.error('close:', e.stack); return err(409, e.message + ' [' + String(e.stack || '').split('\n').slice(1, 3).map((l) => l.trim().replace(/^at /, '').replace(/.*[\\/]/, '')).join(' < ') + ']'); }
  }
  if (p === '/api/cron') {                                              // Vercel Cron: clôt le tour si l'échéance est passée (Authorization: Bearer CRON_SECRET)
    if (!process.env.CRON_SECRET || headers['authorization'] !== 'Bearer ' + process.env.CRON_SECRET) return err(403, 'cron');
    const g = await store.getGameMeta(gameId()); if (!g || !g.deadline || Date.now() < Date.parse(g.deadline)) return ok({ resolved: false });
    try { return ok(Object.assign({ resolved: true }, await resolveTurn())); } catch (e) { return err(409, e.message); }
  }
  return null;   // pas une route d'API
}
module.exports = { route, resolveTurn, store, GAME_ID, TURN_HOURS, PROFILE };
