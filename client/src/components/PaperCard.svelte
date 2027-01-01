<script lang="ts">
  // The standard confirmation card: a small flat sheet of the Treasury's paper (the map's own paper, same deckled edge,
  // same brown wash and ink), laid on the table over a dimmed map. Not rolled: it is too small for that.
  // Every act that needs a written confirmation (lower a banner, pledge, accept, withdraw…) uses this card,
  // so they all read the same: a question, one or two lines saying what it will change, then Cancel / the act.
  import type { Snippet } from 'svelte';
  import { deckle } from '../lib/deckle';
  import { PAPER, PW, PH } from '../lib/paper';

  let { title, lines = [], yes, no, onyes, onno, children }:
    { title: string; lines?: string[]; yes: string; no: string; onyes: () => void; onno: () => void; children?: Snippet } = $props();

  let w = $state(0), h = $state(0);
  const edge = $derived(w > 40 && h > 40 ? deckle(w - 8, h - 4, 51) : '');
  const uid = $props.id();

  let sheet: HTMLDivElement;
  $effect(() => { sheet?.focus({ preventScroll: true }); });   // the sheet takes the focus (screen readers, Escape), no button is pre-selected
  function key(e: KeyboardEvent) { if (e.key === 'Escape') { e.preventDefault(); onno(); } }
  // On a phone the tap that opened the card ends with a late "click" from the browser, which lands on whatever is now under the
  // finger (often Cancel). So the card answers only a press that started on it; keyboard activation (detail 0) always counts.
  let armed = false;
  const real = (e: MouseEvent) => armed || e.detail === 0;
</script>

<svelte:window onkeydown={key} />

<!-- tapping the dimmed map around the card is the same as Cancel -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" onpointerdown={() => (armed = true)} onclick={(e) => { if (e.target === e.currentTarget && real(e)) onno(); }}>
  <div class="card" bind:this={sheet} tabindex="-1" role="alertdialog" aria-modal="true" aria-labelledby="t{uid}" bind:clientWidth={w} bind:clientHeight={h}>
    {#if edge}
      <svg viewBox="0 0 {w} {h}" width={w} height={h} aria-hidden="true">
        <defs><clipPath id="c{uid}"><path d={edge} transform="translate(4 2)" /></clipPath></defs>
        <g clip-path="url(#c{uid})">
          <image href={PAPER} width={PW} height={Math.max(PH, h)} preserveAspectRatio="xMinYMin slice" />
          <path d={edge} transform="translate(4 2)" fill="none" stroke="#8A6A34" stroke-width="18" opacity=".24" style="filter: blur(3px)" />
        </g>
        <path d={edge} transform="translate(4 2)" fill="none" stroke="#4A3A24" stroke-width="1.3" stroke-linejoin="round" opacity=".85" />
      </svg>
    {/if}
    <div class="body">
      <h3 id="t{uid}">{title}</h3>
      <span class="rule" aria-hidden="true"></span>
      {#each lines as l}<p>{l}</p>{/each}
      {#if children}{@render children()}{/if}
      <div class="choice">
        <button class="no" onclick={(e) => real(e) && onno()}>{no}</button>
        <button class="yes" onclick={(e) => real(e) && onyes()}>{yes}</button>
      </div>
    </div>
  </div>
</div>

<style>
  .veil { position: absolute; inset: 0; background: #140c0466; display: grid; place-items: center; padding: 20px; z-index: 10; }
  :global(.desk .docs) .veil { background: none; }
  .card { position: relative; width: 100%; max-width: 340px; color: #2E2112;
    
    animation: lay .2s cubic-bezier(.3,.7,.3,1) both; }
  .card:focus { outline: none; }
  .card > svg { position: absolute; left: 0; top: 0; filter: drop-shadow(0 10px 9px rgba(0,0,0,.45)) drop-shadow(0 1px 1px rgba(0,0,0,.35)); pointer-events: none; }
  .body { position: relative; padding: 26px 26px 24px; font: 16px/1.35 var(--text); }
  h3 { margin: 0; font: 600 19px var(--title); line-height: 1.3; letter-spacing: .3px; }
  /* The same hand-drawn rule as under the Treasury's title. */
  .rule { display: block; height: 6px; margin: 8px 0 4px;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='6' preserveAspectRatio='none' viewBox='0 0 400 6'%3E%3Cpath d='M1 3.4C60 2 110 4.4 170 3S290 1.8 399 3.2' fill='none' stroke='%234A3A24' stroke-width='1.5' stroke-linecap='round'/%3E%3Cpath d='M14 4.6C90 3.6 150 5.2 215 4.2M250 3.9C300 3 340 4.6 380 4' fill='none' stroke='%234A3A24' stroke-width='.7' opacity='.6'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
  p { margin: 8px 0 0; }
  .choice { display: flex; gap: 10px; margin-top: 18px; }
  /* Hand-cut buttons: the act in red wax, Cancel drawn in ink on the paper. */
  .choice button { flex: 1; min-height: 46px; padding: 10px 12px; font: 600 16px var(--title); cursor: pointer;
    border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .yes { color: #F6ECCB; background: #8E1A0E; border: 1.3px solid #4d0f07; box-shadow: inset 0 1px 0 #ffffff22, 0 2px 0 #4d0f07; }
  .yes:active { transform: translateY(1px); box-shadow: inset 0 1px 0 #ffffff22, 0 1px 0 #4d0f07; }
  .no { color: #2E2112; background: #F4E8C233; border: 1.3px solid #4A3A24; }
  .no:active { background: #4A3A2418; }
  button:focus-visible { outline: 2px solid #8E1A0E; outline-offset: 2px; }
  /* Laid down on the table: a short settle, no unrolling. */
  @keyframes lay { from { opacity: 0; transform: translateY(-6px) scale(1.015); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
</style>
