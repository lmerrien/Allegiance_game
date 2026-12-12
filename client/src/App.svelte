<script lang="ts">
  // Point d'entrée du client.
  // Étape actuelle de la refonte: l'écran-titre est en Svelte; la table reste l'ancienne page (table.html),
  // en attendant que la carte, les pièces et le tiroir (version téléphone) soient portés ici.
  import { onMount } from 'svelte';
  import Splash from './components/Splash.svelte';
  import PhoneTable from './components/PhoneTable.svelte';
  import IntroVideo from './components/IntroVideo.svelte';
  import type { MapView } from './map/MapView';
  import { api, setGame } from './lib/api';
  import { currentLayout, type Layout } from './lib/device';
  import { loadProfile, profile } from './lib/profile';

  let ready = $state(false);
  let phone = $state<{ seat: string; token: string; intro: boolean } | null>(null);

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
      if (layout === 'phone') { phone = { seat: q.get('seat')!, token: q.get('token')!, intro: !!q.get('intro') }; return; }
      return toTable(location.search);
    }
    let demo = false;
    try { demo = (await api.demo.info()).demo; } catch { /* serveur injoignable: on montre quand même l'écran-titre */ demo = true; }
    if (!demo) return toTable(location.search);     // pas de démo: la table en spectateur
    if (!prof.splash) {                              // profile without a title screen: straight to the table
      try { const s = await api.demo.start(); return enter(s.seat, s.token, prof.layout ?? currentLayout()); } catch { /* on montre l'écran-titre, qui dira l'erreur */ }
    }
    ready = true;
  });

  // g: a private free-play game. Its profile differs (no guide, a Close the turn button), and its address brings the player back to it.
  async function enter(seat: string, token: string, layout: Layout, g?: string, resume = false) {
    if (g) { setGame(g); await loadProfile(); layout = 'phone'; }
    if (layout === 'phone') {                         // la table du téléphone vit dans cette page; l'adresse permet de recharger
      history.replaceState(null, '', '?' + new URLSearchParams({ ...(g ? { g } : {}), seat, token, layout }).toString());
      if (!resume && wantsCine()) startCine();
      ready = false; phone = { seat, token, intro: true }; return;
    }
    toTable('?' + new URLSearchParams({ seat, token, intro: '1', layout }).toString());
  }
</script>

{#if phone}
  <PhoneTable seat={phone.seat} token={phone.token} intro={phone.intro} {hold} onReady={tableUp} />
  {#if cine && tableReady}<IntroVideo ready={tableReady} onDone={() => { cine = false; release(); }} />{/if}
{:else if ready}
  <Splash onEnter={enter} />
{/if}
