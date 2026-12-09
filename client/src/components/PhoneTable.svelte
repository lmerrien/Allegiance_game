<script lang="ts">
  // La table du téléphone: la carte occupe tout l'écran; cinq objets rangés dans un tiroir de bois.
  // Les ordres se donnent sur la carte (tirer une armée); le tiroir ne sert qu'aux documents.
  import { onMount, onDestroy } from 'svelte';
  import Parchment from './Parchment.svelte';
  import TreasuryDoc from './TreasuryDoc.svelte';
  import { api, NoAnswer, type GameState, type Notice, type Order, type Pledge } from '../lib/api';
  import { MapView, hue, type Ask } from '../map/MapView';
  import { t as T, domain } from '../lib/i18n';
  import { tipSeen, tipMark, resetTips } from '../lib/tips';
  const t = T();

  let { seat, token, intro = false }: { seat: string; token: string; intro?: boolean } = $props();

  type Prop = 'book' | 'scroll' | 'pile' | 'clock' | 'chest';
  const PROPS: { id: Prop; img: string; label: string }[] = (['book', 'scroll', 'pile', 'clock', 'chest'] as Prop[])
    .map((id) => ({ id, img: id, label: t.table.props[id] }));

  let canvas: HTMLCanvasElement;
  let map: MapView | null = null;
  let S = $state<GameState | null>(null);
  let keys = $state('');
  let orders = $state<Order[]>([]);
  let sheet = $state<Prop | null>(null);
  let chestReady = $state(false);
  $effect(() => { if (sheet !== 'chest') chestReady = false; });
  let open = $state(true);
  let status = $state('');
  let saving = $state(false);
  let busy = $state(false);
  let now = $state(Date.now());
  let timer = 0, saveT = 0, noteTimer = 0;
  let tip = $state<string | null>(null);
  let tipT = 0;
  function showTip(id: string) {
    if (tipSeen(seat, id)) return;
    tipMark(seat, id); tip = id; clearTimeout(tipT); tipT = window.setTimeout(() => { if (tip === id) tip = null; }, 11000);
  }
  function onTip(ev: 'select' | 'move' | 'banner' | 'stack') {
    if (ev === 'select') { tipMark(seat, 'pick'); if (tip === 'pick') tip = null; showTip('order'); }
    else if (ev === 'stack') { tipMark(seat, 'pick'); showTip('stack'); }
    else if (ev === 'banner') showTip('banner');
    else { tipMark(seat, 'order'); tipMark(seat, 'pick'); if (!tipSeen(seat, 'cancel')) showTip('cancel'); else showTip('deselect'); }
  }
  let notices = $state<Notice[]>([]);
  let dismissed = $state<string[]>([]);
  const noteKey = (n: Notice) => n.at + (n.army ?? n.kind);
  let pledges = $state<Pledge[]>([]);
  function keepPledges(list: Pledge[]) { pledges = list; map?.setPledges(list); }
  // "X pledges to you" lasts only while a pledge from X is waiting.
  const shown = $derived(notices.filter((n) => !dismissed.includes(noteKey(n)) && (n.kind !== 'pledge' || pledges.some((p) => p.from === n.by && p.to === seat))));
  const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((acc, x, i) => acc.replaceAll(`{${i}}`, String(x)), s);
  const noteText = (n: Notice) => n.kind === 'lower'
    ? fill(n.by === n.owner ? t.notice.byArmy : t.notice.byBanner, n.by, n.army!)
    : fill(t.notice[n.kind], n.by, domain(n.title!));

  // Acts (lowering a banner, pledging): a hint while a gesture is under way, then a written confirmation before anything is sent.
  let ask = $state<Ask | null>(null);
  let hint = $state<'pickLiege' | 'pickTitle' | 'startOwn' | null>(null);
  let hintT = 0;
  function showHint(h: typeof hint) { clearTimeout(hintT); hint = h; if (h === 'startOwn') hintT = window.setTimeout(() => (hint = null), 4500); }
  let sending = $state(false);
  const card = $derived.by(() => {
    if (!ask) return null;
    if (ask.kind === 'lower') {
      const L = t.lower, who = fill(ask.names.length > 1 ? L.armies : L.army, ask.names.join(', '));
      return ask.mine
        ? { title: fill(L.askMine, ask.banner, who), lines: [fill(L.nowMine, ask.banner)], yes: L.doLower, no: L.cancel }
        : { title: fill(L.askTheirs, ask.owner, who), lines: [fill(L.nowTheirs, ask.owner)], yes: L.doLower, no: L.cancel };
    }
    const p = t.pledge;
    if (ask.kind === 'pledge') return { title: fill(p.askPledge, domain(ask.name), ask.to), yes: p.doPledge, no: p.cancel, lines: [fill(p.withIt, ask.provinces, ask.to),
      ...(ask.leaves ? [fill(p.willLeave, ask.leaves)] : []), ...(ask.ownLiege ? [fill(p.leavesOwn, domain(ask.ownLiege))] : [])] };
    if (ask.kind === 'accept') return { title: fill(p.askAccept, ask.from), yes: p.doAccept, no: p.notNow,
      lines: [fill(p.willReport, domain(ask.name), domain(ask.targetName), ask.provinces), ...(ask.leaves ? [fill(p.theyLeave, ask.leaves)] : [])] };
    return { title: fill(p.askWithdraw, domain(ask.name), ask.to), yes: p.doWithdraw, no: p.keep, lines: [] as string[] };
  });
  function dropAsk() { ask = null; map?.clearPledge(); }
  function confirmAsk() {
    if (!ask || sending) return;
    if (ask.kind === 'lower') { const a = ask; ask = null; map?.lower(a.names); return; }   // closes at once; the act is shown before the server answers
    void sendPledgeAct(ask);
  }
  async function sendPledgeAct(a: Exclude<Ask, { kind: 'lower' }>) {
    sending = true;
    try {
      const r = await api.pledgeAct(seat, token, a.kind === 'pledge' ? { act: 'pledge', title: a.title, to: a.to }
        : a.kind === 'accept' ? { act: 'accept', id: a.id, target: a.target } : { act: 'withdraw', id: a.id });
      navigator.vibrate?.(30); dropAsk(); status = '';
      keepPledges(r.pledges);
      if (a.kind === 'accept') await load(false);
    } catch (e: any) { dropAsk(); status = e instanceof NoAnswer ? t.table.noAnswer : e.message; setTimeout(() => (status = ''), 5000); }
    finally { sending = false; }
  }
  // Notices of acts done by the other party (e.g. a banner lowered): fetched every few seconds; a new one also refreshes the board so the colour change shows.
  async function pollNotices() {
    try {
      const [r, pl] = await Promise.all([api.notices(seat, token), api.pledges(seat, token)]);
      keepPledges(pl.pledges);
      const fresh = r.notices.length !== notices.length;
      notices = r.notices;
      if (fresh && map && !busy) await load(false);
    } catch { /* hors ligne: on réessaie au prochain passage */ }
  }

  const myIndex = $derived(keys.indexOf(seat));
  const left = $derived.by(() => {
    if (!S?.deadline) return '';
    const ms = Date.parse(S.deadline) - now;
    if (ms <= 0) return t.table.closing;
    const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
  });
  const moveOrders = $derived(orders.filter((o) => o.op === 'move'));

  function badge(p: Prop): number { return p === 'scroll' ? orders.length : 0; }

  function persist(list: Order[]) {
    orders = list;
    clearTimeout(saveT);
    saveT = window.setTimeout(async () => {
      saving = true;
      try { await api.sendOrders(seat, token, list, S?.turn); status = ''; }
      catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : t.table.notSaved + e.message; }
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
      seat, token, maxScale: 40, maxTiles: 90,
      onOrders: persist,
      onTip,
      onTouchMap: () => { if (open) open = false; sheet = null; },
      onAsk: (a) => (ask = a),
      onHint: showHint,
    });
    if (new URLSearchParams(location.search).has('debug')) (window as any).__mv = map;   // test hook (?debug)
    if (intro) map.overview();            // start on the whole world, not the default close-up, while tiles and state load
    await map.loadTiles();
    if (intro) map.overview();            // again, now that the world size (WD) is known
    await load();
    if (intro) map.intro(3600, 26); else map.centreOnSeat(26);
    setTimeout(() => showTip('pick'), intro ? 4000 : 800);
    timer = window.setInterval(() => (now = Date.now()), 15000);
    await pollNotices(); noteTimer = window.setInterval(pollNotices, 6000);
  });
  onDestroy(() => { clearInterval(timer); clearInterval(noteTimer); clearTimeout(saveT); map?.destroy(); });

  function pick(p: Prop) { sheet = sheet === p ? null : p; }

  async function endTurn() {
    if (busy) return; busy = true; status = t.table.marching;
    try { clearTimeout(saveT); await api.sendOrders(seat, token, orders, S?.turn); await api.demo.resolve(token); await load(true); status = ''; sheet = null; open = false; }
    catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : e.message; } finally { busy = false; }
  }
  async function restart() {
    if (busy) return; busy = true;
    try { resetTips(); const s = await api.demo.reset(seat); location.replace('/?' + new URLSearchParams({ seat: s.seat, token: s.token, layout: 'phone', intro: '1' })); }
    catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : e.message; busy = false; }
  }
  function cancelOrder(o: Order) { if (o.army) map?.cancelMove(o.army); orders = map!.orders; }
