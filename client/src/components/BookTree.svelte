<script lang="ts">
  // Left page of the Vassals book: the tree of allegiances around one title, its liege above and two levels of vassals below. No boxes: the
  // holder's name, the title, the arms. A tree wider than the page slides sideways (the book's swipe drives it, see VassalBook).
  import { t as T } from '../lib/i18n';
  import { liegeOf, vassalsOf, type Titles } from '../lib/book';

  let { titles, focus, seat, name, arms, onperson, ontitle, close = false }:
    { close?: boolean; titles: Titles; focus: string; seat: string; name: (who: string) => string; arms: (tid: string) => string; onperson: (who: string) => void; ontitle: (tid: string) => void } = $props();
  const t = T().book, CW = 128, STEP = $derived(close ? 128 : 130);

  let view = $state(312), el = $state<HTMLElement>(), more = $state({ l: false, r: false });
  interface Node { k: string; x: number; y: number; main: boolean; below: boolean }
  const chart = $derived.by(() => {
    const nodes: Node[] = [], arrows: { k: string; x: number; y: number; up: boolean }[] = [];
    let lines = '';
    const box = (k: string, cx: number, y: number, main = false, below = false) => {
      nodes.push({ k, x: Math.round(cx - (main ? 86 : CW / 2)), y, main, below });
      return y + (main ? 32 : 25) + 3 + Math.ceil((main ? 17 : 14) * 1.1) + 4 + (main ? 45 : 30);
    };
    const kids = vassalsOf(titles, focus), cols = kids.map((k) => Math.max(1, vassalsOf(titles, k).length)), total = cols.reduce((a, b) => a + b, 0) || 1;
    let at = 0;
    const mids = cols.map((c) => { const m = (at + c / 2) * STEP; at += c; return m; });
    const rel = kids.length ? (mids[0] + mids[mids.length - 1]) / 2 : STEP / 2, wide = total * STEP, fits = wide <= view;
    const padL = fits ? (view - wide) / 2 : Math.max(20, view / 2 - rel), padR = fits ? padL : Math.max(20, view / 2 - (wide - rel)), cx = Math.round(padL + rel);
    let y = 6;
    const lg = liegeOf(titles, focus);
    if (lg) {
      y = 0;
      if (liegeOf(titles, lg)) { arrows.push({ k: lg, x: cx - 24, y: 2, up: true }); y = 22; }
      const b = box(lg, cx, y); lines += `M${cx} ${b + 4}V${b + 12}`; y = b + 10;
    }
    const chevY = y + 26;
    let b = box(focus, cx, y, true);
    if (kids.length) {
      const bus = b + 14, y1 = b + 20;
      lines += `M${cx} ${b + 4}V${bus}`;
      kids.forEach((k, i) => {
        const kx = Math.round(padL + mids[i]), g = vassalsOf(titles, k);
        lines += `M${cx} ${bus}H${kx}V${y1 + 3}`;
        const kb = box(k, kx, y1);
        if (!g.length) { b = Math.max(b, kb); return; }
        const bus2 = kb + 12, y2 = kb + 17;
        lines += `M${kx} ${kb + 4}V${bus2}`;
        g.forEach((v, j) => {
          const vx = Math.round(kx + (j - (g.length - 1) / 2) * STEP);
          lines += `M${kx} ${bus2}H${vx}V${y2 + 3}`;
          const below = vassalsOf(titles, v).length > 0, vb = box(v, vx, y2, false, below);
          if (below) arrows.push({ k: v, x: vx - 24, y: vb + 2, up: false });
          b = Math.max(b, vb);
        });
      });
    }
    return { nodes, arrows, lines, cx, chevY, min: padL, max: padL + wide, w: Math.round(padL + wide + padR), h: b + (arrows.some((a) => !a.up) ? 36 : 12) };
  });

  function slid() { if (!el) return; more = { l: el.scrollLeft > chart.min + 24, r: el.scrollLeft + el.clientWidth < chart.max - 24 }; }
  $effect(() => { const c = chart; if (!el || !view) return; el.scrollLeft = c.cx - el.clientWidth / 2; el.scrollTop = 0; requestAnimationFrame(slid); });
  const pan = (d: number) => el?.scrollBy({ left: d * 2 * STEP, behavior: 'smooth' });
