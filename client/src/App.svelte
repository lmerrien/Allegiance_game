<script lang="ts">
  // Point d'entrée du client.
  // Étape actuelle de la refonte: l'écran-titre est en Svelte; la table reste l'ancienne page (table.html),
  // en attendant que la carte, les pièces et le tiroir (version téléphone) soient portés ici.
  import { onMount } from 'svelte';
  import Splash from './components/Splash.svelte';
  import { api } from './lib/api';
  import type { Layout } from './lib/device';

  let ready = $state(false);

  const toTable = (query: string) => location.replace('/table.html' + query);

  onMount(async () => {
    const q = new URLSearchParams(location.search);
    // Lien de joueur d'une vraie partie (?seat=…&token=…): directement à la table.
    if (q.get('seat') && q.get('token')) return toTable(location.search);
    let demo = false;
    try { demo = (await api.demo.info()).demo; } catch { /* serveur injoignable: on montre quand même l'écran-titre */ demo = true; }
    if (!demo) return toTable(location.search);     // pas de démo: la table en spectateur
    ready = true;
  });

  function enter(seat: string, token: string, layout: Layout) {
    toTable('?' + new URLSearchParams({ seat, token, intro: '1', layout }).toString());
  }
</script>

{#if ready}
  <Splash onEnter={enter} />
{/if}
