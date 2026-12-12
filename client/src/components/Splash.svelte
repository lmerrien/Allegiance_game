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
  import { profile } from '../lib/profile';
  import { savedFree, saveFree, savedTurn, type FreeGame } from '../lib/free';
  const test = profile().splash === 'test';

  let { onEnter }: { onEnter: (seat: string, token: string, layout: Layout, g?: string, resume?: boolean) => void } = $props();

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

  let seats = $state<{ seat: string; index: number; name?: string; title?: string | null }[]>([]);
  let turn = $state<number | null>(null);
  onMount(async () => { try { const i = await api.demo.info(); seats = i.seats ?? []; turn = i.turn ?? null; } catch { /* un seul siège par défaut */ } });
  // One seat with a title (the guided demo): the guest is welcomed by that title, under its arms.
  const host = $derived(seats.length === 1 && seats[0].title ? seats[0] : null);
  // Free play: a private game against the computer. The device remembers it; its address also does.
  const freePlay = !!profile().freePlay;
  let mine = $state<FreeGame | null>(null);
  let mineTurn = $state<number | null>(null);
  let sure = $state(false);                        // "start a new one" asks twice
  onMount(async () => { const s = freePlay ? savedFree() : null; if (s) { mineTurn = await savedTurn(s); if (mineTurn) mine = s; } });
  function resumeFree() {
    if (busy || !mine) return;
    busy = true; leaving = true;
    const s = mine; setTimeout(() => onEnter(s.seat, s.token, 'phone', s.g, true), 650);
  }
  async function newFree() {
    if (busy) return;
    if (mine && !sure) { sure = true; return; }
    busy = true; error = '';
    try {
      const s = await api.free.create(); saveFree(s);
      leaving = true;
      setTimeout(() => onEnter(s.seat, s.token, 'phone', s.g), 650);
    } catch (e: any) { error = t.splash.demoDown + (e?.message || e); busy = false; }
  }
  const fixedLayout = profile().layout;           // the profile may fix the layout (the guided demo lives in the phone table)

  function pick(v: Layout) { layout = v; saveLayout(v); }

  async function enter(seat?: string) {
    if (busy) return;
    busy = true; error = '';
    try {
      const s = await api.demo.start(seat);
      leaving = true;
      setTimeout(() => onEnter(s.seat, s.token, (fixedLayout as Layout | null) ?? layout), 650);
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
        {#if test}<span class="stamp" aria-label={t.splash.testTag}>{t.splash.testTag}</span>{/if}
        <h1 aria-label="Allegiance" bind:offsetWidth={natW} bind:offsetHeight={natH} style="transform:scale({scale})">
          <IlluminatedA /><span class="rest" aria-hidden="true">llegiance</span>
        </h1>
      </div>

      <div class="below" bind:offsetHeight={restH}>
        <p class="sub">{test ? t.splash.testTagline : t.splash.tagline}</p>
        <svg class="rule" viewBox="0 0 420 14" aria-hidden="true">
          <path d="M0 7H170M250 7H420" stroke="#8a6a2a" stroke-width="1.2" />
          <path d="M210 1l7 6-7 6-7-6z" fill="#b8321f" stroke="#7a5a1e" />
          <circle cx="185" cy="7" r="2.6" fill="#b88a2a" /><circle cx="235" cy="7" r="2.6" fill="#b88a2a" />
        </svg>
        {#if host}
          <div class="welcome">
            <span class="arms">{@html (window as any).Pieces.armsSVG(host.index, (host.index * 137.508) % 360, 74)}</span>
            <p class="hail">{t.splash.welcome.replace('{0}', host.title!)}</p>
            {#if turn}<p class="when">{t.splash.turnIs.replace('{0}', String(turn))}</p>{/if}
          </div>
          <button class="enter" onclick={() => enter(host.seat)} disabled={busy}>{busy ? '…' : t.splash.takeSeat}</button>
        {:else if seats.length > 1}
          <p class="choose">{t.splash.choose}</p>
          <div class="seats">
            {#each seats as s (s.seat)}
              <button class="enter seat" onclick={() => enter(s.seat)} disabled={busy}>
                <span class="sw">{@html (window as any).Pieces.armsSVG(s.index, (s.index * 137.508) % 360, 24)}</span>{busy ? '…' : (s.name || t.splash.realm + ' ' + s.seat)}
              </button>
            {/each}
          </div>
          <p class="foot">{t.splash.neighbours}</p>
        {:else}
          <button class="enter" onclick={() => enter()} disabled={busy}>{busy ? '…' : t.splash.enter}</button>
        {/if}
        {#if error}<p class="err" role="alert">{error}</p>{/if}
        <p class="foot">{test ? t.splash.testFoot : host ? t.splash.guidedFoot : t.splash.foot}</p>
        {#if freePlay}
          <div class="free">
            {#if mine}
              <button class="own" onclick={resumeFree} disabled={busy}>{t.splash.freeResume.replace('{0}', String(mineTurn))}</button>
              <button class="again" onclick={newFree} disabled={busy}>{sure ? t.splash.freeSure : t.splash.freeAgain}</button>
            {:else}
              <button class="own" onclick={newFree} disabled={busy}>{t.splash.freeNew}</button>
              <p class="foot">{t.splash.freeFoot}</p>
            {/if}
          </div>
        {/if}
        {#if !fixedLayout}<p class="switch">
          {t.splash.layout}
          <button class:on={layout === 'table'} aria-pressed={layout === 'table'} onclick={() => pick('table')}>{t.splash.table}</button>
          ·
          <button class:on={layout === 'phone'} aria-pressed={layout === 'phone'} onclick={() => pick('phone')}>{t.splash.phone}</button>
        </p>{/if}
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
  .stamp {   /* test build: a red seal-wax stamp across the corner of the title */
    position: absolute; right: -10px; top: -6px; z-index: 2; transform: rotate(12deg);
    font: 700 clamp(14px, 2.4vw, 20px)/1 var(--title); letter-spacing: 3px; text-transform: uppercase;
    color: #8d2315; border: 2.5px solid #8d2315; border-radius: 4px; padding: 5px 10px 4px; background: rgba(246, 232, 194, 0.55);
  }
  h1 {
    position: absolute; left: 0; top: 0; margin: 0; display: inline-flex; align-items: center; gap: 2px;
    transform-origin: 0 0; white-space: nowrap; font-weight: 400;
  }
  .rest {
    font: 600 92px/1 var(--title); color: #2b1a0b; letter-spacing: 2px;
    margin-left: -4px; margin-top: 26px; text-shadow: 0 1px 0 #f6e8c2, 0 2px 3px rgba(80, 50, 10, 0.35);
  }
  .below { position: relative; display: flex; flex-direction: column; align-items: center; }
  .sub { font: italic 400 clamp(17px, 2.4vw, 24px) var(--text); color: #5a4220; margin: 6px 0 4px; }
  .rule { display: block; margin: 10px auto 22px; width: min(420px, 70vw); height: 14px; }
  .enter {
    font: 600 clamp(17px, 2.2vw, 22px) var(--title); color: #f6e8c2;
    background: radial-gradient(circle at 35% 30%, #c4402c, #8d2315 62%, #5f140b); border: 0; border-radius: 50% / 60%;
    padding: 16px 38px; min-height: 52px; cursor: pointer; letter-spacing: 1px;
    box-shadow: 0 5px 0 #4d0f07, 0 9px 14px rgba(0, 0, 0, 0.5), inset 0 2px 3px rgba(255, 200, 170, 0.35);
    transition: transform 0.12s; touch-action: manipulation;
  }
  .enter:hover { transform: translateY(-2px); }
  .enter:active { transform: translateY(3px); box-shadow: 0 2px 0 #4d0f07, 0 4px 8px rgba(0, 0, 0, 0.5); }
  .enter[disabled] { opacity: 0.6; cursor: wait; }
  .welcome { display: flex; flex-direction: column; align-items: center; margin: -6px 0 16px; }
  .arms { display: inline-flex; line-height: 0; filter: drop-shadow(0 2px 2px rgba(0,0,0,.45)); }
  .hail { font: 600 clamp(22px, 3.2vw, 30px) var(--title); color: #4d0f07; margin: 10px 0 2px; letter-spacing: .5px; }
  .when { font: italic 400 clamp(16px, 2vw, 19px) var(--text); color: #5a4220; margin: 2px 0 0; }
  .choose { font: italic 400 clamp(16px, 2vw, 20px) var(--text); color: #5a4220; margin: 0 0 10px; }
  .seats { display: flex; gap: 16px; flex-wrap: wrap; justify-content: center; }
  .seat { display: inline-flex; align-items: center; gap: 10px; padding: 14px 26px; }
  .sw { display: inline-flex; line-height: 0; flex: none; filter: drop-shadow(0 1px 1px rgba(0,0,0,.5)); }
  .foot { font: italic 14px var(--text); color: #7a6338; margin: 16px 0 0; }
  .free { display: flex; flex-direction: column; align-items: center; margin-top: 14px; }
  .free .foot { margin-top: 6px; }
  .own {
    font: 600 clamp(15px, 1.9vw, 18px) var(--title); color: #4d0f07; background: rgba(246, 232, 194, 0.55); cursor: pointer;
    border: 2px solid #8d2315; border-radius: 6px; padding: 10px 22px; min-height: 46px; touch-action: manipulation;
  }
  .own[disabled] { opacity: 0.6; cursor: wait; }
  .again { font: italic 14px var(--text); color: #7a6338; background: none; border: 0; min-height: 40px; cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
  .err { font: italic 15px var(--text); color: #8a2a1a; margin: 12px 0 0; }
  .switch { font: italic 14px var(--text); color: #7a6338; margin: 6px 0 0; }
  .switch button {
    font: inherit; color: inherit; background: none; border: 0; padding: 10px 4px; cursor: pointer;
    min-height: 44px; text-decoration: underline dotted; text-underline-offset: 3px;
  }
  .switch button.on { color: #6b2a1a; font-weight: 700; text-decoration: none; }

  /* téléphone en paysage: on resserre l'espace vertical */
  @media (max-height: 480px) {
    .sub { margin: 2px 0; font-size: 16px; }
    .rule { margin: 4px auto 10px; }
    .welcome { margin: -8px 0 8px; } .arms :global(svg) { width: 48px; height: 55px; } .hail { margin-top: 4px; }
    .enter { padding: 10px 30px; min-height: 44px; }
    .foot { margin-top: 6px; }
    .switch { margin-top: 0; }
    .switch button { padding: 6px 4px; min-height: 36px; }
    .free { flex-direction: row; gap: 12px; margin-top: 8px; } .free .foot { display: none; }
    .own { min-height: 38px; padding: 6px 16px; }
  }
</style>
