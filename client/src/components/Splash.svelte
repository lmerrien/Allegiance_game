<script lang="ts">
  // Écran-titre de la démo: table de bois, feuille à bord frangé, lettrine enluminée, bouton « Entrer dans le royaume ».
  // S'adapte à la largeur (téléphone portrait), à la hauteur (téléphone paysage) et à l'ordinateur.
  // Les textures (bois, parchemin) sont des images pré-rendues: pas de filtres SVG coûteux sur téléphone.
  import IlluminatedA from './IlluminatedA.svelte';
  import { deckle } from '../lib/deckle';
  import { api } from '../lib/api';
  import { onMount } from 'svelte';
  import { t as T } from '../lib/i18n';
  const t = T();
  import { currentLayout, saveLayout, type Layout } from '../lib/device';

  let { onEnter }: { onEnter: (seat: string, token: string, layout: Layout) => void } = $props();

  let W = $state(1024), H = $state(768);
  let natW = $state(0), natH = $state(0);        // taille naturelle du titre (avant mise à l'échelle)
  let restH = $state(0);                           // hauteur du reste du contenu
  let panelH = $state(0);
  let layout = $state<Layout>(currentLayout());
  let busy = $state(false), leaving = $state(false), error = $state('');

  const narrow = $derived(W < 520);
  const padX = $derived(narrow ? 18 : 44);
  const padY = $derived(narrow || H < 480 ? 20 : 34);
  const panelW = $derived(Math.min(860, W - 24));
  const scale = $derived.by(() => {
    if (!natW || !natH) return 1;
    const byW = (panelW - 2 * padX - 8) / natW;
    const byH = (H - 24 - 2 * padY - restH - 12) / natH;
    return Math.max(0.3, Math.min(1, byW, byH));
  });
  const minH = $derived(Math.min(520, H - 24));
  const edge = $derived(deckle(panelW, panelH || minH));

  let seats = $state<{ seat: string; index: number }[]>([]);
  onMount(async () => { try { seats = (await api.demo.info()).seats ?? []; } catch { /* un seul siège par défaut */ } });
  const swatch = (i: number) => `hsl(${((i * 137.508) % 360).toFixed(1)} 58% 47%)`;   // même teinte que la bannière du royaume sur la carte

  function pick(v: Layout) { layout = v; saveLayout(v); }

  async function enter(seat?: string) {
    if (busy) return;
    busy = true; error = '';
    try {
      const s = await api.demo.start(seat);
      leaving = true;
      setTimeout(() => onEnter(s.seat, s.token, layout), 650);
    } catch (e: any) {
      error = t.splash.demoDown + (e?.message || e);
      busy = false;
    }
  }
</script>

<svelte:window bind:innerWidth={W} bind:innerHeight={H} />

