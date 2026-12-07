// All player-facing text lives here. English is the source language; a French file (fr.ts, same shape) is added later
// and selected in `lang`. Vocabulary: the flag order is the "Banner"; the claim stays the "Claim".
export const en = {
  splash: {
    tagline: 'Fifty lords, one crown',
    enter: 'Enter the realm',
    foot: 'A game already well under way awaits you.',
    layout: 'Layout:',
    table: 'table',
    phone: 'phone',
    demoDown: 'Demo unavailable: ',
  },
  table: {
    turn: 'Turn',
    closing: 'closing soon',
    exec: 'End turn',
    marching: 'The lords are marching…',
    notSaved: 'Orders not saved: ',
    closeSheet: 'Close',
    closeDrawer: 'Put the drawer away',
    openDrawer: 'Open the drawer',
    props: { book: 'Vassals', scroll: 'Orders', pile: 'Dispatches', clock: 'Clock', chest: 'Treasury' },
    ordersTitle: 'Orders this turn',
    noOrders: 'No orders. Tap one of your armies, then tap the map to march.',
    savedNote: 'Orders are saved as you give them. You may change them until the turn closes.',
    cancel: 'cancel',
    treasuryTitle: 'Treasury',
    treasury: 'Treasury',
    armies: 'Armies',
    lands: 'Lands',
    crowns: 'crowns',
    treasurySoon: 'Income, upkeep and transfers will appear here.',
    dispatches: 'Dispatches · turn',
    quiet: 'Nothing to report from the last turn.',
    vassalsTitle: 'Vassals',
    vassalsSoon: 'The vassal register (fealty, oaths, tribute, levies) will appear here.',
    clockTitle: 'Clock',
    deadline: 'Deadline',
    closeTurn: 'Close the turn',
    restart: 'Restart the demo',
  },
  orders: {
    move: 'March', claim: 'Claim', banner: 'Banner', build: 'Build', disband: 'Disband',
  },
  ring: {
    banner: 'Banner', claim: 'Claim', build: 'Build', disband: 'Disband',
    active: 'ordered; tap again to cancel',
    loading: 'Checking the rules…',
    oneArmy: 'Choose a single army for this order (long-press the stack).',
    noBanner: 'There is no other banner within reach to raise.',
    ownColours: 'its own colours',
    dropped: 'Banner order dropped: the march no longer crosses a border.',
    kinds: { garrison: 'Garrison', castle: 'Castle', walls: 'Walls' } as Record<string, string>,
    crowns: 'crowns',
  },
};
export type Text = typeof en;
export const lang: { t: Text } = { t: en };   // swap `lang.t` for a French table later
export const t = (): Text => lang.t;
