<script lang="ts">
  // The letter that carries an offer: opened from the scroll chip on another player's castle. One sheet of the map's paper, like
  // Messages: two columns ("You give" / "You ask") with every pact unticked, how long the agreement lasts, how long the offer stays open,
  // and an optional note in the player's own words. Sending it sends an ordinary letter that carries the terms:
  // nothing binds until the other player accepts it as it stands (lib/agreements.js). Écus are offered when the profile has `agreementMoney` (recorded only: no payment is made yet).
  import { can } from '../lib/profile';
  import { api, NoAnswer, type Letter, type Offer, type Pact } from '../lib/api';
  import { realmName } from '../lib/names';
  import { deckle } from '../lib/deckle';
  import { PAPER } from '../lib/paper';
  import { hueDeg } from '../map/MapView';
  import { PACTS, MIRRORED, WITH_THIRD, aim, offerTitle } from '../lib/offer';
  import { offerKey, readDraft, writeDraft, removeDraft } from '../lib/drafts';
  import { formalize } from '../lib/formal';
  import DraftChoice from './DraftChoice.svelte';
  import { t as T } from '../lib/i18n';
  const t = T().offer;

  // base: the offer being answered, as its sender wrote it (re: that letter). The terms start as the mirror of it: what he gave, I ask; what he asked, I give.
  // They can be changed freely: what is sent is a new offer of one's own.
  let { seat, token, state: game, keys, to, turn, base, re = 0, onletters, onpickthird, onclose }:
    { seat: string; token: string; state: any; keys: string; to: string; turn: number; base?: Offer; re?: number; onletters: (l: Letter[]) => void; onpickthird?: (exclude: string[], done: (realm: string | null) => void) => void; onclose: () => void } = $props();

  const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((a, x, i) => a.replaceAll(`{${i}}`, String(x)), s);
  const rn = (k: string) => realmName(game, k);
  const arms = (k: string) => { const i = Math.max(0, keys.indexOf(k)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  /** "Baron of Essex": the highest title of a realm, else its name. */
  function styled(k: string): string {
    const all = Object.values<any>(game?.led?.titles || {}).filter((x) => x.holder === k).sort((a, b) => b.rank - a.rank);
    return all[0]?.name || rn(k);
  }

  // svelte-ignore state_referenced_locally
  const counter = !!base;
  const dkey = offerKey(seat, to, re);
  const saved = readDraft<any>(dkey);
  const fromBase = (o: Offer | undefined, side: 'give' | 'ask') => Object.fromEntries((o ? (side === 'give' ? o.ask : o.give).pacts : []).map((p) => [p, true]));
  let give = $state<Record<string, boolean>>(saved?.give ?? fromBase(base, 'give')), ask = $state<Record<string, boolean>>(saved?.ask ?? fromBase(base, 'ask'));
  let turns = $state<number>(saved?.turns ?? base?.turns ?? 10), noEnd = $state<boolean>(saved ? !!saved.noEnd : base ? base.turns == null : false);
  let valid = $state<number>(saved?.valid ?? 1), third = $state<string>(saved?.third ?? base?.third ?? ''), custom = $state<string | null>(saved?.custom ?? null);
  let before = $state<string | null>(null), leaving = $state(false);
  // Écus (profile feature `agreementMoney`): at most one side pays, once or each turn.
  const money = can('agreementMoney');
  type Cash = { n: number | null; each: boolean };
  const cashOf = (s?: { ecu?: number; ept?: number }): Cash => ({ n: s?.ecu || s?.ept || null, each: !!s?.ept });
  let gCash = $state<Cash>(saved?.gCash ?? cashOf(base?.ask)), aCash = $state<Cash>(saved?.aCash ?? cashOf(base?.give));   // mine to give = what he asked
  // One amount and a switch for who pays: the other side's cash is always empty, so the two boxes became one.
  let dir = $state<'give' | 'ask'>(aCash.n && !gCash.n ? 'ask' : 'give');
  const cur = $derived(dir === 'give' ? gCash : aCash);
  function payer(d: 'give' | 'ask') {
    if (d === dir) return; const from = cur, to = d === 'give' ? gCash : aCash;
    to.n = from.n; to.each = from.each; from.n = null; from.each = false; dir = d;
  }
  const clampN = (n: number | null) => (n ? Math.max(1, Math.min(9999, Math.floor(n))) : null);
  const sideOf = (pacts: Pact[], c: Cash) => ({ pacts, ...(c.n ? (c.each ? { ept: c.n } : { ecu: c.n }) : {}) });
  // The box is the source of what is typed: the state only writes into it when it differs (the other side's amount was cleared, or a draft came back),
  // never while the player types.
  function mirror(node: HTMLInputElement, get: () => number | null) {
    $effect(() => { const n = get(), cur = node.value ? +node.value : null; if (cur !== n) node.value = n == null ? '' : String(n); });
  }
  function setCash(side: 'give' | 'ask', n: number | null) {
    const c = side === 'give' ? gCash : aCash, other = side === 'give' ? aCash : gCash;
    c.n = clampN(n); if (c.n) other.n = null;                          // écus go one way only
  }
  let sending = $state(false), error = $state(''), sent = $state(false);

  const chosen = (m: Record<string, boolean>) => PACTS.filter((p) => m[p]) as Pact[];
  const any = $derived(chosen(give).length + chosen(ask).length > 0 || !!(money && (gCash.n || aCash.n)));
  const needThird = $derived([...chosen(give), ...chosen(ask)].some((p) => WITH_THIRD.includes(p)));
  const others = $derived(keys.split('').filter((k) => k !== seat && k !== to));
  const ready = $derived(any && (!needThird || !!third));

  function tick(side: 'give' | 'ask', p: Pact) {
    const on = side === 'give' ? !give[p] : !ask[p];
    if (MIRRORED.includes(p)) { give[p] = on; ask[p] = on; }          // a pact binds both sides
    else if (side === 'give') give[p] = on; else ask[p] = on;
  }
  const offer = $derived<Offer>({ give: sideOf(chosen(give), money ? gCash : { n: null, each: false }), ask: sideOf(chosen(ask), money ? aCash : { n: null, each: false }), third: needThird ? third || null : null, turns: noEnd ? null : turns, valid });
  const note = $derived(custom ?? '');                           // the player's own words: the box starts empty, the terms speak for themselves
  const titleOf = () => (counter ? offerTitle(offer).replace(/^[^:]*/, t.counterOf) : offerTitle(offer));
  // What is written is kept as a draft as it goes; closing the sheet asks whether to keep it.
  const sig = () => JSON.stringify([chosen(give), chosen(ask), gCash.n, gCash.each, aCash.n, aCash.each, noEnd ? null : turns, valid, needThird ? third : '']);
  const sig0 = base ? JSON.stringify([PACTS.filter((p) => fromBase(base, 'give')[p]), PACTS.filter((p) => fromBase(base, 'ask')[p]), cashOf(base.ask).n, cashOf(base.ask).each, cashOf(base.give).n, cashOf(base.give).each, base.turns ?? null, 1, base.third ?? '']) : '';
  const dirty = $derived(!!custom?.trim() || (base ? sig() !== sig0 : any));
  $effect(() => {
    if (sent) return;
    if (!dirty) { removeDraft(dkey); return; }
    writeDraft(dkey, { give: { ...give }, ask: { ...ask }, gCash: { ...gCash }, aCash: { ...aCash }, turns, noEnd, valid, third, custom, title: titleOf(), text: note });
  });
  /** Escape on the computer: as the ×, or back to the sheet when it asks what to do with the words. */
  export function escape() { if (leaving) leaving = false; else leave(); }
  function leave() { if (dirty && !sent) leaving = true; else onclose(); }
  function drop() { removeDraft(dkey); onclose(); }
  // The third realm is chosen by tapping its castle: the sheet steps aside while the map waits for the tap, then comes back.
  let away = $state(false);
  function pickThird() {
    if (!onpickthird) return; away = true;
    onpickthird([seat, to], (k) => { away = false; if (k) third = k; });
  }
  let scribing = $state(false);
  async function polish() {
    if (scribing) return; const was = note; scribing = true;
    let out: string;
    try { out = (await api.improveLetter(seat, token, was, rn(to), styled(seat), re || undefined, true)).text; }
    catch { out = formalize(was, { to: rn(to), from: styled(seat) }); }
    scribing = false; if (note !== was) return;
    before = was; custom = out;
  }
  const validLabel = $derived(valid === 0 ? t.thisTurn : valid === 1 ? t.turnsOne : fill(t.turns, valid));

  async function send() {
    if (!ready || sending) return;
    sending = true; error = '';
    try {
      const r = await api.sendLetter(seat, token, to, titleOf(), note.trim() || t.noWords, offer);
      removeDraft(dkey); navigator.vibrate?.(30); onletters(r.letters); sent = true;
      setTimeout(onclose, 900);
    } catch (e: any) { error = e instanceof NoAnswer ? T().table.noAnswer : t.failed + e.message; }
    finally { sending = false; }
  }

  let w = $state(0), h = $state(0);
  const edge = $derived(w > 40 && h > 40 ? deckle(w - 8, h - 4, 31) : '');
</script>

<div class="doc" class:away role="dialog" aria-label={fill(counter ? t.counterTitle : t.title, rn(to))} bind:clientWidth={w} bind:clientHeight={h}>
  {#if edge}
    <svg class="paper" viewBox="0 0 {w} {h}" width={w} height={h} aria-hidden="true">
      <defs><clipPath id="offer-edge"><path d={edge} transform="translate(4 2)" /></clipPath></defs>
      <g clip-path="url(#offer-edge)">
        <image href={PAPER} width={Math.max(w, 800)} height={Math.max(h, 800)} preserveAspectRatio="xMinYMin slice" />
        <path d={edge} transform="translate(4 2)" fill="none" stroke="#8A6A34" stroke-width="18" opacity=".24" style="filter: blur(3px)" />
      </g>
      <path d={edge} transform="translate(4 2)" fill="none" stroke="#4A3A24" stroke-width="1.3" stroke-linejoin="round" opacity=".85" />
    </svg>
  {/if}
  <div class="body">
    <button class="x" aria-label={T().table.closeSheet} onclick={leave}>×</button>
    <p class="kind">{fill(t.notSent, turn)}</p>
    <h3>{fill(counter ? t.counterTitle : t.title, rn(to))}</h3>
    <p class="with"><img src={arms(to)} alt="" />{fill(t.to, styled(to))}</p>
    <div class="scroll">
      <div class="cols"><h4>{t.give}</h4><h4>{t.ask}</h4></div>
      <div class="rows">
        {#each PACTS as p}
          <div class="pair">
            {#each ['give', 'ask'] as const as side}
              {@const on = side === 'give' ? !!give[p] : !!ask[p]}
              <button class="cell" class:on aria-pressed={on} onclick={() => tick(side, p)}>
                <span class="box" aria-hidden="true">{on ? '✓' : ''}</span><span>{t.pacts[p]}</span>
              </button>
            {/each}
            {#if MIRRORED.includes(p) && give[p]}<span class="link" aria-hidden="true"></span>{/if}
          </div>
        {/each}
      </div>
      {#if money}
        <div class="step"><span>{t.cashTitle}</span>
          <input class="amt" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="4" placeholder="0" aria-label={t.cashTitle} use:mirror={() => cur.n}
            oninput={(e) => { const d = e.currentTarget.value.replace(/\D/g, '').slice(0, 4); if (d !== e.currentTarget.value) e.currentTarget.value = d; setCash(dir, d ? +d : null); }} />
        </div>
        {#if cur.n}
          <div class="step"><span></span>
            <button class="chk" class:on={dir === 'give'} aria-pressed={dir === 'give'} onclick={() => payer('give')}>{t.iPay}</button>
            <button class="chk" class:on={dir === 'ask'} aria-pressed={dir === 'ask'} onclick={() => payer('ask')}>{fill(t.theyPay, rn(to))}</button></div>
          <div class="step"><span></span>
            <button class="chk" class:on={!cur.each} aria-pressed={!cur.each} onclick={() => (cur.each = false)}>{t.once}</button>
            <button class="chk" class:on={cur.each} aria-pressed={cur.each} onclick={() => (cur.each = true)}>{t.perTurn}</button></div>
        {/if}
      {/if}
      {#if needThird}
        <div class="third"><span>{[...chosen(give), ...chosen(ask)].some((p) => aim(p) === 'against' && WITH_THIRD.includes(p)) ? t.against : t.toward}</span>
          <button class="pick" class:set={!!third} onclick={pickThird}>{#if third}<img src={arms(third)} alt="" />{rn(third)}{:else}{t.pickOnMap}{/if}</button></div>
      {/if}
      <div class="step"><span>{t.lasts}</span>
        <button aria-label={t.fewer} disabled={noEnd} onclick={() => (turns = Math.max(1, turns - 1))}>−</button><b>{noEnd ? '—' : fill(t.turns, turns)}</b>
        <button aria-label={t.more} disabled={noEnd} onclick={() => (turns = Math.min(99, turns + 1))}>+</button>
        <button class="chk" class:on={noEnd} aria-pressed={noEnd} onclick={() => (noEnd = !noEnd)}>{t.noEnd}</button></div>
      <div class="step"><span>{t.openFor}<small>{fill(t.openUntil, turn + valid)}</small></span>
        <button aria-label={t.shorter} onclick={() => (valid = Math.max(0, valid - 1))}>−</button><b class="wide">{validLabel}</b>
        <button aria-label={t.longer} onclick={() => (valid = Math.min(9, valid + 1))}>+</button></div>
      <div class="words"><label for="offer-note">{t.words}</label>
        {#if before !== null}<button class="again" onclick={() => { custom = before; before = null; }}>{T().letters.formalized}</button>
        {:else if note.trim()}<button class="again" title={T().letters.formalHint} disabled={scribing} onclick={polish}>{scribing ? T().letters.writing : T().letters.formalize}</button>{/if}
</div>
      <textarea id="offer-note" rows={note.length > 220 ? 9 : 4} maxlength="2000" placeholder={t.placeholder} value={note} oninput={(e) => { custom = e.currentTarget.value; before = null; }} disabled={sending}></textarea>
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="choice">
      <button class="no" onclick={leave}>{t.cancel}</button>
      <button class="yes" onclick={send} disabled={sending || sent || !ready}>{sent ? '✓' : sending ? t.sending : any && needThird && !third ? t.needThird : t.send}</button>
    </div>
  </div>
  {#if leaving}<DraftChoice onkeep={onclose} ondrop={drop} onback={() => (leaving = false)} />{/if}
</div>

<style>
  .doc { position: absolute; left: 8px; right: 8px; top: calc(8px + env(safe-area-inset-top)); max-width: 460px; margin: 0 auto; z-index: 6; color: #2E2112;
    animation: lay .2s cubic-bezier(.3,.7,.3,1) both; }
  .doc.away { display: none; }
  /* On the computer's table: at the left side of the map, which stays in use. */
  :global(.desk .docs) .doc { left: 42px; right: auto; top: 38px; width: 460px; max-width: calc(100% - 84px); margin: 0; }
  :global(.desk .docs) .body { max-height: calc(100dvh - 130px); }
  .paper { position: absolute; left: 0; top: 0; pointer-events: none; filter: drop-shadow(0 10px 9px rgba(0,0,0,.45)) drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
  .body { position: relative; display: flex; flex-direction: column; max-height: calc(100dvh - 24px - env(safe-area-inset-top)); padding: 16px 20px 18px; font: 16px/1.3 var(--text); }
  h3 { margin: 0 30px 4px 0; font: 600 25px/1.05 var(--title); color: #2E2112; }
  h4 { margin: 0; font: 600 19px var(--title); text-align: center; }
  .x { position: absolute; right: 8px; top: 6px; width: 44px; height: 44px; background: none; border: 0; font-size: 26px; line-height: 1; color: #4d0f07; z-index: 1; }
  .kind { margin: 0 40px 0 0; font-style: italic; font-size: 15px; color: #8E2A1C; }
  .with { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; font-size: 16px; }
  .with img { width: 22px; height: 26px; }
  .scroll { overflow-y: auto; min-height: 0; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 8px; padding-top: 6px; border-top: 1.3px solid #4A3A24; scrollbar-width: none; }
  .scroll > * { flex: none; }                                   /* in a scrolling column nothing may shrink: the words box was squeezed to a sliver */
  .cols { display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; }
  .rows { display: flex; flex-direction: column; gap: 5px; }
  .pair { position: relative; display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; }
  .cell { display: flex; align-items: center; gap: 7px; min-height: 44px; padding: 0 8px; text-align: left; font: 15px/1.15 var(--text); color: #5a4730; background: none;
    border: 1.4px solid #8a7650; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .cell.on { color: #2E2112; background: rgba(255,250,232,.5); border-color: #2E2112; }
  .box { flex: none; width: 18px; height: 18px; border: 1.5px solid #4A3A24; border-radius: 4px; color: #F6ECCB; font: 14px/16px sans-serif; text-align: center; }
  .cell.on .box { background: #8E2A1C; border-color: #8E2A1C; }
  .link { position: absolute; left: calc(50% - 8px); top: 19px; width: 16px; height: 6px; background: #8E2A1C; }
  .amt { width: 110px; box-sizing: border-box; height: 44px; padding: 0 8px; text-align: center; font: 600 18px var(--title); color: #2E2112; background: rgba(255,250,232,.6); border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; -webkit-appearance: none; appearance: none; -webkit-user-select: text; user-select: text; }
  .amt::placeholder { color: #8a7650; }
  .cash { margin-top: 2px; }
  .cashcell { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 44px; padding-top: 4px; padding-bottom: 4px; padding: 0 6px; border: 1.4px solid #8a7650; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; color: #5a4730; }
  .cashcell.on { color: #2E2112; background: rgba(255,250,232,.5); border-color: #2E2112; }
  .cashcell label { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; font: 15px var(--text); }
  .cashcell b { flex: 1; min-width: 0; text-align: center; font: 600 18px var(--title); } .cashcell:not(.on) b { font: 15px var(--text); opacity: .6; }
  .pm { flex: none; width: 36px; height: 36px; font: 20px var(--text); color: #2E2112; background: rgba(255,250,232,.5); border: 1.3px solid #4A3A24; border-radius: 5px; touch-action: manipulation; } .pm:disabled { opacity: .35; }
  .per { flex: 1 1 100%; min-height: 36px; padding: 0 8px; font: 13px var(--text); color: #2E2112; background: transparent; border: 1.2px solid #4A3A24; border-radius: 4px; } .per:disabled { opacity: .4; } .per[aria-pressed='true'] { color: #F6ECCB; background: #2E2112; }
  .third { display: flex; align-items: center; gap: 10px; font-size: 16px; }
  .pick { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; font: 600 17px var(--title); color: #2E2112; background: rgba(255,250,232,.5); border: 1.4px dashed #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; } .pick.set { border-style: solid; } .pick img { width: 22px; height: 26px; }
  .third select { flex: 1; min-height: 40px; font: 16px var(--text); color: #2E2112; background: rgba(255,250,232,.6); border: 1.4px solid #4A3A24; border-radius: 5px; padding: 0 6px; }
  .note { margin: 0; font-style: italic; font-size: 14px; text-align: center; }
  .step { display: flex; align-items: center; gap: 6px; } .step > span { flex: 1; line-height: 1.1; } .step small { display: block; font-style: italic; font-size: 13px; }
  .step b { min-width: 72px; text-align: center; font: 600 18px var(--title); } .step b.wide { min-width: 108px; }
  .step button { width: 44px; height: 44px; font: 20px var(--text); color: #2E2112; background: rgba(255,250,232,.5); border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .step button:disabled { opacity: .4; }
  .step .chk { width: auto; padding: 0 10px; font: 14px var(--text); } .step .chk.on { color: #F6ECCB; background: #2E2112; }
  .words { display: flex; align-items: center; min-height: 28px; } .words label { flex: 1; font: 600 18px var(--title); }
  .again { margin-left: 10px; min-height: 36px; background: none; border: 0; font: 14px var(--text); text-decoration: underline; color: #8E2A1C; }
  textarea { min-height: 104px; width: 100%; box-sizing: border-box; resize: none; padding: 8px 10px; border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; background: rgba(255,250,232,.38); color: #2E2112; font: 16px/1.35 var(--text); }
  textarea:focus { outline: none; background: rgba(255,250,232,.6); }
  .error { margin: 6px 0 0; color: #8E1A0E; font-size: 14px; }
  .choice { display: flex; gap: 10px; margin-top: 10px; flex: none; }
  .choice button { flex: 1; min-height: 46px; padding: 8px 10px; font: 600 17px var(--title); cursor: pointer; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .choice .yes { flex: 2; color: #F6ECCB; background: radial-gradient(circle at 30% 25%, #b83c2b, #8E2A1C 70%); border: 1.4px solid #4A3A24; box-shadow: 0 2px 3px rgba(0,0,0,.3); }
  .yes:disabled { opacity: .5; }
  .no { color: #2E2112; background: transparent; border: 1.4px solid #4A3A24; }
  button:focus-visible, select:focus-visible { outline: 2px solid #8E2A1C; outline-offset: 2px; }
  @keyframes lay { from { opacity: 0; transform: translateY(-6px) scale(1.015); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .doc { animation: none; } }
</style>
