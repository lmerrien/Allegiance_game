<script lang="ts">
  // The Vassals book, open on its right page: an official register of one title at a time, its contract with its liege above and those with its
  // vassals below (rules B §4). It never speaks to the reader. The left page (the tree of allegiances) and the index are not built yet.
  // Levies are not chosen here: "Designate the levy" closes the book and shows the vassal's armies on the map (MapView.startLevy).
  import { api, NoAnswer, type Contract, type Contracts, type ContractAct } from '../lib/api';
  import { t as T } from '../lib/i18n';
  import { hue, hueDeg } from '../map/MapView';

  let { seat, token, game, keys, turn, contracts, ended = [], onclose, onlevy, onmap, onacted }:
    { seat: string; token: string; game: any; keys: string; turn: number; contracts: Contract[]; ended?: string[]; onclose: () => void; onlevy: (tid: string) => void; onmap: (tid: string) => void; onacted: (c: Contracts, links: boolean) => void } = $props();
  const t = T().book, fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((r, x, i) => r.replaceAll(`{${i}}`, String(x)), s);

  const titles = $derived((game?.led?.titles ?? {}) as Record<string, any>);
  const mainOf = (who: string) => Object.keys(titles).filter((k) => titles[k].holder === who).sort((a, b) => titles[b].rank - titles[a].rank || +a - +b)[0] ?? null;
  let trail = $state<string[]>([]);                              // titles opened one from the other; the last is on the page
  const tid = $derived((trail.length && titles[trail[trail.length - 1]] ? trail[trail.length - 1] : mainOf(seat)) ?? '');
  const me = $derived(titles[tid]);
  const liege = $derived(me?.parent != null && titles[me.parent] ? String(me.parent) : null);
  const vassals = $derived(Object.keys(titles).filter((k) => String(titles[k].parent) === tid));
  const K = $derived(contracts.find((c) => c.tid === tid) ?? null);
  const iLiege = $derived(!!K && K.lord === seat), iVassal = $derived(!!K && K.vassal === seat);
  const seatName = $derived((game?.structures ?? []).find((b: any) => b.id === me?.seat)?.name ?? '');
  const provinces = $derived.by(() => { const out = [tid]; for (let i = 0; i < out.length; i++) for (const k in titles) if (String(titles[k].parent) === out[i] && !out.includes(k)) out.push(k); return out.filter((k) => titles[k]?.province != null).length; });

  let mode = $state<'' | 'edit' | 'leave' | 'dissolve'>(''), c = $state(0), a = $state(0), note = $state(''), fail = $state(''), busy = $state(false);
  function open(k: string) { trail = [...trail, k]; mode = ''; note = ''; fail = ''; page?.scrollTo(0, 0); }
  function back() { trail = trail.slice(0, -1); mode = ''; note = ''; fail = ''; }
  let page: HTMLElement;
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
<div class="veil" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class="book" role="dialog" aria-label={t.label}>
    <img class="open" src="/img/book-open.webp" alt="" draggable="false" />
    <div class="page">
      <div class="top">
        {#if trail.length}<button class="link" onclick={back}>‹ {t.turnBack}</button>{:else}<span class="link dim">{t.label}</span>{/if}
        <button class="x" aria-label={t.close} onclick={onclose}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 2L14 14M14 2L2 14" stroke="#2E2112" stroke-width="2.2" stroke-linecap="round" /></svg></button>
      </div>
      <div class="body" bind:this={page}>
        {#if me}
          <div class="head"><img src={arms(tid)} alt="" width="46" /><div><h2>{me.name}</h2>{#if tid === mainOf(me.holder)}<i>{t.mainTitle}</i>{/if}</div></div>
          {#if note}<p class="note" role="status"><i>{fill(t.entered, turn)}</i> {note}</p>{/if}
          {#if me.holder === seat}{#each ended as name}<p class="note">{fill('The contract with {0} has ended.', 'the ' + name)}</p>{/each}{/if}

          <h3>{t.up}</h3>
          {#if !liege}<p class="none">{t.noUp}</p>
          {:else}
            <button class="row" onclick={() => open(liege)}><img src={arms(liege)} alt="" width="26" /><b>{titles[liege].name}</b><span class="go">›</span></button>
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
          {#each vassals as v}<button class="row" onclick={() => open(v)}><img src={arms(v)} alt="" width="26" /><b>{titles[v].name}</b><i>{short(v)}</i><span class="go">›</span></button>
          {:else}<p class="none">{t.noDown}</p>{/each}
          {#if me.holder === seat && !liege && !vassals.length}<p>{t.pledgeHint}</p>{/if}

          <h3>{t.particulars}</h3>
          <div class="part"><span>{t.seat}</span><span>{seatName}</span></div><div class="part"><span>{t.provinces}</span><span>{provinces}</span></div>
          <div class="two"><button onclick={() => onmap(tid)}>{t.seeMap}</button></div>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .veil { position: absolute; inset: 0; background: #140c0455; z-index: 7; overflow: hidden; }
  /* The picture is the whole spread; the phone shows its right page. --k follows the width of the screen; the height gives way on a short screen. */
  .book { --k: min(calc(100vw / 390), 1.15px); --w: min(100vw, 448.5px); --h: min(calc(741 * var(--k)), calc(100dvh - 40px)); position: absolute; left: calc(50% - var(--w) / 2); top: max(6px, calc((100dvh - 60px - var(--h)) / 2)); width: var(--w); height: var(--h); overflow: hidden; }
  .open { position: absolute; left: calc(var(--w) * -0.8179); top: 0; width: calc(var(--w) * 2.0538); height: 100%; max-width: none; pointer-events: none; }
  .page { position: absolute; left: 17.4%; width: 72.8%; top: 10.8%; height: 77.5%; display: flex; flex-direction: column; color: #2E2112; font: 17px/1.25 var(--text); }
  .top { display: flex; align-items: center; justify-content: space-between; border-bottom: 1.6px solid #4A3A24; min-height: 44px; flex: none; }
  .link { background: none; border: 0; padding: 0; min-height: 44px; color: #2E2112; font: 600 17px var(--title); display: flex; align-items: center; } .dim { font: italic 16px var(--text); color: #5F4A29; }
  .x { width: 44px; height: 44px; margin-right: -12px; background: none; border: 0; display: grid; place-items: center; }
  .body { flex: 1; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; padding-bottom: 14px; mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent); } .body::-webkit-scrollbar { display: none; }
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
