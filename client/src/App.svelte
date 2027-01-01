<script lang="ts">
  // Point d'entrée du client.
  // The title screen, then the game table, the same component on the phone and on the computer (`desk`). The old page (table.html) is only left for
  // a visitor without a seat.
  import { onMount } from 'svelte';
  import Splash from './components/Splash.svelte';
  import PhoneTable from './components/PhoneTable.svelte';
  import IntroVideo from './components/IntroVideo.svelte';
  import type { MapView } from './map/MapView';
  import { api } from './lib/api';
  import { currentLayout, type Layout } from './lib/device';
  import { loadProfile, profile } from './lib/profile';

  let ready = $state(false);
  let phone = $state<{ seat: string; token: string; intro: boolean; desk: boolean } | null>(null);   // the game table; desk = the computer's layout

  // Opening cinematic (profile `cinematic`, phone only): plays over the phone table while it loads; the table's own zoom to the
  // player's castle waits for it (`hold`). Not on a reload (the address no longer says `intro`), not with ?cine=0, not with reduced motion.
  let cine = $state(false);
  let hold: Promise<void> | null = $state(null);
  let release = () => {};
  let tableReady: Promise<MapView> | null = null;
  let tableUp = (_m: MapView) => {};
  function startCine() {
    hold = new Promise<void>((r) => (release = r));
    tableReady = new Promise<MapView>((r) => (tableUp = r));
    cine = true;
  }
  const wantsCine = () => {
    const p = profile();
    return !!p.cinematic && new URLSearchParams(location.search).get('cine') !== '0'
      && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  const toTable = (query: string) => location.replace('/table.html' + query);

  onMount(async () => {
    const prof = await loadProfile();               // demo, test or a real game: title screen, zoom, chips, drawer
    const q = new URLSearchParams(location.search);
    // Lien de joueur d'une vraie partie (?seat=…&token=…): directement à la table.
    if (q.get('seat') && q.get('token')) {
      const layout = prof.layout ?? (q.get('layout') as Layout | null) ?? currentLayout();   // a profile may fix the layout (guided demo: phone)
      phone = { seat: q.get('seat')!, token: q.get('token')!, intro: !!q.get('intro'), desk: layout !== 'phone' }; return;
    }
    let demo = false;
    try { demo = (await api.demo.info()).demo; } catch { /* serveur injoignable: on montre quand même l'écran-titre */ demo = true; }
    if (!demo) return toTable(location.search);     // pas de démo: la table en spectateur
    if (!prof.splash) {                              // profile without a title screen: straight to the table
      try { const s = await api.demo.start(); return enter(s.seat, s.token, prof.layout ?? currentLayout()); } catch { /* on montre l'écran-titre, qui dira l'erreur */ }
    }
    ready = true;
  });

  function enter(seat: string, token: string, layout: Layout) {
    history.replaceState(null, '', '?' + new URLSearchParams({ seat, token, layout }).toString());   // the address allows a reload
    if (layout === 'phone' && wantsCine()) startCine();                                              // the video is filmed for a tall screen
    ready = false; phone = { seat, token, intro: true, desk: layout !== 'phone' };
  }
</script>

{#if phone}
  <PhoneTable seat={phone.seat} token={phone.token} intro={phone.intro} desk={phone.desk} {hold} onReady={tableUp} />
  {#if cine && tableReady}<IntroVideo ready={tableReady} onDone={() => { cine = false; release(); }} />{/if}
{:else if ready}
  <Splash onEnter={enter} />
{/if}