</script>

<div class="wrap">
  <div class="tree" data-tree data-more={more.r ? 'r' : ''} bind:this={el} bind:clientWidth={view} onscroll={slid}>
    <div style="position: relative; width: {chart.w}px; height: {chart.h}px">
      <svg width={chart.w} height={chart.h} aria-hidden="true"><path d={chart.lines} fill="none" stroke="#4A3A24" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" /></svg>
      {#each chart.nodes as n (n.k)}
        {@const who = titles[n.k].holder}
        <div class="node" class:main={n.main} style="left: {n.x}px; top: {n.y}px">
          <button class="who" class:own={who === seat} aria-label="{name(who)}: {t.hisTitles}" onclick={() => onperson(who)}>{name(who)}</button>
          <button class="what" onclick={() => ontitle(n.k)}><span>{titles[n.k].name}</span><img src={arms(n.k)} alt="" draggable="false" /></button>
        </div>
      {/each}
      {#each chart.arrows as a}
        <button class="arrow" style="left: {a.x}px; top: {a.y}px" aria-label="{a.up ? t.upTo : t.downTo} {name(titles[a.k].holder)}" onclick={() => ontitle(a.k)}>
          <svg viewBox="0 0 48 30" width="48" height="30" aria-hidden="true"><path d={a.up ? 'M24 15V24' : 'M24 2V9'} stroke="#4A3A24" stroke-width="1.5" stroke-linecap="round" /><path d={a.up ? 'M24 3L34 15H14Z' : 'M14 9H34L24 21Z'} fill="#8E2A1C" stroke="#4d0f07" stroke-linejoin="round" /></svg>
        </button>
      {/each}
    </div>
  </div>
  {#if more.l}<button class="side left" style="top: {chart.chevY}px" aria-label={t.earlier} onclick={() => pan(-1)}>‹</button>{/if}
  {#if more.r}<button class="side right" style="top: {chart.chevY}px" aria-label={t.later} onclick={() => pan(1)}>›</button>{/if}
</div>

<style>
  .wrap { position: relative; flex: 1; min-height: 0; margin: 0 -14px; display: flex; flex-direction: column; }
  .tree { flex: 1; min-height: 0; overflow: auto; touch-action: pan-y; scrollbar-width: none; overscroll-behavior: contain; mask-image: linear-gradient(to right, transparent, #000 12px, #000 calc(100% - 12px), transparent); } .tree::-webkit-scrollbar { display: none; }
  .tree > div > svg { position: absolute; left: 0; top: 0; }
  .node { position: absolute; width: 128px; display: flex; flex-direction: column; } .node.main { width: 172px; }
  button { background: none; border: 0; padding: 0; color: #2E2112; cursor: pointer; }
  .who { height: 25px; display: flex; align-items: flex-end; justify-content: center; font: 700 18px/1 var(--title); white-space: nowrap; }
  .main .who { height: 32px; font-size: 25px; } .who.own { color: #8E2A1C; }
  .what { padding-top: 3px; display: flex; flex-direction: column; align-items: center; gap: 4px; font: 14px/1.1 var(--text); white-space: nowrap; } .main .what { font-size: 17px; }
  .what img { width: 28px; height: 30px; object-fit: contain; } .main .what img { width: 42px; height: 45px; }
  .arrow { position: absolute; width: 48px; height: 30px; display: grid; place-items: center; }
  .side { position: absolute; width: 32px; height: 60px; background: #F1E5C0; border: 1.3px solid #4A3A24; border-radius: 6px; box-shadow: 0 2px 4px #3c280a59; color: #8E2A1C; font: 700 26px/1 var(--title); }
  .side.left { left: -2px; } .side.right { right: -2px; }
  button:focus-visible { outline: 2px solid #8E1A0E; outline-offset: 2px; }
</style>
