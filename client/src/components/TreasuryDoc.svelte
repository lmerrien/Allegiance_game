<script lang="ts">
  // The accounts written on the treasury parchment. All figures come from the server (engine); nothing is computed here but the final sum.
  import { api, type Order, type Treasury } from '../lib/api';
  import { t as T } from '../lib/i18n';
  import { realmName } from '../lib/names';
  const t = T().treasury;

  let { seat, token, orders, turn, game, onready }: { seat: string; token: string; orders: Order[]; turn?: number; game?: any; onready?: () => void } = $props();
  const rn = (k: string) => realmName(game, k);                       // a realm by its name, never its letter

  let a = $state<Treasury | null>(null);
  let failed = $state(false);
  let asked = 0;
  $effect(() => {
    const list = $state.snapshot(orders) as Order[]; void turn;          // re-read when the orders or the turn change
    const n = ++asked;
    api.treasury(seat, token, list)
      .then((r) => { if (n === asked) { a = r; failed = false; onready?.(); } })
      .catch(() => { if (n === asked) { failed = true; onready?.(); } });
  });

  const num = (v: number) => String(Math.round(v * 10) / 10);
  const fill = (s: string, v: string | number) => s.replace('{0}', String(v));
  const due = $derived(a ? a.chest + a.income + a.joining.reduce((s, p) => s + p.income, 0) - a.upkeep + (a.deals ?? []).reduce((s, d) => s + (d.out ? -d.amount : d.amount), 0) : 0);   // all settled at the end of the turn
  const tributes = $derived((a?.deals ?? []).filter((d) => d.tribute)), agreed = $derived((a?.deals ?? []).filter((d) => !d.tribute));
  const after = $derived(Math.max(0, due));
  const short = $derived(due < 0);
  const net = $derived(a ? after - a.held : 0);
  // the price ladder: the nth army costs n², drawn as one bar per army plus a dotted one for the next
  const ladder = $derived.by(() => {
    if (!a) return [];
    const n = a.armies + 1, first = Math.max(1, n - 6);                 // seven bars at most
    return Array.from({ length: n - first + 1 }, (_, i) => ({ n: first + i, cost: (first + i) ** 2, h: Math.max(3, Math.round(34 * ((first + i) / n) ** 2)), next: first + i === n }));
  });
  const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
</script>

