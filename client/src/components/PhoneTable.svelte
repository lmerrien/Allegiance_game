<script lang="ts">
  // La table du téléphone: la carte occupe tout l'écran; cinq objets rangés dans un tiroir de bois.
  // Les ordres se donnent sur la carte (tirer une armée); le tiroir ne sert qu'aux documents.
  import { onMount, onDestroy } from 'svelte';
  import { api, type GameState, type Order } from '../lib/api';
  import { MapView, hue } from '../map/MapView';

  let { seat, token, intro = false }: { seat: string; token: string; intro?: boolean } = $props();

  type Prop = 'book' | 'scroll' | 'pile' | 'clock' | 'chest';
  const PROPS: { id: Prop; img: string; label: string }[] = [
    { id: 'book', img: 'book', label: 'Vassaux' },
    { id: 'scroll', img: 'scroll', label: 'Actes' },
    { id: 'pile', img: 'pile', label: 'Dépêches' },
    { id: 'clock', img: 'clock', label: 'Horloge' },
    { id: 'chest', img: 'chest', label: 'Trésor' },
  ];

  let canvas: HTMLCanvasElement;
  let map: MapView | null = null;
  let S = $state<GameState | null>(null);
  let keys = $state('');
  let orders = $state<Order[]>([]);
  let sheet = $state<Prop | null>(null);
  let open = $state(true);
  let status = $state('');
  let saving = $state(false);
  let busy = $state(false);
  let now = $state(Date.now());
  let replayable = $state(false);
  let timer = 0, saveT = 0;

  const myIndex = $derived(keys.indexOf(seat));
  const left = $derived.by(() => {
    if (!S?.deadline) return '';
    const ms = Date.parse(S.deadline) - now;
    if (ms <= 0) return 'clôture imminente';
    const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
  });
  const me = $derived(S?.state.led?.players?.[seat]);
  const armies = $derived(S ? S.state.discs.filter((d: any) => d.owner === seat) : []);
  const moveOrders = $derived(orders.filter((o) => o.op === 'move'));
  const land = $derived(map && myIndex >= 0 ? Math.round((map.landByRealm[myIndex + 1] || 0) / 64) : 0);

  function badge(p: Prop): number { return p === 'scroll' ? orders.length : 0; }

  function persist(list: Order[]) {
    orders = list;
    clearTimeout(saveT);
    saveT = window.setTimeout(async () => {
      saving = true;
      try { await api.sendOrders(seat, token, list, S?.turn); status = ''; }
      catch (e: any) { status = 'Ordres non enregistrés : ' + e.message; }
      finally { saving = false; }
    }, 350);
  }

  async function load(animate = false) {
    const [st, mine] = await Promise.all([api.state(), api.orders(seat, token).catch(() => ({ turn: 0, orders: [] as Order[] }))]);
    S = st;
    orders = mine.turn === st.turn ? mine.orders : [];
    map!.setState(st, keys, animate);
    map!.setOrders(orders);
  }

  onMount(async () => {
    const meta = await api.meta();
    keys = meta.realms || '';
    map = new MapView(canvas, {
      seat, maxScale: 40, maxTiles: 90,
      onOrders: persist,
      onTouchMap: () => { if (open) open = false; sheet = null; },
    });
    await map.loadTiles();
    await load();
    if (intro) map.intro(3600, 26); else map.centreOnSeat(26);
    timer = window.setInterval(() => (now = Date.now()), 15000);
  });
  onDestroy(() => { clearInterval(timer); clearTimeout(saveT); map?.destroy(); });

  function pick(p: Prop) { sheet = sheet === p ? null : p; }

  async function endTurn() {
    if (busy) return; busy = true; status = 'Les seigneurs marchent…';
    try { clearTimeout(saveT); await api.sendOrders(seat, token, orders, S?.turn); await api.demo.resolve(token); await load(true); replayable = !!map?.canReplay; status = ''; sheet = null; open = false; }
    catch (e: any) { status = e.message; } finally { busy = false; }
  }
  async function restart() {
    if (busy) return; busy = true;
    try { const s = await api.demo.reset(); location.replace('/?' + new URLSearchParams({ seat: s.seat, token: s.token, layout: 'phone', intro: '1' })); }
    catch (e: any) { status = e.message; busy = false; }
  }
  function cancelOrder(o: Order) { if (o.army) map?.cancelMove(o.army); orders = map!.orders; }
</script>

