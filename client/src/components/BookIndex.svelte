<script lang="ts">
  // The index of the Vassals book: every title with its holder and liege, sorted by place, with a search on both names.
  import { t as T } from '../lib/i18n';
  import { liegeOf, placeOf, plain, type Titles } from '../lib/book';

  let { titles, seat, name, arms, q = $bindable(''), onperson, ontitle }:
    { titles: Titles; seat: string; name: (who: string) => string; arms: (tid: string) => string; q?: string; onperson: (who: string) => void; ontitle: (tid: string) => void } = $props();
  const t = T().book;
  let list = $state<HTMLElement>();
  const key = $derived(plain(q.trim()));
  const rows = $derived.by(() => {
    const starts = (k: string) => (plain(placeOf(titles[k].name)).startsWith(key) || plain(name(titles[k].holder)).startsWith(key) ? 0 : 1);
    const hits = Object.keys(titles).filter((k) => plain(titles[k].name).includes(key) || plain(name(titles[k].holder)).includes(key))
      .sort((a, b) => (key ? starts(a) - starts(b) : 0) || plain(placeOf(titles[a].name)).localeCompare(plain(placeOf(titles[b].name))) || titles[b].rank - titles[a].rank);
    let last = '';
    return hits.map((k) => { const c = plain(placeOf(titles[k].name))[0].toUpperCase(), initial = !key && c !== last ? c : ''; last = c; return { k, initial }; });
  });
  const letters = $derived(rows.map((r, i) => ({ c: r.initial, i })).filter((l) => l.c));
  function jump(i: number) { if (list) list.scrollTop = i * 54; }
</script>

<div class="find">
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="#2E2112" stroke-width="1.7" /><path d="M12.8 12.8L17.5 17.5" stroke="#2E2112" stroke-width="2.4" stroke-linecap="round" /></svg>
  <input type="text" aria-label={t.find} placeholder={t.find} bind:value={q} autocomplete="off" oninput={() => jump(0)} />
  {#if q}<button aria-label={t.clear} onclick={() => (q = '')}>×</button>{/if}
</div>
<div class="heads"><span>{key ? t.found.replace('{0}', String(rows.length)) : t.count.replace('{0}', String(rows.length))}</span><span>{t.liege}</span></div>
<div class="cols">
  <div class="list" bind:this={list}>
    {#each rows as r (r.k)}
      {@const d = titles[r.k]}
      {@const lg = liegeOf(titles, r.k)}
      <div class="row">
        <span class="init">{r.initial}</span>
        <button class="arm" aria-label="{d.name}: {t.seeTree}" onclick={() => ontitle(r.k)}><img src={arms(r.k)} alt="" /></button>
        <span class="two"><button class="who" class:own={d.holder === seat} onclick={() => onperson(d.holder)}>{name(d.holder)}</button><button class="what" onclick={() => ontitle(r.k)}>{d.name}</button></span>
        <i class:dim={!lg}>{lg ? name(titles[lg].holder) : t.none}</i>
      </div>
    {:else}<p>{t.nothing}</p>{/each}
  </div>
  {#if !key}<div class="rail">{#each letters as l}<button aria-label="{t.goTo} {l.c}" onclick={() => jump(l.i)}>{l.c}</button>{/each}</div>{/if}
</div>

<style>
  button { background: none; border: 0; padding: 0; color: #2E2112; cursor: pointer; }
  .find { position: relative; margin-top: 11px; flex: none; }
  .find svg { position: absolute; left: 12px; top: 13px; }
  .find input { width: 100%; height: 44px; box-sizing: border-box; padding: 0 44px 0 38px; font: 18px var(--text); color: #2E2112; background: #FFFAE880; border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .find input::placeholder { color: #5F4A29; font-style: italic; }
  .find button { position: absolute; right: 0; top: 0; width: 44px; height: 44px; font: 22px var(--text); }
  .heads { flex: none; display: flex; justify-content: space-between; margin-top: 9px; padding-bottom: 3px; border-bottom: 1.3px solid #4A3A24; font: italic 15px/1.2 var(--text); color: #8E2A1C; }
  .cols { flex: 1; min-height: 0; display: flex; gap: 4px; }
  .list { flex: 1; min-width: 0; overflow-y: auto; touch-action: pan-y; scrollbar-width: none; overscroll-behavior: contain; } .list::-webkit-scrollbar { display: none; }
  .row { display: flex; align-items: center; height: 54px; box-sizing: border-box; border-bottom: 1px dashed #4A3A2455; }
  .init { flex: none; width: 18px; font: 17px/1 var(--title); color: #8E2A1C; }
  .arm { flex: none; width: 33px; height: 54px; } .arm img { width: 25px; height: 29px; display: block; margin: 0 auto; }
  .two { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: stretch; }
  .two button { text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .who { height: 26px; padding-top: 6px !important; font: 700 17px/1 var(--title); } .who.own { color: #8E2A1C; }
  .what { height: 27px; padding-bottom: 5px !important; font: 15px/1 var(--text); }
  .row i { flex: none; padding-left: 4px; font: italic 14px/1 var(--text); white-space: nowrap; } .row i.dim { color: #5F4A29; }
  .rail { flex: none; width: 22px; display: flex; flex-direction: column; padding: 4px 0; } .rail button { flex: 1; min-height: 0; font: 600 14px/1 var(--title); color: #8E2A1C; }
  p { margin: 14px 0 0; font-style: italic; color: #5F4A29; }
  button:focus-visible, input:focus-visible { outline: 2px solid #8E1A0E; outline-offset: -2px; }
</style>