<div class="splash" class:leaving>
  <img class="wood" src="/img/wood.jpg" alt="" />
  <div class="shadow" style="width:{panelW}px">
    <div class="panel" bind:offsetHeight={panelH}
         style="min-height:{minH}px; clip-path:path('{edge}'); padding:{padY}px {padX}px">
      <svg class="sheet" viewBox="0 0 {panelW} {panelH || minH}" preserveAspectRatio="none" aria-hidden="true">
        <image href="/img/parchment.jpg" x="0" y="0" width={panelW} height={panelH || minH} preserveAspectRatio="none" />
        <path d={edge} fill="none" stroke="#5A3A12" stroke-width="22" opacity=".28" />
        <path d={edge} fill="none" stroke="#2E1C08" stroke-width="2" opacity=".5" />
      </svg>

      <div class="titlebox" style="width:{natW * scale}px; height:{natH * scale}px">
        <h1 aria-label="Allégeance" bind:offsetWidth={natW} bind:offsetHeight={natH} style="transform:scale({scale})">
          <IlluminatedA /><span class="rest" aria-hidden="true">llégeance</span>
        </h1>
      </div>

      <div class="below" bind:offsetHeight={restH}>
        <p class="sub">{t.splash.tagline}</p>
        <svg class="rule" viewBox="0 0 420 14" aria-hidden="true">
          <path d="M0 7H170M250 7H420" stroke="#8a6a2a" stroke-width="1.2" />
          <path d="M210 1l7 6-7 6-7-6z" fill="#b8321f" stroke="#7a5a1e" />
          <circle cx="185" cy="7" r="2.6" fill="#b88a2a" /><circle cx="235" cy="7" r="2.6" fill="#b88a2a" />
        </svg>
        {#if seats.length > 1}
          <p class="choose">{t.splash.choose}</p>
          <div class="seats">
            {#each seats as s (s.seat)}
              <button class="enter seat" onclick={() => enter(s.seat)} disabled={busy}>
                <span class="sw" style="background:{swatch(s.index)}"></span>{busy ? '…' : t.splash.realm + ' ' + s.seat}
              </button>
            {/each}
          </div>
          <p class="foot">{t.splash.neighbours}</p>
        {:else}
          <button class="enter" onclick={() => enter()} disabled={busy}>{busy ? '…' : t.splash.enter}</button>
        {/if}
        {#if error}<p class="err" role="alert">{error}</p>{/if}
        <p class="foot">{t.splash.foot}</p>
        <p class="switch">
          {t.splash.layout}
          <button class:on={layout === 'table'} aria-pressed={layout === 'table'} onclick={() => pick('table')}>{t.splash.table}</button>
          ·
          <button class:on={layout === 'phone'} aria-pressed={layout === 'phone'} onclick={() => pick('phone')}>{t.splash.phone}</button>
        </p>
      </div>
    </div>
  </div>
</div>

<style>
  .splash {
    position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
    background: #2A1C10; transition: opacity 0.65s ease;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
  .splash.leaving { opacity: 0; pointer-events: none; }
  .wood { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .shadow { position: relative; filter: drop-shadow(8px 10px 14px rgba(0, 0, 0, 0.55)); }
  .panel {
    position: relative; box-sizing: border-box; display: flex; flex-direction: column; align-items: center;
    justify-content: center; color: #3b2a14; text-align: center;
  }
  .sheet { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .titlebox { position: relative; flex: none; }
  h1 {
    position: absolute; left: 0; top: 0; margin: 0; display: inline-flex; align-items: center; gap: 2px;
    transform-origin: 0 0; white-space: nowrap; font-weight: 400;
  }
  .rest {
    font: 400 92px/1 'Uncial Antiqua', 'IM Fell English', serif; color: #2b1a0b; letter-spacing: 2px;
    margin-left: -4px; margin-top: 26px; text-shadow: 0 1px 0 #f6e8c2, 0 2px 3px rgba(80, 50, 10, 0.35);
  }
  .below { position: relative; display: flex; flex-direction: column; align-items: center; }
  .sub { font: italic 500 clamp(17px, 2.4vw, 24px) 'Cormorant Garamond', 'IM Fell English', serif; color: #5a4220; margin: 6px 0 4px; }
  .rule { display: block; margin: 10px auto 22px; width: min(420px, 70vw); height: 14px; }
  .enter {
    font: 400 clamp(17px, 2.2vw, 22px) 'Uncial Antiqua', 'IM Fell English', serif; color: #f6e8c2;
    background: radial-gradient(circle at 35% 30%, #c4402c, #8d2315 62%, #5f140b); border: 0; border-radius: 50% / 60%;
    padding: 16px 38px; min-height: 52px; cursor: pointer; letter-spacing: 1px;
    box-shadow: 0 5px 0 #4d0f07, 0 9px 14px rgba(0, 0, 0, 0.5), inset 0 2px 3px rgba(255, 200, 170, 0.35);
    transition: transform 0.12s; touch-action: manipulation;
  }
  .enter:hover { transform: translateY(-2px); }
  .enter:active { transform: translateY(3px); box-shadow: 0 2px 0 #4d0f07, 0 4px 8px rgba(0, 0, 0, 0.5); }
  .enter[disabled] { opacity: 0.6; cursor: wait; }
  .choose { font: italic 500 clamp(16px, 2vw, 20px) 'Cormorant Garamond', 'IM Fell English', serif; color: #5a4220; margin: 0 0 10px; }
  .seats { display: flex; gap: 16px; flex-wrap: wrap; justify-content: center; }
  .seat { display: inline-flex; align-items: center; gap: 10px; padding: 14px 26px; }
  .sw { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #f6e8c2; box-shadow: 0 0 0 1px rgba(0, 0, 0, .45); flex: none; }
  .foot { font: italic 14px 'IM Fell English', serif; color: #7a6338; margin: 16px 0 0; }
  .err { font: italic 15px 'IM Fell English', serif; color: #8a2a1a; margin: 12px 0 0; }
  .switch { font: italic 14px 'IM Fell English', serif; color: #7a6338; margin: 6px 0 0; }
  .switch button {
    font: inherit; color: inherit; background: none; border: 0; padding: 10px 4px; cursor: pointer;
    min-height: 44px; text-decoration: underline dotted; text-underline-offset: 3px;
  }
  .switch button.on { color: #6b2a1a; font-weight: 700; text-decoration: none; }

  /* téléphone en paysage: on resserre l'espace vertical */
  @media (max-height: 480px) {
    .sub { margin: 2px 0; font-size: 16px; }
    .rule { margin: 4px auto 10px; }
    .enter { padding: 10px 30px; min-height: 44px; }
    .foot { margin-top: 6px; }
    .switch { margin-top: 0; }
    .switch button { padding: 6px 4px; min-height: 36px; }
  }
</style>