</script>

<div class="root">
  <canvas bind:this={canvas}></canvas>

  <div class="tag">
    {#if myIndex >= 0}<span class="arms">{@html (window as any).Pieces.armsSVG(myIndex, (myIndex * 137.508) % 360, 22)}</span>{/if}
    <b>{t.table.turn} {S?.turn ?? '…'}</b>{#if left}<span>{left}</span>{/if}
    {#if saving}<em>♦</em>{/if}
  </div>
  <div class="btns">
    <button class="exec" disabled={busy || !S} onclick={endTurn}>{busy ? t.table.marching : t.table.exec}</button>
  </div>
  {#if tip && !sheet}
    <div class="tip" role="status"><span>{(t.tips as Record<string, string>)[tip]}</span><button onclick={() => (tip = null)}>{t.tips.dismiss}</button></div>
  {/if}
  {#if hint && !ask}<div class="hint" role="status">{t.pledge[hint]}</div>{/if}
  {#if card}
    <div class="veil">
      <div class="card" role="alertdialog" aria-modal="true" aria-label={card.title}>
        <h3>{card.title}</h3>
        {#each card.lines as l}<p>{l}</p>{/each}
        <div class="choice">
          <button class="no" disabled={sending} onclick={dropAsk}>{card.no}</button>
          <button class="yes" disabled={sending} onclick={confirmAsk}>{card.yes}</button>
        </div>
      </div>
    </div>
  {/if}
  {#if status && !busy}<div class="status">{status}</div>{/if}
  {#if shown.length}
    <div class="notes">
      {#each shown as n (noteKey(n))}
        <div class="note"><span>{noteText(n)}</span><button aria-label={t.notice.dismiss} onclick={() => (dismissed = [...dismissed, noteKey(n)])}>×</button></div>
      {/each}
    </div>
  {/if}

  {#if sheet === 'chest'}
    <Parchment initial={t.treasury.title[0]} title={t.treasury.title.slice(1)} subtitle={t.treasury.subtitle}
      colour="#8B5E34" closeLabel={t.table.closeSheet} onclose={() => (sheet = null)} ready={chestReady}>
      <TreasuryDoc {seat} {token} {orders} turn={S?.turn} onready={() => (chestReady = true)} />
    </Parchment>
  {:else if sheet}
    <div class="sheet" role="dialog">
      <button class="x" aria-label={t.table.closeSheet} onclick={() => (sheet = null)}>×</button>
      {#if sheet === 'scroll'}
        <h2>{t.table.ordersTitle}</h2>
        {#if moveOrders.length === 0 && orders.length === 0}
          <p class="soon">{t.table.noOrders}</p>
        {:else}
          <ul>
            {#each orders as o}
              <li><span>{o.op === 'flag' ? t.orders.banner : (t.orders as Record<string, string>)[o.op] ?? o.op} · {o.army}{#if o.op === 'flag'} · {o.color === 'none' ? t.ring.ownColours : o.color}{/if}</span>
                {#if o.op === 'move'}<button onclick={() => cancelOrder(o)}>{t.table.cancel}</button>{/if}</li>
            {/each}
          </ul>
          <p class="soon">{t.table.savedNote}</p>
        {/if}
      {:else if sheet === 'pile'}
        <h2>{t.table.dispatches} {S?.turn}</h2>
        {#if S?.report?.length}<ul>{#each S.report as l}<li>{l}</li>{/each}</ul>
        {:else}<p class="soon">{t.table.quiet}</p>{/if}
      {:else if sheet === 'book'}
        <h2>{t.table.vassalsTitle}</h2>
        <p class="soon">{t.table.vassalsSoon}</p>
      {:else if sheet === 'clock'}
        <h2>{t.table.clockTitle}</h2>
        <div class="row"><span>{t.table.turn}</span><b>{S?.turn}</b></div>
        <div class="row"><span>{t.table.deadline}</span><b>{left || '—'}</b></div>
        <button class="big" disabled={busy} onclick={endTurn}>{busy ? t.table.marching : t.table.closeTurn}</button>
        <button class="small" disabled={busy} onclick={restart}>{t.table.restart}</button>
      {/if}
    </div>
  {/if}

  <div class="drawer" class:open>
    <button class="lip" aria-label={open ? t.table.closeDrawer : t.table.openDrawer} onclick={() => (open = !open)}>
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
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .tag { position: absolute; left: 10px; top: calc(10px + env(safe-area-inset-top)); display: flex; gap: 8px; align-items: center; padding: 6px 12px;
    background: #F4EAD0ee; border: 1px solid #6B4A20; border-radius: 3px; font: 15px 'IM Fell English', serif; box-shadow: 0 2px 8px #0008; pointer-events: none; }
  .tag .arms { display: inline-flex; line-height: 0; }
  .tag span { opacity: .8; font-size: 13px; } .tag em { color: #8A6420; font-style: normal; }
  .btns { position: absolute; right: 10px; top: calc(10px + env(safe-area-inset-top)); display: flex; gap: 8px; align-items: stretch; }
  .exec { padding: 8px 12px; max-width: 46vw; font: 15px 'Uncial Antiqua', serif; line-height: 1.15; color: #F4EAD0;
    background: #8E1A0E; border: 1px solid #4d0f07; border-radius: 3px; box-shadow: 0 3px 0 #4d0f07, 0 4px 10px #0008; }
  .exec:active { transform: translateY(2px); box-shadow: 0 1px 0 #4d0f07; } .exec[disabled] { opacity: .75; }
  .status { position: absolute; left: 50%; top: calc(56px + env(safe-area-inset-top)); transform: translateX(-50%); background: #4d0f07ee; color: #F4EAD0; padding: 6px 12px; border-radius: 3px; font-size: 14px; }

  .tip { position: absolute; left: 12px; right: 12px; bottom: calc(86px + env(safe-area-inset-bottom)); display: flex; gap: 10px; align-items: center; justify-content: space-between; background: #F4EAD0f5; color: #4A1B0C; border: 1px solid #993C1D; border-radius: 3px; padding: 8px 8px 8px 12px; font: 16px 'IM Fell English', serif; box-shadow: 0 3px 10px #000a; z-index: 5; }
  .tip button { background: #993C1D; color: #F4EAD0; border: 0; border-radius: 3px; padding: 6px 10px; font: 14px 'IM Fell English', serif; white-space: nowrap; }
  .notes { position: absolute; left: 10px; right: 10px; top: calc(100px + env(safe-area-inset-top)); display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
  .note { pointer-events: auto; display: flex; justify-content: space-between; gap: 10px; align-items: center; background: #F4EAD0f2; color: #4A1B0C; border: 1px solid #993C1D; border-radius: 3px; padding: 6px 8px 6px 12px; font: 15px 'IM Fell English', serif; box-shadow: 0 2px 8px #0008; }
  .note button { background: none; border: 0; font-size: 22px; line-height: 1; color: #4A1B0C; padding: 2px 6px; }
  .hint { position: absolute; left: 12px; right: 12px; bottom: calc(40px + env(safe-area-inset-bottom)); text-align: center; background: #4d0f07ee; color: #F4EAD0; padding: 8px 12px; border-radius: 3px; font: 15px 'IM Fell English', serif; pointer-events: none; z-index: 4; }
  .veil { position: absolute; inset: 0; background: #140c0466; display: grid; place-items: center; padding: 20px; z-index: 10; }
  .card { width: 100%; max-width: 340px; padding: 18px; background: url(/img/parchment.jpg) center/cover, #F4EAD0; border: 1px solid #6B4A20; border-radius: 4px; box-shadow: 0 8px 28px #000c; font: 16px 'IM Fell English', serif; }
  .card h3 { margin: 0 0 8px; font: 19px 'Uncial Antiqua', serif; line-height: 1.3; color: #4d0f07; }
  .card p { margin: 6px 0; }
  .choice { display: flex; gap: 10px; margin-top: 16px; }
  .choice button { flex: 1; padding: 12px; border-radius: 4px; font: 16px 'Uncial Antiqua', serif; }
  .choice .yes { background: #8E1A0E; color: #F4EAD0; border: 1px solid #4d0f07; }
  .choice .no { background: none; color: #4d0f07; border: 1px solid #6B4A20; }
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
