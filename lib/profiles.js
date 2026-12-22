// Profiles: what one deployment shows and allows. Picked by the PROFILE environment variable: demo | test.
// DEMO=1 (the older switch) still means demo. Neither set = a real game: every feature on, no title screen, no demo routes.
//
// To hide something from the demo, set it to false (features) or 'hidden' / 'grey' (props) in the demo profile below,
// then deploy. The client hides the chip and the server refuses the order or act, so a hidden order cannot be sent by hand.
'use strict';

// Chips and acts on the map. banner/claim/build/disband = the four chips of the order ring (moving is always on).
// lower = the square Lower chip (an act); pledge = the knight chip, the sealed letters and accepting a pledge (acts).
// letters = writing to another player: the envelope chip on his castle and Messages (the envelope stack in the drawer).
// agreements = the scroll chip on another player's castle, offers written as letters, and accepting one (an agreement is then kept).
// raise = the Raise chip on one's own garrison or castle: an order to raise an army there (appears inside when the turn ends).
// agreementMoney = écus in an offer (paid at the close by the engine, lib/agreements.js dealsFor): on in the demo and test; closed in a real game for now (the server refuses the amounts).
const FEATURES = ['banner', 'claim', 'build', 'disband', 'lower', 'pledge', 'letters', 'agreements', 'agreementMoney', 'raise'];
const all = (on) => Object.fromEntries(FEATURES.map((f) => [f, on]));

const PROFILES = {
  // Shown to other people: only what is finished.
  demo: {
    label: null,
    game: 'main',                    // storage key of the game (GAME_ID overrides it)
    state: 'demo-state.json',        // starting position, in data/
    seats: 'U',                      // playable seats (DEMO_SEATS overrides it)
    script: 'essex',                 // guided demo (lib/scenario.js): the computer plays Wiltshire; a guide tells the story (null = random neighbours)
    fresh: true,                     // the title screen always starts the story again (a reload of the table keeps it)
    layout: 'phone',                 // the guide lives in the phone table (it also fills a computer screen)
    splash: 'demo',                  // title screen: 'demo', 'test', or null (no title screen)
    zoom: true,                      // opening zoom from the whole world to the player's castle
    cinematic: true,                 // phone: a short video of the war room after "Take your seat", ending on the whole-map view the zoom starts from
    tips: false,                     // one-time tips on the phone (the guide replaces them)
    restart: true,                   // Restart button in the hourglass sheet
    freePlay: true,                  // title screen: a second entry, a private game per player against computer players (see freeProfile)
    fastTurn: true,                  // skip the whole-map land passes when the land has not changed (a turn goes from ~20 s to a few seconds)
    features: { banner: true, claim: true, build: false, disband: true, lower: true, pledge: false, letters: true, agreements: true, agreementMoney: true, raise: true },   // everything in main except pledge; écus in offers are paid at the close
    props: { book: 'grey', scroll: 'on', pile: 'on', clock: 'on', chest: 'on' },   // drawer: 'on' | 'grey' (not built yet) | 'hidden'
  },
  // For trying unfinished work: everything on, its own game, a quicker start.
  test: {
    label: 'Test',
    game: 'test',                    // never the demo's game (TEST_GAME_ID overrides it, never GAME_ID)
    state: 'test-state.json',        // falls back to demo-state.json while there is no test scenario
    seats: 'UV',                     // two neighbouring realms, one browser or phone each: to see an offer go back and forth (DEMO_SEATS overrides it)
    script: null,                    // no guided story: the other realms wander at random when the turn closes
    fresh: false,                    // a reload keeps the game: the two players keep their letters and agreements until Restart
    layout: null,                    // the title screen offers the table or the phone
    splash: 'test',
    zoom: false,
    cinematic: false,
    tips: false,
    restart: true,
    freePlay: true,
    fastTurn: true,            // skip the whole-map land passes when the land has not changed
    endButton: false,          // no Close the turn button at the top right here (it hid parts of the sheets): the turn is closed from the Clock sheet
    features: all(true),             // everything on: this is where unfinished work is tried (écus in an offer are recorded in the agreement; no payment is made yet)
    props: { book: 'grey', scroll: 'on', pile: 'on', clock: 'on', chest: 'on' },
  },
  // A real game (no PROFILE, no DEMO): players come in through their own links.
  game: {
    label: null, game: 'main', state: null, seats: '', splash: null, zoom: true, tips: true, restart: false, script: null, fresh: false, layout: null,
    features: Object.assign(all(true), { agreementMoney: false }),
    props: { book: 'grey', scroll: 'on', pile: 'on', clock: 'on', chest: 'on' },
  },
};

// The Vercel preview of these git branches runs the demo profile (not the test one that previews get from PROFILE), each on a game of its own,
// so the demo can be worked on without touching the live demo: demo-next (the guided demo) and free-play-next (the demo with computer players).
const DEMO_BRANCHES = ['demo-next', 'free-play-next', 'believable-lords'];   // believable-lords: the demo whose lords remember (lib/chronicle.js), to try before it joins free-play-next

function pickProfile(env = process.env) {
  const demoBranch = (env.VERCEL_ENV === 'preview' || env.VERCEL_ENV === 'production') && DEMO_BRANCHES.includes(env.VERCEL_GIT_COMMIT_REF);   // also when Vercel's Production Branch is a demo branch
  const name = demoBranch ? 'demo' : PROFILES[env.PROFILE] ? env.PROFILE : env.DEMO === '1' ? 'demo' : 'game';
  const p = Object.assign({ name }, PROFILES[name]);
  // The test game is kept apart from the demo's even when GAME_ID is set for every environment on Vercel.
  p.game = demoBranch ? (env.DEMO_NEXT_GAME_ID || env.VERCEL_GIT_COMMIT_REF) : name === 'test' ? (env.TEST_GAME_ID || p.game) : (env.GAME_ID || p.game);
  if (env.DEMO_SEATS) p.seats = env.DEMO_SEATS;
  return p;
}

/** A private free-play game, inside a demo or test deployment: no script and no guide, the player closes the turn when he wants,
 *  one-time tips instead of the guide. Messages are on only when a model plays Sussex (lib/ai.js), who answers; otherwise the pile
 *  shows the turn's dispatches. */
function freeProfile(p, ai) {
  return Object.assign({}, p, { script: null, fresh: false, seats: 'U', zoom: true, tips: true, endButton: true, restart: true, layout: 'phone',
    features: Object.assign({}, p.features, { pledge: false, letters: !!ai || !!p.features.agreements }),   // offers travel as letters: on whenever agreements are            // no pledge, no vassalage: alliances only (the server refuses the acts too)
    props: Object.assign({}, p.props, { book: 'hidden' }) });                              // the vassal book is not shown
}

// Which feature an order needs (orders not listed here, such as move, are always allowed).
const ORDER_FEATURE = { flag: 'banner', claim: 'claim', build: 'build', disband: 'disband', raise: 'raise' };
const ACT_FEATURE = { unclaim: 'claim', lower: 'lower', pledge: 'pledge', withdraw: 'pledge', accept: 'pledge' };

/** What the client is told: no storage key, no file names. */
const publicProfile = (p) => ({ name: p.name, label: p.label, splash: p.splash, zoom: p.zoom, cinematic: !!p.cinematic, tips: p.tips, restart: p.restart, script: p.script || null, freePlay: !!p.freePlay, layout: p.layout || null, endButton: !!p.endButton, features: p.features, props: p.props });

module.exports = { PROFILES, FEATURES, pickProfile, freeProfile, publicProfile, ORDER_FEATURE, ACT_FEATURE };
