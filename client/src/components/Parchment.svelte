<script lang="ts">
  // A document laid on the table: a sheet of the same paper as the map (same deckled edge, same ink),
  // rolled at the top and bottom, with an illuminated capital, unrolling from top to bottom and rolling back up when closed. Reusable by every menu.
  import type { Snippet } from 'svelte';
  import RollShadow from './RollShadow.svelte';
  import { deckle } from '../lib/deckle';
  import { PAPER, PW, PH } from '../lib/paper';

  let { initial, title, subtitle = '', colour, closeLabel, onclose, ready = true, children }:
    { initial: string; title: string; subtitle?: string; colour: string; closeLabel: string; onclose: () => void; ready?: boolean; children: Snippet } = $props();

  // The sheet unrolls once its text is there (so its height does not jump half-way), or after 1.2 s at the latest.
  let late = $state(false);
  $effect(() => { const id = setTimeout(() => (late = true), 1200); return () => clearTimeout(id); });

  let shown = $state(false);                                          // once laid out it stays, even if `ready` goes back while closing
  $effect(() => { if (ready || late) shown = true; });

  // Closing: the bottom roll climbs back up, from wherever the sheet is. A script animation, so it takes over from the CSS one.
  // It runs however the sheet is dismissed (cross, map, drawer, end of turn); reopening half-way cancels it.
  const ROLL = 420;
  let rolling: Animation[] = [];
  // Svelte keeps the sheet in place for as long as this says; the movement itself is started by the events below,
  // which fire at every closing (a transition function is only asked once, so a second closing would not move).
  const linger = (_: Element) => ({ duration: shown && !matchMedia('(prefers-reduced-motion: reduce)').matches ? ROLL : 0 });
  const instant = (_: Element) => ({ duration: 0 });
  function rollUp(e: Event) {
    const node = e.currentTarget as HTMLElement;
    const doc = node.querySelector<HTMLElement>('.doc'), sheet = node.querySelector<HTMLElement>('.unroll'), roll = node.querySelector<HTMLElement>('.bottom');
    if (!doc || !sheet || !roll || !linger(node).duration) return;
    const how: KeyframeAnimationOptions = { duration: ROLL, easing: 'cubic-bezier(.5,.05,.7,.4)', fill: 'forwards' };
    const clip = getComputedStyle(sheet).clipPath, from = getComputedStyle(roll).bottom;
    doc.style.pointerEvents = 'none';
    rolling = [
      sheet.animate([{ clipPath: clip === 'none' ? 'inset(0px -8px 0px -8px)' : clip }, { clipPath: 'inset(0px -8px calc(100% - 24px) -8px)' }], how),
      roll.animate([{ bottom: from }, { bottom: 'calc(100% - 36px)' }], how),
      doc.animate([{ opacity: 1 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: ROLL, fill: 'forwards' }),
    ];
  }
  function stay(e: Event) {
    rolling.forEach((a) => a.cancel()); rolling = [];
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.doc')?.style.removeProperty('pointer-events');
  }

  let w = $state(0), h = $state(0);
  // The map sheet's own deckled edge; its top and bottom are hidden under the rolls.
  const edge = $derived(w > 40 && h > 60 ? deckle(w - 8, h - 4, 33) : '');
  const uid = $props.id();
</script>

<div class="wrap" in:instant|global out:linger|global onintrostart={stay} onoutrostart={rollUp}>
  <div class="doc" class:waiting={!shown} role="dialog" aria-label={initial + title} bind:clientWidth={w} bind:clientHeight={h}
    style:--paper="url({PAPER})" style:--pw="{PW}px" style:--ph="{PH}px">
    <div class="unroll">
      {#if edge}
        <svg viewBox="0 0 {w} {h}" width={w} height={h} aria-hidden="true">
          <defs><clipPath id="c{uid}"><path d={edge} transform="translate(4 2)" /></clipPath></defs>
          <g clip-path="url(#c{uid})">
            <image href={PAPER} width={PW} height={Math.max(PH, h)} preserveAspectRatio="xMinYMin slice" />
            <!-- the brown wash the map lays along its coasts -->
            <path d={edge} transform="translate(4 2)" fill="none" stroke="#8A6A34" stroke-width="20" opacity=".24" style="filter: blur(3px)" />
          </g>
          <path d={edge} transform="translate(4 2)" fill="none" stroke="#4A3A24" stroke-width="1.3" stroke-linejoin="round" opacity=".85" />
        </svg>
      {/if}
      <div class="body">
        <header>
          <span class="cap" style:--c={colour}>{initial}</span>
          <span class="names"><span class="title">{title}</span>{#if subtitle}<span class="sub">{subtitle}</span>{/if}</span>
        </header>
        <span class="rule" aria-hidden="true"></span>
        <div class="scroll">{@render children()}</div>
      </div>
    </div>
    {#each ['top', 'bottom'] as side}
      <span class="roll {side}" aria-hidden="true"><RollShadow size={24} />
        {#each ['l', 'r'] as end}
          <svg class="end {end}" viewBox="0 0 14 24" width="14" height="24">
            <ellipse cx="7" cy="12" rx="6" ry="11.2" />
            <path d="M7.4 12.2c-.9-.9.3-2.6 1.4-1.5 1.5 1.600-.1 5.100-2.3 4.300-2.900-1.100-3.100-7-.1-8.700 3.100-1.600 5.500 2.200 4.900 6.200" />
          </svg>
        {/each}
      </span>
    {/each}
    <button class="x" aria-label={closeLabel} onclick={onclose}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3.400 Q8 7.400 13.200 13 M13 3 Q8.600 8.200 3.200 13.200" fill="none" stroke="#2E2112" stroke-width="1.8" stroke-linecap="round" /></svg>
    </button>
  </div>
</div>

<style>
  /* The room between the turn tag and the drawer; the sheet is as tall as its text, up to that. */
  .wrap { position: absolute; left: 8px; right: 8px; top: calc(60px + env(safe-area-inset-top)); bottom: calc(112px + env(safe-area-inset-bottom));
    display: flex; flex-direction: column; justify-content: flex-start; align-items: center; pointer-events: none; z-index: 4; }

  /* On the computer's table: at the left side of the map, which stays in use. */
  :global(.desk .docs) .wrap { left: 42px; right: auto; top: 36px; bottom: 36px; width: 440px; max-width: calc(100% - 84px); pointer-events: none; }
  .doc { position: relative; width: 100%; max-width: 440px; max-height: 100%; display: flex; flex-direction: column; pointer-events: auto;
    isolation: isolate; color: #2E2112; --unroll: .55s cubic-bezier(.35,.7,.3,1); }
  .doc.waiting { visibility: hidden; } .doc.waiting .unroll, .doc.waiting .bottom { animation: none; }
  .unroll { position: relative; display: flex; flex-direction: column; min-height: 0; animation: reveal var(--unroll) both; }
  .unroll > svg { position: absolute; left: 0; top: 0; filter: var(--cast); }
  .body { position: relative; display: flex; flex-direction: column; min-height: 0; padding: 34px 28px 32px; }
  header { display: flex; gap: 9px; align-items: flex-start; padding-right: 30px; }
  /* The capital is painted on the same paper: a wash of colour that lets the fibres show. */
  .cap { flex: none; width: 50px; height: 50px; box-sizing: border-box; display: grid; place-items: center; border: 1.4px solid #4A3A24;
    border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; background: var(--paper), var(--c); background-color: var(--c); background-size: var(--pw) var(--ph); background-blend-mode: multiply;
    box-shadow: inset 0 0 0 3px transparent, inset 0 0 0 4px #F0E4C1aa, inset 0 0 9px #2E211266; font: 29px var(--initial); line-height: 1; color: #F6ECCB; }
  .names { display: flex; flex-direction: column; padding-top: 8px; }
  .title { font: 600 26px var(--title); line-height: 1; letter-spacing: .5px; }
  .sub { font: italic 15px var(--text); color: #8E2A1C; margin-top: 7px; line-height: 1.1; }
  /* A line drawn by hand with the map's ink. */
  .rule { flex: none; height: 6px; margin-top: 8px;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='6' preserveAspectRatio='none' viewBox='0 0 400 6'%3E%3Cpath d='M1 3.4C60 2 110 4.4 170 3S290 1.8 399 3.2' fill='none' stroke='%234A3A24' stroke-width='1.5' stroke-linecap='round'/%3E%3Cpath d='M14 4.6C90 3.6 150 5.2 215 4.2M250 3.9C300 3 340 4.6 380 4' fill='none' stroke='%234A3A24' stroke-width='.7' opacity='.6'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
  .scroll { min-height: 0; overflow: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding-top: 6px; }

  /* A roll of the same sheet: the paper shaded round, outlined in ink, its coil drawn at each end. */
  .roll { position: absolute; left: 3px; right: 3px; height: 24px; box-sizing: border-box; border-top: 1.3px solid #4A3A24; border-bottom: 1.3px solid #4A3A24;
    background: linear-gradient(rgba(122,84,32,.42), rgba(255,250,232,.28) 30%, rgba(122,84,32,.06) 55%, rgba(74,48,16,.55)), var(--paper);
    background-size: 100% 100%, var(--pw) var(--ph); }
  .end { position: absolute; top: -1.3px; overflow: visible; }
  .end.l { left: -6px; } .end.r { right: -6px; transform: scaleX(-1); }
  .end ellipse { fill: #DCCB9E; stroke: #4A3A24; stroke-width: 1.3; }
  .end path { fill: none; stroke: #4A3A24; stroke-width: .9; stroke-linecap: round; opacity: .9; }
  .top { top: 0; }
  .bottom::before { content: ''; position: absolute; left: 12px; right: 9px; top: -13px; height: 12px; background: linear-gradient(to top, rgba(20,12,4,.34), transparent); }   /* its shadow on the sheet above it */
  .bottom { bottom: 0; animation: travel var(--unroll) both; }
  @keyframes reveal { from { clip-path: inset(0 -8px calc(100% - 24px) -8px); } to { clip-path: inset(0 -8px 0 -8px); } }
  @keyframes travel { from { bottom: calc(100% - 36px); } to { bottom: 0; } }
  @media (prefers-reduced-motion: reduce) { .unroll, .bottom { animation: none; } }

  .x { position: absolute; right: 18px; top: 28px; width: 44px; height: 44px; display: grid; place-items: center; background: transparent; border: 0; padding: 0; cursor: pointer; }
</style>
