<script lang="ts">
  // The Vassals book: an official register, open on one title at a time (rules B §4). It never speaks to the reader. The left page shows the tree of
  // allegiances around that title; the right page its contract with its liege and those with its vassals, or a player's titles, or the index.
  // A swipe across turns from one page to the other; `flat` (computer): both pages show at once, nothing turns, and the map around stays in use. Levies are not chosen here: "Designate the levy" closes the book and shows the vassal's armies
  // on the map (MapView.startLevy).
  import { api, NoAnswer, type Contract, type Contracts, type ContractAct } from '../lib/api';
  import { t as T } from '../lib/i18n';
  import { hue, hueDeg } from '../map/MapView';
  import BookTree from './BookTree.svelte';
  import BookIndex from './BookIndex.svelte';
  import { mainOf as mainTitle, liegeOf, vassalsOf } from '../lib/book';
  import { playerName } from '../lib/players';

  let { seat, token, game, keys, turn, contracts, ended = [], onclose, onlevy, onmap, onacted, start = null, news = false, flat = false, fit = 1 }:
    { seat: string; token: string; game: any; keys: string; turn: number; contracts: Contract[]; ended?: string[]; onclose: () => void; onlevy: (tid: string) => void; onmap: (tid: string) => void; onacted: (c: Contracts, links: boolean) => void; start?: string | null; news?: boolean; flat?: boolean; fit?: number } = $props();
  const t = T().book, fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((r, x, i) => r.replaceAll(`{${i}}`, String(x)), s);

  const titles = $derived((game?.led?.titles ?? {}) as Record<string, any>);
  const mainOf = (who: string) => mainTitle(titles, who), name = (who: string) => playerName(keys, who);
  // svelte-ignore state_referenced_locally
  let focus = $state<string | null>(start);                        // null = the main title of this player
  const home = $derived(mainOf(seat) ?? '');
  const tid = $derived(focus && titles[focus] ? focus : home);
  const me = $derived(titles[tid]);
  const liege = $derived(liegeOf(titles, tid));
  const vassals = $derived(vassalsOf(titles, tid));
  const K = $derived(contracts.find((c) => c.tid === tid) ?? null);
  const iLiege = $derived(!!K && K.lord === seat), iVassal = $derived(!!K && K.vassal === seat);
  const seatName = $derived((game?.structures ?? []).find((b: any) => b.id === me?.seat)?.name ?? '');
  const provinces = $derived.by(() => { const out = [tid]; for (let i = 0; i < out.length; i++) for (const k in titles) if (String(titles[k].parent) === out[i] && !out.includes(k)) out.push(k); return out.filter((k) => titles[k]?.province != null).length; });

  let mode = $state<'' | 'edit' | 'leave' | 'dissolve'>(''), c = $state(0), a = $state(0), note = $state(''), fail = $state(''), busy = $state(false);
  let page = $state<HTMLElement>();
  // The two pages. Right page: the title (contracts), a player's titles, or the index.
  // svelte-ignore state_referenced_locally
  let side = $state<'left' | 'right'>(news ? 'right' : 'left'), leaf = $state<'title' | 'person' | 'index'>('title'), who = $state(''), q = $state('');
  function choose(k: string) { if (k !== tid) { mode = ''; note = ''; fail = ''; } focus = k; if (flat) leaf = 'title'; page?.scrollTo(0, 0); }
  const inTree = (k: string) => { choose(k); turnTo('left'); };                       // a title chosen on either page: the tree centres on it
  const person = (p: string) => { who = p; leaf = 'person'; turnTo('right'); };
  const holdings = $derived(Object.keys(titles).filter((k) => titles[k].holder === who).sort((a, b) => titles[b].rank - titles[a].rank || +a - +b));
  const under = (k: string) => { const l = liegeOf(titles, k); return !l ? t.noUp : fill(t.under, titles[l].name) + (titles[l].holder === titles[k].holder ? '' : ', ' + name(titles[l].holder)); };
  let drag = $state<number | null>(null), moved = false, frame = 0;
  interface G { x: number; y: number; base: number; shift: number; axis: '' | 'x' | 'y'; tree: HTMLElement | null; from: number; lx: number; lt: number; v: number }
  let g: G | null = null;
  function turnTo(s: 'left' | 'right') { side = s; drag = null; (document.activeElement as HTMLElement | null)?.blur?.(); }
  function down(e: PointerEvent) {
    if (e.button) return; cancelAnimationFrame(frame); moved = false;
    const w = (e.currentTarget as HTMLElement).clientWidth, shift = w * (315 / 390), tree = (e.target as HTMLElement).closest('[data-tree]') as HTMLElement | null;
    g = { x: e.clientX, y: e.clientY, base: side === 'left' ? 0 : -shift, shift, axis: '', tree, from: tree?.scrollLeft ?? 0, lx: e.clientX, lt: e.timeStamp, v: 0 };
  }
  function move(e: PointerEvent) {
    if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (g.axis === 'y') return;
      moved = true; if (!(dx > 0 || g.tree?.dataset.more === 'r')) g.tree = null;           // at the end of the tree, the swipe turns the page
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* already gone */ }
    }
    if (g.axis !== 'x') return;
    const dt = e.timeStamp - g.lt; if (dt > 0) { g.v = 0.6 * ((e.clientX - g.lx) / dt) + 0.4 * g.v; g.lx = e.clientX; g.lt = e.timeStamp; }
    if (g.tree) g.tree.scrollLeft = g.from - dx;
    else if (!flat) drag = Math.max(-g.shift - 26, Math.min(26, g.base + dx));
  }
  function up(e: PointerEvent) {
    const was = g; g = null; if (!was || was.axis !== 'x') return;
    const dx = e.clientX - was.x, stop = e.type === 'pointercancel', el = was.tree;
    if (el) {
      if (stop || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let v = Math.max(-24, Math.min(24, was.v * 16));
      const roll = () => { if (Math.abs(v) < 0.4) return; el.scrollLeft -= v; v *= 0.94; frame = requestAnimationFrame(roll); }; roll(); return;
    }
    if (!flat) turnTo(!stop && dx < -50 ? 'right' : !stop && dx > 50 ? 'left' : side);
  }
  const eat = (e: Event) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } };   // a swipe is not a tap
  const art = (k: string | null) => (k && titles[k] ? 'the ' + titles[k].name : '');
  const Art = (k: string | null) => (k && titles[k] ? 'The ' + titles[k].name : '');
  const armies = (n: number) => (n === 1 ? t.army : fill(t.armies, n));
  const arms = (k: string) => { const i = Math.max(0, keys.indexOf(titles[k]?.holder)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  const short = (k: string) => { const x = contracts.find((q) => q.tid === k); if (!x) return t.sealed; if (x.next) return t.amended; return x.c || x.a ? fill(t.short, x.c, x.a) : t.noTerms; };

  function edit() { if (!K) return; c = K.next ? K.next.c : K.c; a = K.next ? K.next.a : K.a; mode = 'edit'; note = ''; fail = ''; }
  const whole = (v: any, max: number) => Math.max(0, Math.min(max, Math.round(+v || 0)));
  async function act(data: ContractAct, said: string, links = false) {
    if (busy) return; busy = true; fail = '';
    try { const r = await api.contractAct(seat, token, data); mode = ''; note = said; navigator.vibrate?.(20); onacted(r, links); }
    catch (e: any) { fail = e instanceof NoAnswer ? T().table.noAnswer : e.message; }
    finally { busy = false; }
  }
  const enter = () => { c = whole(c, 9999); a = whole(a, 99); void act({ act: 'terms', title: tid, c, a }, K && c === K.c && a === K.a ? fill(t.nWithdrawn, art(liege)) : fill(t.nTerms, art(liege), turn + 1)); };
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') onclose(); }} />
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" class:flat onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="book" style={flat ? `scale: ${fit}` : ''} role="dialog" aria-label={t.label}>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="spread" class:turned={side === 'right'} class:held={drag !== null} style={drag !== null ? `transform: translateX(${drag}px)` : ''} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclickcapture={eat}>
    <img class="open" src={flat ? '/img/book-wide.webp' : '/img/book-open.webp'} alt="" draggable="false" />
    <div class="page left" inert={!flat && side !== 'left'}>
      <div class="top">
        <button class="link" onclick={() => { leaf = 'index'; turnTo('right'); }}>{t.index}</button>
        {#if tid !== home}<button class="mine" onclick={() => inTree(home)}>{#if home}<img src={arms(home)} alt="" width="18" />{/if}<i>{t.yourTree}</i></button>{/if}
        {#if !flat}{@render cross()}{/if}
      </div>
      {#if me}<BookTree close={flat} {titles} focus={tid} {seat} {name} {arms} onperson={person} ontitle={choose} />{/if}
      {#if !flat}<div class="two foot"><button onclick={() => onmap(tid)}>{t.seeMap}</button><button onclick={() => { leaf = 'title'; turnTo('right'); }}>{t.details} ›</button></div>{/if}
    </div>
    <div class="page right" inert={!flat && side !== 'right'}>
      <div class="top">
        {#if !flat}<button class="link" onclick={() => turnTo('left')}>‹ {t.tree}</button>
        {:else if leaf !== 'title' && me}<button class="link" onclick={() => (leaf = 'title')}>‹ {me.name}</button>{/if}
        {@render cross()}
      </div>
      {#if leaf === 'index'}<BookIndex {titles} {seat} {name} {arms} bind:q onperson={person} ontitle={inTree} />
      {:else if leaf === 'person'}
        <div class="player"><h2 class:own={who === seat}>{name(who)}</h2><i>{holdings.length === 1 ? t.oneTitle : fill(t.titles, holdings.length)}</i></div>
        <div class="body">
          {#each holdings as k}<button class="row tall" onclick={() => inTree(k)}><img src={arms(k)} alt="" width="36" /><span><b>{titles[k].name}{#if k === mainOf(who)}<em>{t.mainTitle}</em>{/if}</b><i>{under(k)}</i></span><span class="go">›</span></button>{/each}
        </div>
      {:else}
      <div class="body" bind:this={page}>
        {#if me}
          <div class="head"><img src={arms(tid)} alt="" width="46" /><div><h2>{me.name}</h2><button class="holder" onclick={() => person(me.holder)}>{t.heldBy} <b class:own={me.holder === seat}>{name(me.holder)}</b> ›</button>{#if tid === mainOf(me.holder)}<i>{t.mainTitle}</i>{/if}</div></div>
          {#if note}<p class="note" role="status"><i>{fill(t.entered, turn)}</i> {note}</p>{/if}
          {#if me.holder === seat}{#each ended as name}<p class="note">{fill('The contract with {0} has ended.', 'the ' + name)}</p>{/each}{/if}

          <h3>{t.up}</h3>
          {#if !liege}<p class="none">{t.noUp}</p>
          {:else}
            <button class="row" onclick={() => choose(liege)}><img src={arms(liege)} alt="" width="26" /><b>{titles[liege].name}</b><span class="go">›</span></button>
            {#if !K}<p>{t.sealedNote}</p>
            {:else if mode === 'edit'}
              <div class="set"><label for="bk-c">{t.tribute}</label><button aria-label="{t.less}: {t.tribute}" onclick={() => (c = whole(c - 1, 9999))}>−</button><input id="bk-c" type="number" inputmode="numeric" min="0" max="9999" bind:value={c} /><button aria-label="{t.more}: {t.tribute}" onclick={() => (c = whole(c + 1, 9999))}>+</button></div>
              <div class="set"><label for="bk-a">{t.levy}</label><button aria-label="{t.less}: {t.levy}" onclick={() => (a = whole(a - 1, 99))}>−</button><input id="bk-a" type="number" inputmode="numeric" min="0" max="99" bind:value={a} /><button aria-label="{t.more}: {t.levy}" onclick={() => (a = whole(a + 1, 99))}>+</button></div>
              <p>{fill(t.effect, turn + 1)}</p>
              <div class="two"><button onclick={() => (mode = '')}>{t.cancel}</button><button class="red" disabled={busy} onclick={enter}>{t.enter}</button></div>
            {:else}
              {#if K.c || K.a || K.next}
                <table><thead><tr><td></td><th>{t.inForce}</th>{#if K.next}<th class="new">{fill(t.fromTurn, K.next.from)}</th>{/if}</tr></thead>
                  <tbody><tr><td>{t.tribute}</td><td class="n">{K.c}</td>{#if K.next}<td class="n new">{K.next.c}</td>{/if}</tr>
                  <tr><td>{t.levy}</td><td class="n">{K.a}</td>{#if K.next}<td class="n new">{K.next.a}</td>{/if}</tr></tbody></table>
                {#if K.next}<p>{fill(t.amendedNote, art(liege), K.next.on ?? turn, K.next.from)}</p>{/if}
              {:else}<p class="none">{t.zero}</p>{/if}
              {#each [[K.levied, t.levied, ''], [K.designated, t.designated, '']] as [list, words]}
                {#if list.length}<div class="lv"><svg viewBox="0 0 30 26" width="30" height="26" aria-hidden="true"><path d="M5 25V2" stroke="#7A4E24" stroke-width="2.6" stroke-linecap="round" /><path d="M6 4H27L22 9L27 14H6Z" fill={hue(Math.max(0, keys.indexOf(K.vassal)))} stroke="#2E1B0C" stroke-width="1.2" stroke-linejoin="round" /></svg><span>{fill(words as string, armies(list.length))}</span></div>{/if}
              {/each}
              {#if mode === 'leave'}
                <h3>{t.renunciation}</h3><p>{fill(t.renounceText, Art(tid), art(liege), K.levied.length ? fill(t.keeps, K.levied.length) : t.keepsNone)}</p>
                <div class="two"><button onclick={() => (mode = '')}>{t.cancel}</button><button class="red" disabled={busy} onclick={() => act({ act: 'renounce', title: tid }, fill(t.nRenounced, art(liege), art(tid)), true)}>{t.renounce}</button></div>
              {:else if mode === 'dissolve'}
                <h3>{t.dissolution}</h3><p>{fill(t.dissolveText, Art(tid), art(tid))}</p>
                <div class="two"><button onclick={() => (mode = '')}>{t.cancel}</button><button class="red" disabled={busy} onclick={() => act({ act: 'detach', title: tid }, fill(t.nDissolved, art(liege)), true)}>{t.dissolve}</button></div>
              {:else}
                {#if iLiege}
                  <div class="two"><button onclick={edit}>{K.next ? t.again : t.amend}</button>{#if K.next}<button disabled={busy} onclick={() => act({ act: 'revoke', title: tid }, fill(t.nWithdrawn, art(liege)))}>{t.withdraw}</button>{/if}</div>
                  {#if !iVassal && (K.next ? K.next.a : K.a) > 0}<div class="two"><button onclick={() => onlevy(tid)}>{t.designate}</button></div>{/if}
                {/if}
                <div class="two">{#if iVassal}<button class="out" onclick={() => { mode = 'leave'; note = ''; }}>{t.renounce}</button>{:else if iLiege}<button class="out" onclick={() => { mode = 'dissolve'; note = ''; }}>{t.dissolve}</button>{/if}</div>
              {/if}
            {/if}
          {/if}
          {#if fail}<p class="fail" role="alert">{fail}</p>{/if}

          <h3>{t.down}</h3>
          {#each vassals as v}<button class="row" onclick={() => choose(v)}><img src={arms(v)} alt="" width="26" /><b>{titles[v].name}</b><i>{short(v)}</i><span class="go">›</span></button>
          {:else}<p class="none">{t.noDown}</p>{/each}
          {#if me.holder === seat && !liege && !vassals.length}<p>{t.pledgeHint}</p>{/if}

          <h3>{t.particulars}</h3>
          <div class="part"><span>{t.seat}</span><span>{seatName}</span></div><div class="part"><span>{t.provinces}</span><span>{provinces}</span></div>
          <div class="two"><button onclick={() => onmap(tid)}>{t.seeMap}</button></div>
        {/if}
      </div>
      {/if}
    </div>
    </div>
    {#if !flat}<button class="edge {side}" aria-label={t.turnPage} onclick={() => turnTo(side === 'left' ? 'right' : 'left')}></button>{/if}
  </div>
</div>

{#snippet cross()}
  <button class="x" aria-label={t.close} onclick={onclose}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 2L14 14M14 2L2 14" stroke="#2E2112" stroke-width="2.2" stroke-linecap="round" /></svg></button>
{/snippet}

<style>
  .veil { position: absolute; inset: 0; background: #140c0455; z-index: 7; overflow: hidden; }
  /* The picture is the whole spread; the phone shows one page of it at a time. --k follows the width of the screen; the height gives way on a short screen. */
  .book { --k: min(calc(100vw / 390), 1.15px); --w: min(100vw, 448.5px); --h: min(calc(741 * var(--k)), calc(100dvh - 40px)); position: absolute; left: calc(50% - var(--w) / 2); top: max(6px, calc((100dvh - 60px - var(--h)) / 2)); width: var(--w); height: var(--h); overflow: clip; }
  .spread { position: absolute; left: 0; top: 0; width: var(--w); height: 100%; touch-action: pan-y; user-select: none; -webkit-user-select: none; transition: transform .38s cubic-bezier(.25, .75, .3, 1); }
  .spread.turned { transform: translateX(calc(var(--w) * -0.8077)); } .spread.held { transition: none; }
  @media (prefers-reduced-motion: reduce) { .spread { transition: none; } }
  .open { position: absolute; left: calc(var(--w) * -0.0103); top: 0; width: calc(var(--w) * 2.0538); height: 100%; max-width: none; pointer-events: none; }
  .page { position: absolute; width: 72.8%; top: 10.8%; height: 77.5%; display: flex; flex-direction: column; color: #2E2112; font: 17px/1.25 var(--text); }
  .page.left { left: 9.74%; } .page.right { left: 98.2%; }
  /* The computer: the whole spread, 964 x 655 with its shadow (the book itself spans 8-878 across and 52-610 down), centred on the map. */
  :global(.desk .docs) .flat { background: none; pointer-events: none; }
  .flat .book { --w: 964px; left: calc(50% - 442px); top: calc(50% - 331px); width: 964px; height: 655px; overflow: visible; transform-origin: 46% 50%; }
  .flat .spread, .flat .spread.turned { transform: none; transition: none; }
  .flat .spread::before { content: ''; position: absolute; left: 8px; top: 54px; width: 870px; height: 554px; pointer-events: auto; }
  .flat .open { left: 0; width: 100%; }
  .flat .page { pointer-events: auto; top: 66px; height: 496px; } .flat .page.left { left: 46px; width: 360px; } .flat .page.right { left: 488px; width: 350px; }
  .flat h3 { margin-top: 11px; } .flat .head { padding-top: 9px; } .flat .right .row { min-height: 45px; } .flat .part { padding: 5px 0; } .flat .body { padding-bottom: 8px; mask-image: linear-gradient(to bottom, #000 calc(100% - 8px), transparent); }
  .edge { position: absolute; top: 12%; width: 8%; height: 74%; padding: 0; background: none; border: 0; } .edge.left { right: 0; } .edge.right { left: 0; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 14px; border-bottom: 1.6px solid #4A3A24; min-height: 44px; flex: none; }
  .link { background: none; border: 0; padding: 0; min-height: 44px; color: #2E2112; font: 600 17px var(--title); display: flex; align-items: center; }
  .mine { margin-left: auto; display: flex; align-items: center; gap: 7px; min-height: 44px; background: none; border: 0; padding: 0; font: 16px var(--text); color: #8E2A1C; }
  .x { width: 44px; height: 44px; margin: 0 -12px 0 auto; background: none; border: 0; display: grid; place-items: center; flex: none; } .mine + .x { margin-left: 0; }
  .foot { flex: none; margin-top: 6px; }
  .holder { display: block; min-height: 30px; padding: 0; background: none; border: 0; color: #2E2112; font: 16px var(--text); } .holder b { font-family: var(--title); } .own { color: #8E2A1C; }
  .player { flex: none; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 16px 0 12px; border-bottom: 1.3px solid #4A3A24; } .player h2 { margin: 0; font: 700 30px/1 var(--title); } .player i { color: #5F4A29; font-size: 16px; }
  .row.tall { min-height: 70px; gap: 13px; } .row.tall span:not(.go) { flex: 1; display: flex; flex-direction: column; gap: 4px; } .row.tall b { flex: none; }
  .row.tall em { margin-left: 8px; font: italic 400 14px var(--text); color: #8E2A1C; } .row.tall i { font-size: 15px; }
  .body { flex: 1; touch-action: pan-y; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding-bottom: 14px; mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent); } .body::-webkit-scrollbar { display: none; }
  .head { display: flex; align-items: center; gap: 13px; padding-top: 12px; } .head h2 { margin: 0; font: 700 23px/1.05 var(--title); } .head i, .row i { color: #5F4A29; font-size: 16px; }
  h3 { margin: 15px 0 0; padding-bottom: 3px; border-bottom: 1.3px solid #4A3A24; font: italic 17px/1.2 var(--text); color: #8E2A1C; }
  p { margin: 8px 0 0; font-size: 16px; } .none { font-style: italic; color: #5F4A29; }
  .note { padding: 9px 11px; background: #F4E8C2; border: 1.3px solid #B79B6B; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; } .note i { color: #8E2A1C; } .fail { color: #8E1A0E; }
  .row { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 50px; padding: 0; background: none; border: 0; border-bottom: 1px dashed #4A3A2455; text-align: left; color: #2E2112; font: 17px var(--text); }
  .row b { flex: 1; font: 700 17px/1.1 var(--title); } .go { color: #8E2A1C; font-size: 20px; }
  table { width: 100%; border-collapse: collapse; } th { font: italic 15px var(--text); color: #5F4A29; text-align: right; padding: 7px 0 3px 6px; white-space: nowrap; } tbody td { padding: 8px 0; border-bottom: 1px dashed #4A3A2455; border-top: 1px dashed #4A3A2455; }
  .n { text-align: right; font: 700 18px var(--title); } .new { color: #8E2A1C; }
  .lv { display: flex; align-items: center; gap: 10px; min-height: 38px; border-bottom: 1px dashed #4A3A2455; }
  .two { display: flex; gap: 10px; margin-top: 10px; } .two:empty { display: none; }
  .two button { flex: 1; min-height: 44px; padding: 2px 4px; color: #2E2112; background: #F4E8C255; border: 1.3px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; font: 600 17px/1.05 var(--title); }
  .two .red { color: #F8EED2; background: #8E1A0E; border-color: #4d0f07; } .two .out { color: #8E1A0E; border-color: #8E1A0E; } .two button:disabled { opacity: .6; }
  .set { display: flex; align-items: center; min-height: 54px; border-bottom: 1px dashed #4A3A2455; } .set label { flex: 1; font-size: 16px; }
  .set button { width: 44px; height: 44px; flex: none; border-radius: 50%; border: 1.3px solid #4A3A24; background: #F4E8C288; color: #2E2112; padding: 0; font: 700 25px/1 var(--title); }
  .set input { width: 52px; box-sizing: border-box; text-align: center; background: none; border: 0; color: #2E2112; font: 700 23px var(--title); appearance: textfield; -moz-appearance: textfield; } .set input::-webkit-inner-spin-button { appearance: none; margin: 0; }
  .part { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px dashed #4A3A2455; }
  button { cursor: pointer; } button:focus-visible, input:focus-visible { outline: 2px solid #8E1A0E; outline-offset: 2px; }
</style>