<div class="root">
  <canvas bind:this={canvas}></canvas>

  <div class="tag">
    {#if myIndex >= 0}<i style="background:{hue(myIndex)}"></i>{/if}
    <b>Tour {S?.turn ?? '…'}</b><span>siège {seat}{left ? ' · ' + left : ''}</span>
    {#if saving}<em>♦</em>{/if}
  </div>
  <div class="btns">
    {#if replayable}<button class="replay" disabled={busy} onclick={() => { sheet = null; open = false; map?.replay(); }}>↻ Revoir</button>{/if}
    <button class="exec" disabled={busy || !S} onclick={endTurn}>{busy ? 'Les seigneurs marchent…' : 'Exécuter le tour'}</button>
  </div>
  {#if status && !busy}<div class="status">{status}</div>{/if}

  {#if sheet}
    <div class="sheet" role="dialog">
      <button class="x" aria-label="Fermer" onclick={() => (sheet = null)}>×</button>
      {#if sheet === 'scroll'}
        <h2>Actes du tour</h2>
        {#if moveOrders.length === 0 && orders.length === 0}
          <p class="soon">Aucun ordre. Touche une de tes armées, puis touche la carte pour la faire marcher.</p>
        {:else}
          <ul>
            {#each orders as o}
              <li><span>{o.op === 'move' ? 'Marche' : 'Revendication'} · {o.army}</span>
                {#if o.op === 'move'}<button onclick={() => cancelOrder(o)}>annuler</button>{/if}</li>
            {/each}
          </ul>
          <p class="soon">Les ordres sont enregistrés à mesure. Tu peux les changer jusqu'à la clôture.</p>
        {/if}
      {:else if sheet === 'chest'}
        <h2>Trésor</h2>
        <div class="row"><span>Trésor</span><b>{me ? me.treasury : '?'} écus</b></div>
        <div class="row"><span>Armées</span><b>{armies.length}</b></div>
        <div class="row"><span>Terres</span><b>{land} d²</b></div>
        <p class="soon">Revenus, entretien et virements viendront ici.</p>
      {:else if sheet === 'pile'}
        <h2>Dépêches · tour {S?.turn}</h2>
        {#if S?.report?.length}<ul>{#each S.report as l}<li>{l}</li>{/each}</ul>
        {:else}<p class="soon">Rien à signaler pour le dernier tour.</p>{/if}
      {:else if sheet === 'book'}
        <h2>Vassaux</h2>
        <p class="soon">Le registre des vassaux (liège, serments, tribut, levées) viendra ici.</p>
      {:else if sheet === 'clock'}
        <h2>Horloge</h2>
        <div class="row"><span>Tour</span><b>{S?.turn}</b></div>
        <div class="row"><span>Clôture</span><b>{left || '—'}</b></div>
        <button class="big" disabled={busy} onclick={endTurn}>{busy ? 'Les seigneurs marchent…' : 'Clore le tour'}</button>
        <button class="small" disabled={busy} onclick={restart}>Recommencer la démo</button>
      {/if}
    </div>
  {/if}

  <div class="drawer" class:open>
    <button class="lip" aria-label={open ? 'Ranger le tiroir' : 'Ouvrir le tiroir'} onclick={() => (open = !open)}>
      <span class="knob"></span>
      {#if !open && orders.length}<span class="cnt">{orders.length}</span>{/if}
    </button>
    <div class="shelf">
      {#each PROPS as p}
        <button class="prop" class:on={sheet === p.id} onclick={() => pick(p.id)}>
          <img src={`/img/props/${p.img}.png`} alt="" draggable="false" />
          {#if badge(p.id)}<span class="b">{badge(p.id)}</span>{/if}
          <span class="l">{p.id === 'clock' && left ? left : p.label}</span>
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  .root { position: fixed; inset: 0; overflow: hidden; background: #2A1C10; color: #2E2112; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .tag { position: absolute; left: 10px; top: calc(10px + env(safe-area-inset-top)); display: flex; gap: 8px; align-items: center; padding: 6px 12px;
    background: #F4EAD0ee; border: 1px solid #6B4A20; border-radius: 3px; font: 15px 'IM Fell English', serif; box-shadow: 0 2px 8px #0008; pointer-events: none; }
  .tag i { width: 12px; height: 12px; border-radius: 50%; border: 1px solid #0006; }
  .tag span { opacity: .8; font-size: 13px; } .tag em { color: #8A6420; font-style: normal; }
  .btns { position: absolute; right: 10px; top: calc(10px + env(safe-area-inset-top)); display: flex; gap: 8px; align-items: stretch; }
  .replay { padding: 8px 10px; font: 15px 'IM Fell English', serif; color: #4d0f07; background: #F4EAD0ee; border: 1px solid #6B4A20; border-radius: 3px; box-shadow: 0 3px 0 #6B4A20, 0 4px 10px #0008; }
  .replay:active { transform: translateY(2px); box-shadow: 0 1px 0 #6B4A20; } .replay[disabled] { opacity: .6; }
  .exec { padding: 8px 12px; max-width: 46vw; font: 15px 'Uncial Antiqua', serif; line-height: 1.15; color: #F4EAD0;
    background: #8E1A0E; border: 1px solid #4d0f07; border-radius: 3px; box-shadow: 0 3px 0 #4d0f07, 0 4px 10px #0008; }
  .exec:active { transform: translateY(2px); box-shadow: 0 1px 0 #4d0f07; } .exec[disabled] { opacity: .75; }
  .status { position: absolute; left: 50%; top: calc(56px + env(safe-area-inset-top)); transform: translateX(-50%); background: #4d0f07ee; color: #F4EAD0; padding: 6px 12px; border-radius: 3px; font-size: 14px; }

  .drawer { position: absolute; left: 0; right: 0; bottom: 0; transform: translateY(calc(100% - 0px)); transition: transform .35s cubic-bezier(.3,.8,.3,1);
    background: url(/img/wood.jpg) center/cover, #4A3220; border-top: 3px solid #1a0f06; box-shadow: 0 -6px 18px #000a; padding-bottom: env(safe-area-inset-bottom); }
  .drawer.open { transform: none; }
  .lip { position: absolute; left: 50%; top: -24px; transform: translateX(-50%); width: 92px; height: 24px; border: 3px solid #1a0f06; border-bottom: 0; border-radius: 10px 10px 0 0;
    background: url(/img/wood.jpg) center/cover, #4A3220; padding: 0; cursor: pointer; }
  .knob { position: absolute; left: 50%; top: 5px; width: 46px; height: 9px; transform: translateX(-50%); border-radius: 5px; background: linear-gradient(#f3d98a, #9a7424 60%, #5e4012); box-shadow: 0 1px 2px #000a; }
  .cnt { position: absolute; right: -8px; top: -9px; min-width: 20px; height: 20px; border-radius: 10px; background: #8E1A0E; color: #fff; font: 700 12px sans-serif; display: grid; place-items: center; border: 1px solid #F4EAD0; }
  .shelf { display: flex; justify-content: space-around; align-items: flex-end; padding: 10px 6px 8px; height: 84px; box-sizing: content-box; }
  .prop { position: relative; background: none; border: 0; padding: 0; width: 19%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; color: #F4EAD0; }
  .prop img { max-width: 100%; max-height: 54px; object-fit: contain; filter: drop-shadow(0 3px 3px #000a); transition: transform .15s; }
  .prop.on img, .prop:active img { transform: translateY(-5px) scale(1.06); }
  .prop .l { font: 12px 'IM Fell English', serif; margin-top: 4px; text-shadow: 0 1px 2px #000; white-space: nowrap; }
  .b { position: absolute; right: 8%; top: 2px; min-width: 18px; height: 18px; border-radius: 9px; background: #8E1A0E; color: #fff; font: 700 11px sans-serif; display: grid; place-items: center; border: 1px solid #F4EAD0; }

  .sheet { position: absolute; left: 12px; right: 12px; bottom: calc(112px + env(safe-area-inset-bottom)); max-height: 55%; overflow: auto; padding: 16px 18px 18px;
    background: url(/img/parchment.jpg) center/cover, #F4EAD0; border: 1px solid #6B4A20; border-radius: 4px; box-shadow: 0 6px 22px #000b; }
  .sheet h2 { margin: 0 0 10px; font: 22px 'Uncial Antiqua', serif; color: #4d0f07; }
  .sheet ul { margin: 0; padding-left: 18px; } .sheet li { margin: 4px 0; display: flex; justify-content: space-between; gap: 8px; font-size: 15px; }
  .row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dotted #6B4A2088; font-size: 16px; }
  .soon { font-style: italic; opacity: .7; font-size: 14px; margin: 10px 0 0; }
  .x { position: absolute; right: 8px; top: 4px; background: none; border: 0; font-size: 26px; color: #4d0f07; }
  .sheet li button, .small { background: none; border: 1px solid #6B4A20; border-radius: 3px; color: #4d0f07; font: 13px 'IM Fell English', serif; padding: 3px 8px; }
  .big { width: 100%; margin-top: 12px; padding: 14px; font: 19px 'Uncial Antiqua', serif; color: #F4EAD0; background: #8E1A0E; border: 0; border-radius: 4px; box-shadow: 0 3px 0 #4d0f07; }
  .big[disabled] { opacity: .7; } .small { margin-top: 12px; }
</style>
