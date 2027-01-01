<script lang="ts">
  import RollShadow from './RollShadow.svelte';
  // The Agreements menu (profile feature `agreements`; design: "Allegiance — negotiation screen"). Nothing here that is not a scroll:
  // the scrolls lie directly on the map, which is dimmed. The first is the Roll of Pacts (the diplomatic pacts, by player, no payments);
  // then one closed scroll per negotiated agreement, newest first, showing the other player, the turn it began and the turn it ends,
  // with a wax seal (cracked when broken). A tap unrolls it where it lies. Past agreements are darker, tied with a cord, with no seal.
  // Tapping the map around the scrolls puts them away. The game only keeps agreements; it does not enforce them.
  import type { Agreement } from '../lib/api';
  import { PAPER, PW, PH } from '../lib/paper';
  import { realmName } from '../lib/names';
  import { viewAgreement } from '../lib/offer';
  import { hueDeg } from '../map/MapView';
  import { t as T } from '../lib/i18n';
  const t = T().agree;

  let { seat, state: game, keys, agreements, turn, onclose }:
    { seat: string; state: any; keys: string; agreements: Agreement[]; turn: number; onclose: () => void } = $props();

  const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((a, x, i) => a.replaceAll(`{${i}}`, String(x)), s);
  const rn = (k: string) => realmName(game, k);
  const arms = (k: string) => { const i = Math.max(0, keys.indexOf(k)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };

  const views = $derived([...agreements].sort((a, b) => b.id - a.id).map((a) => viewAgreement(a, seat, turn, rn)));
  const live = $derived(views.filter((v) => !v.past));
  const byPlayer = $derived.by(() => {
    const m = new Map<string, { other: string; deals: { what: string; who: string; span: string; id: number; broken: boolean }[] }>();
    for (const v of live) for (const c of v.clauses) if (c.diplomatic) {
      if (!m.has(v.other)) m.set(v.other, { other: v.other, deals: [] });
      m.get(v.other)!.deals.push({ what: c.what, who: c.who, span: v.span, id: v.id, broken: v.broken });
    }
    return [...m.values()];
  });

  let open = $state<string | null>(null);                              // 'roll' or an agreement id
  const toggle = (id: string) => (open = open === id ? null : id);
  function show(id: string) { open = id; setTimeout(() => document.querySelector(`[data-scroll="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600); }
  function key(e: KeyboardEvent) { if (e.key === 'Escape') onclose(); }
</script>

<svelte:window onkeydown={key} />

<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <filter id="scroll-deckle" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency="0.03 0.045" numOctaves="2" seed="7" result="a" />
    <feDisplacementMap in="SourceGraphic" in2="a" scale="9" xChannelSelector="R" yChannelSelector="G" result="d" /><feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed="3" result="b" />
    <feDisplacementMap in="d" in2="b" scale="3" xChannelSelector="G" yChannelSelector="R" /></filter>
</svg>

{#snippet ends()}
  {#each ['l', 'r'] as side}
    <svg class="end {side}" viewBox="0 0 14 24" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="7" cy="12" rx="6" ry="11.2" fill="#DCCB9E" stroke="#4A3A24" stroke-width="1.3" vector-effect="non-scaling-stroke" />
      <path d="M7.4 12.2c-.9-.9.3-2.6 1.4-1.5 1.5 1.6-.1 5.1-2.3 4.3-2.9-1.1-3.1-7-.1-8.7 3.1-1.6 5.5 2.2 4.900 6.2" fill="none" stroke="#4A3A24" stroke-width=".9" vector-effect="non-scaling-stroke" stroke-linecap="round" /></svg>
  {/each}
{/snippet}
{#snippet rule()}<span class="rule" aria-hidden="true"></span>{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <h2 class="sr">{t.title}</h2>
  <div class="col" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
    <div class="doc" data-scroll="roll">
      <RollShadow size={62} /><button class="roll cyl" aria-expanded={open === 'roll'} onclick={() => toggle('roll')}>
        {@render ends()}
        <span class="txt"><span class="nm big">{t.roll}</span><span class="sub">{byPlayer.length ? t.rollSub : t.rollNone}</span></span>
        <span class="ribbon blue"></span>
        <svg class="seal" width="46" height="46" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#d8ab3f" stroke="#6e5013" stroke-width="2" /><path d="M11 26L10 14L16 19L20 11L24 19L30 14L29 26Z" fill="#fbe7a6" stroke="#6e5013" stroke-width="1.5" stroke-linejoin="round" /></svg>
      </button>
      {#if open === 'roll'}
        <div class="unroll"><div class="clip"><div class="sheet"><span class="sheetbg" aria-hidden="true"></span>
          <div class="in">
            {#each byPlayer as p}
              {@render rule()}
              <div class="who"><img src={arms(p.other)} alt="" /><h3>{rn(p.other)}</h3></div>
              {#each p.deals as d}
                <button class="deal" onclick={() => show(String(d.id))}>
                  <span class="d1"><span class="nm">{d.what}</span><span class="it">{d.who} · {d.span}</span></span>
                  {#if d.broken}<span class="pill bad">{T().agree.statusBroken}</span>{/if}<span aria-hidden="true" class="chev">›</span></button>
              {/each}
            {:else}<p class="it">{t.rollNone}</p>{/each}
          </div></div>
          <div class="roll foot"><RollShadow size={24} />{@render ends()}</div></div></div>
      {/if}
    </div>

    {#each views as v (v.id)}
      <div class="doc" data-scroll={v.id}>
        <RollShadow size={62} /><button class="roll cyl" class:past={v.past} aria-expanded={open === String(v.id)} aria-label={fill(t.with, rn(v.other), v.span)} onclick={() => toggle(String(v.id))}>
          {@render ends()}
          <span class="txt"><span class="who"><img src={arms(v.other)} alt="" /><span class="nm big">{rn(v.other)}</span></span><span class="sub">{v.span}</span></span>
          {#if v.past}
            <span class="cord"></span><span class="knot"></span>
          {:else}
            <span class="ribbon red"></span>
            <svg class="seal" width="46" height="46" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3Q27 1 30 7Q38 8 36 16Q40 23 34 28Q34 37 25 35Q19 41 13 35Q4 36 5 27Q-1 21 5 16Q4 7 13 8Q15 3 20 3Z" fill="#9b2a1c" stroke="#5e170f" stroke-width="2" />
              <circle cx="20" cy="20" r="9.5" fill="none" stroke="#5e170f" stroke-width="2" /><path d="M20 13L25 20L20 27L15 20Z" fill="#c4503c" />
              {#if v.broken}<path d="M23 1L17 13L24 19L15 27L20 39" fill="none" stroke="#EAD9A8" stroke-width="3.5" stroke-linejoin="round" />{/if}</svg>
          {/if}
        </button>
        {#if open === String(v.id)}
          <div class="unroll"><div class="clip"><div class="sheet"><span class="sheetbg" aria-hidden="true"></span>
            <div class="in">
              <div class="head"><span class="it">{fill(t.signed, v.span.match(/\d+/)?.[0] ?? '')} · {v.until}</span><span class="pill" class:bad={v.broken} class:soon={v.soon}>{v.status}</span></div>
              {@render rule()}
              <h3>{t.clauses}</h3>
              {#each v.clauses as c}<div class="clause"><span class="nm">{c.what}</span><span class="it">{c.who}</span></div>{/each}
            </div>
            <div class="roll foot"><RollShadow size={24} />{@render ends()}</div></div></div></div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .veil { position: absolute; inset: 0; z-index: 6; background: rgba(28,19,10,.42); overflow-y: auto; scrollbar-width: none; animation: fade .2s ease both; }
  .col { min-height: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; padding: calc(40px + env(safe-area-inset-top)) 10px 140px; max-width: 460px; margin: 0 auto; }

  /* On the computer's table: at the left side of the map, which stays in use. */
  :global(.desk .docs) .veil { left: 32px; right: auto; width: 530px; max-width: calc(100% - 64px); background: none; pointer-events: none; }
  :global(.desk .docs) .col { padding: 42px 60px 50px 10px; max-width: none; margin: 0; } :global(.desk .docs) .doc { pointer-events: auto; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  /* The shadows of the rolls lie on the map, under all the scrolls. */
  .col { isolation: isolate; }
  .doc { position: relative; flex: none; margin: 0 6px; color: #2E2112; font: 16px/1.3 var(--text); }
  .roll { position: relative; display: block; box-sizing: border-box; border-top: 1.3px solid #4A3A24; border-bottom: 1.3px solid #4A3A24;
    background: linear-gradient(rgba(122,84,32,.42), rgba(255,250,232,.28) 30%, rgba(122,84,32,.06) 55%, rgba(74,48,16,.5)), url(/img/map-paper.jpg); background-size: 100% 100%, 520px 910px; }
  .cyl { width: 100%; height: 62px; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; z-index: 2; border-left: 0; border-right: 0; text-align: left; }
  .cyl.past { filter: brightness(.84) saturate(.75); }
  :global(.end) { position: absolute; top: -1.3px; height: calc(100% + 2.6px); width: 14px; overflow: visible; }
  :global(.end.l) { left: -6px; } :global(.end.r) { right: -6px; transform: scaleX(-1); }
  .txt { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; padding: 0 100px 0 24px; }
  .who { display: flex; align-items: center; gap: 8px; } .who img { width: 22px; height: 26px; flex: none; }
  .nm { font: 600 17px var(--title); } .nm.big { font-size: 23px; line-height: 1; } .sub { font-style: italic; font-size: 15px; white-space: nowrap; } .it { font-style: italic; font-size: 14px; }
  .ribbon { position: absolute; top: -1px; bottom: -1px; right: 50px; width: 12px; border-left: 1px solid #4A3A24; border-right: 1px solid #4A3A24; box-shadow: 0 0 4px rgba(0,0,0,.4); }
  .ribbon.red { background: #8E2A1C; } .ribbon.blue { background: #27456e; }
  .seal { position: absolute; right: 33px; top: 7px; display: block; filter: drop-shadow(1.6px -1.5px 1.5px rgba(20,12,4,.5)); }
  .cord { position: absolute; top: -1px; bottom: -1px; right: 54px; width: 6px; background: #6b4a2a; border-left: 1px solid #3a2a18; border-right: 1px solid #3a2a18; }
  .knot { position: absolute; right: 48px; top: 22px; width: 18px; height: 16px; border-radius: 50%; background: #7b5733; border: 1px solid #3a2a18; }
  .unroll { display: grid; grid-template-rows: 1fr; animation: unroll .55s cubic-bezier(.35,.7,.3,1); }
  .clip { min-height: 0; overflow: hidden; overflow: visible clip; padding: 0 8px 16px; }
  .sheet { position: relative; margin: -10px 12px 0; padding: 24px 18px 34px; }
  .sheetbg { position: absolute; inset: 0; background: url(/img/map-paper.jpg); background-size: 520px 910px; border: 1.3px solid #4A3A24; box-shadow: inset 0 0 16px 4px rgba(138,106,52,.45); filter: url(#scroll-deckle) var(--cast); }
  .in { position: relative; display: flex; flex-direction: column; gap: 9px; }
  .foot { position: absolute; left: -4px; right: -4px; bottom: -12px; height: 24px; margin: 0; }   /* the bottom rod straddles the sheet's lower edge; it must never lie over the text */
  .foot::before { content: ''; position: absolute; left: 6px; right: 4px; top: -13px; height: 12px; background: linear-gradient(to top, rgba(20,12,4,.34), transparent); }
  .rule { display: block; flex: none; height: 6px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='6' preserveAspectRatio='none' viewBox='0 0 400 6'%3E%3Cpath d='M1 3.4C60 2 110 4.4 170 3S290 1.8 399 3.2' fill='none' stroke='%234A3A24' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
  h3 { margin: 0; font: 600 19px var(--title); } .who h3 { font-size: 21px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .pill { padding: 2px 8px; border-radius: 10px; font-size: 13px; white-space: nowrap; background: #d5e3bd; color: #23401a; }
  .pill.soon { background: #f3d27a; color: #3b2a00; } .pill.bad { background: #9b2a1c; color: #F6ECCB; }
  .clause { display: flex; flex-direction: column; line-height: 1.2; }
  .deal { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 2px 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
  .d1 { flex: 1; display: flex; flex-direction: column; line-height: 1.15; } .chev { font-size: 22px; }
  button:focus-visible { outline: 2px solid #8E2A1C; outline-offset: 2px; }
  @keyframes unroll { from { grid-template-rows: 0fr; } to { grid-template-rows: 1fr; } }
  @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .unroll, .veil { animation: none; } }
</style>
