// Profiles: what one deployment shows and allows. Picked by the PROFILE environment variable: demo | test.
// DEMO=1 (the older switch) still means demo. Neither set = a real game: every feature on, no title screen, no demo routes.
//
// To hide something from the demo, set it to false (features) or 'hidden' / 'grey' (props) in the demo profile below,
// then deploy. The client hides the chip and the server refuses the order or act, so a hidden order cannot be sent by hand.
'use strict';

// Chips and acts on the map. banner/claim/build/disband = the four chips of the order ring (moving is always on).
// lower = the square Lower chip (an act); pledge = the knight chip, the sealed letters and accepting a pledge (acts).
const FEATURES = ['banner', 'claim', 'build', 'disband', 'lower', 'pledge'];
const all = (on) => Object.fromEntries(FEATURES.map((f) => [f, on]));

const PROFILES = {
  // Shown to other people: the guided demo (lib/scenario.js, script "essex"). The guest is the Baron of Essex alone;
  // only march, claim and banner exist (no build, disband, pledge or lowering).
  demo: {
    label: null,
    game: 'main',                    // storage key of the game (GAME_ID overrides it)
    state: 'demo-state.json',        // starting position, in data/
    seats: 'U',                      // playable seats (DEMO_SEATS overrides it)
    splash: 'demo',                  // title screen: 'demo', 'test', or null (no title screen)
    zoom: true,                      // opening zoom from the whole world to the player's castle
    tips: false,                     // one-time tips on the phone (the guide replaces them in a scripted demo)
    restart: true,                   // Restart button in the hourglass sheet
    script: 'essex',                 // the computer plays Wiltshire and Sussex; a guide tells the story (null = random neighbours)
    fresh: true,                     // the title screen always starts the story again (a reload of the table keeps it)
    fastTurn: true,                  // skip the whole-map land passes when the land has not changed (a turn goes from ~20 s to a few seconds)
    layout: 'phone',                 // the guide lives in the phone table (it also fills a computer screen)
    features: { banner: true, claim: true, build: false, disband: false, lower: false, pledge: false },
    props: { book: 'grey', scroll: 'grey', pile: 'grey', clock: 'on', chest: 'on' },   // drawer: 'on' | 'grey' (not built yet) | 'hidden'
  },
  // For trying unfinished work: its own game, a quicker start. While the guided demo is being tried (10 Dec), the test table
  // plays the same script, so a preview shows what the guest will see. To get the open test table back: script null, seats 'UV',
  // features all(true), tips true, fresh false, layout null, and the drawer as before.
  test: {
    label: 'Test',
    game: 'test',                    // never the demo's game (TEST_GAME_ID overrides it, never GAME_ID)
    state: 'test-state.json',        // falls back to demo-state.json while there is no test scenario
    seats: 'U',
    splash: 'test',
    zoom: false,
    tips: false,
    restart: true,
    script: 'essex',
    fresh: true,
    fastTurn: true,            // skip the whole-map land passes when the land has not changed (a turn goes from ~20 s to a few seconds)
    layout: 'phone',
    features: { banner: true, claim: true, build: false, disband: false, lower: false, pledge: false },
    props: { book: 'grey', scroll: 'grey', pile: 'grey', clock: 'on', chest: 'on' },
  },
  // A real game (no PROFILE, no DEMO): players come in through their own links.
  game: {
    label: null, game: 'main', state: null, seats: '', splash: null, zoom: true, tips: true, restart: false, script: null, fresh: false, layout: null,
    features: all(true),
    props: { book: 'grey', scroll: 'on', pile: 'on', clock: 'on', chest: 'on' },
  },
};

function pickProfile(env = process.env) {
  const name = PROFILES[env.PROFILE] ? env.PROFILE : env.DEMO === '1' ? 'demo' : 'game';
  const p = Object.assign({ name }, PROFILES[name]);
  // The test game is kept apart from the demo's even when GAME_ID is set for every environment on Vercel.
  p.game = name === 'test' ? (env.TEST_GAME_ID || p.game) : (env.GAME_ID || p.game);
  if (env.DEMO_SEATS) p.seats = env.DEMO_SEATS;
  return p;
}

// Which feature an order needs (orders not listed here, such as move and raise, are always allowed).
const ORDER_FEATURE = { flag: 'banner', claim: 'claim', build: 'build', disband: 'disband' };
const ACT_FEATURE = { lower: 'lower', pledge: 'pledge', withdraw: 'pledge', accept: 'pledge' };

/** What the client is told: no storage key, no file names. */
const publicProfile = (p) => ({ name: p.name, label: p.label, splash: p.splash, zoom: p.zoom, tips: p.tips, restart: p.restart, script: p.script || null, layout: p.layout || null, features: p.features, props: p.props });

module.exports = { PROFILES, FEATURES, pickProfile, publicProfile, ORDER_FEATURE, ACT_FEATURE };