{#if !a}
  <p class="note">{failed ? t.failed : t.loading}</p>
{:else}
  <div class="chest">
    <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
      <circle cx="17" cy="19" r="13" fill="#9A6D1A" /><circle cx="17" cy="16" r="13" fill="#EFD27E" stroke="#7E5A1C" stroke-width="1.4" />
      <circle cx="17" cy="16" r="8.5" fill="none" stroke="#B98F3A" stroke-width="1.4" />
    </svg>
    <b>{num(a.held)}</b><span>{t.crowns}</span>
  </div>

  {#if a.last}
    <h2>{t.lastTurn}</h2>
    <div class="line"><span>{t.lastIncome}</span><b class="plus">+{num(a.last.income)}</b></div>
    {#each a.last.paid as d}
      <div class="line"><span>{d.tribute ? fill(d.out ? t.tributeTo : t.tributeBy, rn(d.other)) : d.out ? fill(t.paidTo, rn(d.other)) : fill(t.paidBy, rn(d.other))}{#if d.paid < d.due} <small>{fill(t.unpaid, num(d.due))}</small>{/if}</span><b class={d.out ? 'minus' : 'plus'}>{d.out ? '−' : '+'}{num(d.paid)}</b></div>
    {/each}
    <div class="line"><span>{t.lastUpkeep}</span><b class="minus">−{num(a.last.upkeep)}</b></div>
  {/if}

  {#if a.spent.length}
    <h3>{t.spent}</h3>
    {#each a.spent as s}
      <div class="line"><span>{t.kinds[s.kind ?? ''] ?? s.op} <small>{s.army}</small></span><b class="minus">−{num(s.cost)}</b></div>
    {/each}
  {/if}

  <h2>{t.forecast}</h2>
  <p class="note lead">{t.caveat}</p>

  <h3>{t.income}</h3>
  {#each a.provinces as p}
    <div class="line"><span>{p.name} <small>{Math.round(p.land)} d²</small></span><b class="plus">+{num(p.income)}</b></div>
  {:else}
    <p class="note">{t.noIncome}</p>
  {/each}
  {#each a.joining as p}
    <div class="line"><span>{p.name} <small>+{Math.round(p.land)} d² {t.joining}</small></span><b class="plus">+{num(p.income)}</b></div>
  {/each}

  {#if tributes.length}
    <h3>{t.tribute}</h3>
    {#each tributes as d}
      <div class="line"><span>{fill(d.out ? t.tributeTo : t.tributeBy, rn(d.other))}</span><b class={d.out ? 'minus' : 'plus'}>{d.out ? '−' : '+'}{num(d.amount)}</b></div>
    {/each}
  {/if}
  {#if agreed.length}
    <h3>{t.agreed}</h3>
    {#each agreed as d}
      <div class="line"><span>{d.out ? fill(t.paidTo, rn(d.other)) : fill(t.paidBy, rn(d.other))}</span><b class={d.out ? 'minus' : 'plus'}>{d.out ? '−' : '+'}{num(d.amount)}</b></div>
    {/each}
  {/if}

  <h3>{t.upkeep}</h3>
  <div class="line">
    <span>{a.armies === 1 ? t.army : fill(t.armies, a.armies)}{#if !a.raising && !a.leaving} <small>{t.ladder}</small>{/if}{#if a.raising} <small>{fill(t.raising, a.raising)}</small>{/if}{#if a.leaving} <small>{fill(t.leaving, a.leaving)}</small>{/if}</span>
    <b class="minus">−{num(a.armyUpkeep)}</b>
  </div>
  <div class="ladder" role="img" aria-label={ladder.map((r) => `${nth(r.n)}: ${r.cost}`).join(', ')}>
    {#if ladder.length && ladder[0].n > 1}<span class="more">…</span>{/if}
    {#each ladder as r}
      <div class="rung" class:next={r.next}><b>{r.cost}</b><i style:height="{r.h}px"></i><span>{r.next ? t.next : nth(r.n)}</span></div>
    {/each}
  </div>
  {#each a.buildings as b}
    <div class="line"><span>{b.name} <small>{t.kinds[b.kind] ?? b.kind}{b.building ? `, ${t.beingBuilt}` : ''}</small></span><b class="minus">−{num(b.upkeep)}</b></div>
  {/each}

  <div class="total" class:short>
    <div class="line"><span>{t.after}</span><b>{num(after)} <small class:minus={net < 0} class:plus={net >= 0}>{net < 0 ? '−' : '+'}{num(Math.abs(net))}</small></b></div>
    <p class="note">{short ? t.short : t.ifSame}</p>
  </div>
{/if}

<style>
  .chest { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 0; margin-top: -4px; }
  .chest b { font: 600 30px var(--title); line-height: 1; }
  .chest span { font: italic 17px var(--text); color: #6A5532; align-self: flex-end; padding-bottom: 3px; }
  h2 { margin: 10px 0 0; text-align: center; font: 600 18px var(--title); color: #2E2112; }
  .lead { margin-top: 2px; text-align: center; line-height: 1.25; }
  h3 { margin: 10px 0 2px; font: italic 400 15px var(--text); color: #8E2A1C; border-bottom: 1.3px solid #4A3A24; border-radius: 0 0 60% 40% / 0 0 2px 2px; padding-bottom: 3px; }
  .line { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 3px 0; font-size: 17px; border-bottom: 1px dashed #4A3A2455; }
  .line b { font-weight: 400; white-space: nowrap; font-size: 18px; font-variant-numeric: lining-nums; }
  small { font: italic 13.5px var(--text); color: #6A5532; margin-left: 4px; }
  .ladder { display: flex; justify-content: center; align-items: flex-end; gap: 9px; padding: 1px 0 0; margin-bottom: -4px; }
  .rung { display: flex; flex-direction: column; align-items: center; width: 34px; }
  .rung b { font: 400 14px var(--text); color: #8E2A1C; line-height: 1.2; }
  .rung i { width: 22px; background: #8E2A1C55; border: 1.3px solid #4A3A24; border-bottom-width: 2px; border-radius: 3px 5px 0 0; }
  .rung span, .more { font: italic 12.5px var(--text); color: #6A5532; }
  .rung.next i { background: none; border-style: dashed; }
  .rung.next b { color: #6A5532; }
  .plus { color: #3E5A1E; } .minus { color: #8E2A1C; }
  small.plus { color: #3E5A1E; } small.minus { color: #8E2A1C; }
  .note { margin: 5px 0 0; font: italic 14px var(--text); color: #6A5532; }
  /* an inked frame drawn straight on the sheet, with the map's pale colour wash */
  .total { margin-top: 8px; background: #8A6A3414; border: 1.4px solid #4A3A24; border-radius: 9px 14px 8px 15px / 14px 8px 15px 9px;
    box-shadow: inset 0 0 0 3px transparent, inset 0 0 14px #8A6A3433; outline: .7px solid #4A3A2488; outline-offset: -4px; padding: 3px 14px 7px; }
  .total .line { border: 0; font: 600 18px var(--title); padding-bottom: 0; }
  .total .line b { font: 600 22px var(--title); }
  .total.short { border-color: #8E1A0E; } .total.short .note { color: #8E1A0E; }
</style>
