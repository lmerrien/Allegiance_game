<script lang="ts">
  // The guide's card in a scripted demo: a small sheet of the map's paper pinned at the top of the table.
  // It never blocks the map: the guest keeps playing under it, and can fold it into a tab.
  import { t as T } from '../lib/i18n';
  import type { GuideCard } from '../lib/guide';
  const t = T();

  let { card, onnext, onshow, lowered = false }: { card: GuideCard; onnext: () => void; onshow: (who: 'foe' | 'ally' | 'drawer') => void; lowered?: boolean } = $props();   // lowered: the table's own Close-the-turn button sits at the top right, the guide steps below it

  let folded = $state(false);
  let lastId = '';
  $effect(() => { if (card.id !== lastId) { lastId = card.id; folded = false; } });   // a new step always unfolds the guide
</script>

{#if folded}
  <button class="tab" class:low={lowered} aria-label={t.guide.open} onclick={() => (folded = false)}>
    <span class="cap">{t.guide.label[0]}</span>{t.guide.label.slice(1)}
  </button>
{:else}
  <section class="guide" class:low={lowered} aria-live="polite" aria-label={t.guide.label}>
    <button class="fold" aria-label={t.guide.hide} onclick={() => (folded = true)}>–</button>
    <h3><span class="cap">{card.title[0]}</span>{card.title.slice(1)}</h3>
    {#each card.lines as l}<p>{l}</p>{/each}
    {#if card.progress}
      <div class="prog" aria-label={t.guide.of.replace('{0}', String(card.progress[0])).replace('{1}', String(card.progress[1]))}>
        {#each Array(card.progress[1]) as _, i}<span class="dot" class:on={i < card.progress[0]}></span>{/each}
      </div>
    {/if}
    {#if card.id === 'playing'}<div class="sand" aria-hidden="true"></div>{/if}
    {#if card.next || card.show}
      <div class="acts">
        {#if card.show}<button class="ink" onclick={() => onshow(card.show!)}>{t.guide.showMe}</button>{/if}
        {#if card.next}<button class="wax" onclick={onnext}>{card.next}</button>{/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  .guide { position: absolute; left: 50%; top: calc(8px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 6;
    width: min(440px, calc(100% - 20px)); box-sizing: border-box; padding: 12px 16px 13px; color: #2E2112;
    background: url(/img/parchment.jpg) center/cover, #F4EAD0; border: 1px solid #6B4A20; border-radius: 3px 5px 4px 6px;
    box-shadow: 0 6px 16px #000a, inset 0 0 18px #8a6a3440; font: 15.5px/1.38 var(--text);
    animation: lay .25s cubic-bezier(.3,.7,.3,1) both; }
  h3 { margin: 0 26px 4px 0; font: 600 20px/1.2 var(--title); color: #4d0f07; letter-spacing: .3px; }
  .cap { font-family: var(--initial); color: #8E1A0E; font-size: 1.2em; margin-right: 1px; }
  p { margin: 5px 0 0; }
  .fold { position: absolute; right: 6px; top: 2px; width: 34px; height: 34px; background: none; border: 0; font: 600 24px var(--title); color: #4d0f07; cursor: pointer; }
  .prog { display: flex; gap: 7px; margin-top: 9px; }
  .dot { width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid #6B4A20; background: #F4EAD0aa; transition: background .25s; }
  .dot.on { background: radial-gradient(circle at 35% 30%, #c4402c, #8d2315 62%, #5f140b); border-color: #4d0f07; }
  .acts { display: flex; gap: 10px; justify-content: flex-end; margin-top: 10px; }
  .acts button { min-height: 40px; padding: 8px 16px; font: 600 16px var(--title); cursor: pointer; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .wax { color: #F6ECCB; background: #8E1A0E; border: 1.3px solid #4d0f07; box-shadow: 0 2px 0 #4d0f07; }
  .ink { color: #2E2112; background: #F4E8C244; border: 1.3px solid #4A3A24; }
  .sand { height: 4px; margin-top: 10px; border-radius: 2px; background: #6B4A2033; overflow: hidden; position: relative; }
  .sand::after { content: ''; position: absolute; inset: 0; width: 0; background: #8E1A0E; animation: pour 40s linear forwards; }
  .tab { position: absolute; right: 10px; top: calc(8px + env(safe-area-inset-top)); z-index: 6; padding: 6px 12px 7px; min-height: 40px;
    background: url(/img/parchment.jpg) center/cover, #F4EAD0; border: 1px solid #6B4A20; border-radius: 3px; box-shadow: 0 3px 9px #000a;
    font: 600 17px var(--title); color: #4d0f07; cursor: pointer; }
  .guide.low, .tab.low { top: calc(68px + env(safe-area-inset-top)); }
  @keyframes lay { from { opacity: 0; transform: translate(-50%, -8px); } to { opacity: 1; transform: translate(-50%, 0); } }
  @keyframes pour { to { width: 100%; } }
  @media (prefers-reduced-motion: reduce) { .guide { animation: none; } }
</style>
