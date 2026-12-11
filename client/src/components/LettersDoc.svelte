<script lang="ts">
  // Dispatches: the letters this player has sent and received, and the sheet he writes on. One sheet of the map's paper at the
  // top of the screen (the keyboard takes the bottom), not modal: the map stays live underneath, and a touch on it only lowers
  // the sheet. What is being written is kept as a draft on this device.
  import { api, NoAnswer, type Letter } from '../lib/api';
  import { realmName } from '../lib/names';
  import { deckle } from '../lib/deckle';
  import { hueDeg } from '../map/MapView';
  import { t as T } from '../lib/i18n';
  const t = T().letters;

  // fromChip: the letter was started with the envelope chip on a castle, so sending it ends there and leaves the map.
  export type LetterView = { mode: 'list' | 'thread' | 'write'; other: string; fromChip?: boolean };
  let { seat, token, state: game, keys, letters, view = $bindable(), onletters, onpick, onclose }:
    { seat: string; token: string; state: any; keys: string; letters: Letter[]; view: LetterView;
      onletters: (l: Letter[]) => void; onpick: () => void; onclose: () => void } = $props();

  const fill = (s: string, v: string | number) => s.replace('{0}', String(v));
  const rn = (k: string) => realmName(game, k);
  /** "Baron of Essex": the highest title of a realm, else its name. */
  function styled(k: string): string {
    const all = Object.values<any>(game?.led?.titles || {}).filter((x) => x.holder === k).sort((a, b) => b.rank - a.rank);
    return all[0]?.name || rn(k);
  }
  const arms = (k: string) => { const i = Math.max(0, keys.indexOf(k)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  const otherOf = (l: Letter) => (l.from === seat ? l.to : l.from);

  const draftKey = (to: string) => `allegiance.draft.${seat}.${to}`;
  const readDraft = (to: string) => { try { return localStorage.getItem(draftKey(to)) || ''; } catch { return ''; } };
  function writeDraft(to: string, v: string) { try { v ? localStorage.setItem(draftKey(to), v) : localStorage.removeItem(draftKey(to)); } catch { /* storage unavailable */ } }

  // One bundle per correspondent, the most recent first.
  const bundles = $derived.by(() => {
    const by = new Map<string, { other: string; last: Letter; unread: number }>();
    for (const l of letters) {
      const o = otherOf(l), b = by.get(o) || { other: o, last: l, unread: 0 };
      b.last = l; if (l.to === seat && !l.read) b.unread++;
      by.set(o, b);
    }
    return [...by.values()].sort((a, b) => b.last.id - a.last.id);
  });
  const thread = $derived(letters.filter((l) => otherOf(l) === view.other));

  // Opening a correspondent's letters breaks their seals.
  $effect(() => {
    const o = view.other;
    if (view.mode !== 'thread' || !letters.some((l) => l.from === o && l.to === seat && !l.read)) return;
    onletters(letters.map((l) => (l.from === o && l.to === seat ? { ...l, read: true } : l)));
    api.readLetters(seat, token, o).catch(() => { /* the next poll shows them sealed again */ });
  });

  let text = $state(''), textFor = '';
  $effect(() => { if (view.mode === 'write' && textFor !== view.other) { textFor = view.other; text = readDraft(view.other); error = ''; } });
  let sending = $state(false), error = $state(''), sealed = $state<string | null>(null);

  async function send() {
    const to = view.other, body = text.trim(), fromChip = !!view.fromChip;
    if (!body || sending) return;
    sending = true; error = '';
    try {
      const r = await api.sendLetter(seat, token, to, body);
      writeDraft(to, ''); text = ''; textFor = ''; navigator.vibrate?.(30);
      onletters(r.letters);
      sealed = to;                                                  // the letter is folded, sealed and leaves the table
      setTimeout(() => {
        sealed = null;
        if (fromChip) { view = { mode: 'list', other: '' }; onclose(); } else view = { mode: 'thread', other: to };
      }, 1100);
    } catch (e: any) { error = e instanceof NoAnswer ? T().table.noAnswer : t.failed + e.message; }
    finally { sending = false; }
  }

  let w = $state(0), h = $state(0);
  const edge = $derived(w > 40 && h > 40 ? deckle(w - 8, h - 4, 23) : '');
  let scroller = $state<HTMLDivElement>();
  $effect(() => { thread.length; if (view.mode === 'thread' && scroller) scroller.scrollTop = scroller.scrollHeight; });
</script>

{#if sealed}
  <div class="sealed" aria-live="polite">
    <div class="env">
      <svg viewBox="-52 -36 104 72" width="170" height="118" aria-hidden="true">
        <rect x="-48" y="-33" width="96" height="66" fill="#F4E8C2" stroke="#7A6234" />
        <path d="M-48 -33L0 6L48 -33M-48 33L-13 -4M48 33L13 -4" fill="none" stroke="#8A6A38" />
        <path d="M-15 3C-14 -6 -7 -11 1 -9C10 -11 16 -4 15 3C17 13 8 17 0 16C-9 18 -17 12 -15 3Z" fill="#A3322A" stroke="#5E1410" />
        <image href={arms(seat)} x="-8" y="-6" width="16" height="19" />
      </svg>
    </div>
  </div>
{:else}
  <div class="doc" role="dialog" aria-label={t.title} bind:clientWidth={w} bind:clientHeight={h}>
    {#if edge}
      <svg class="paper" viewBox="0 0 {w} {h}" width={w} height={h} aria-hidden="true">
        <defs><clipPath id="letters-edge"><path d={edge} transform="translate(4 2)" /></clipPath></defs>
        <g clip-path="url(#letters-edge)">
          <image href="/img/map-paper.jpg" width={Math.max(w, 800)} height={Math.max(h, 800)} preserveAspectRatio="xMinYMin slice" />
          <path d={edge} transform="translate(4 2)" fill="none" stroke="#8A6A34" stroke-width="18" opacity=".24" style="filter: blur(3px)" />
        </g>
        <path d={edge} transform="translate(4 2)" fill="none" stroke="#4A3A24" stroke-width="1.3" stroke-linejoin="round" opacity=".85" />
      </svg>
    {/if}
    <div class="body">
      <button class="x" aria-label={T().table.closeSheet} onclick={onclose}>×</button>
      {#if view.mode === 'list'}
        <h3>{t.title}</h3>
        <div class="scroll">
          {#each bundles as b}
            <button class="bundle" onclick={() => (view = { mode: 'thread', other: b.other })}>
              <img src={arms(b.other)} alt="" />
              <span class="who"><b>{styled(b.other)}</b><span class="peek">{b.last.from === seat ? '↳ ' : ''}{b.last.text}</span></span>
              {#if b.unread}<span class="wax" aria-label={fill(t.unread, b.unread)}>{b.unread}</span>
              {:else if readDraft(b.other)}<span class="draft">{t.draft}</span>{/if}
            </button>
          {:else}
            <p class="none">{t.none}</p>
          {/each}
        </div>
        <div class="choice"><button class="yes" onclick={onpick}>{t.fresh}</button></div>
      {:else if view.mode === 'thread'}
        <h3 class="withArms"><img src={arms(view.other)} alt="" />{styled(view.other)}</h3>
        <div class="scroll" bind:this={scroller}>
          {#each thread as l}
            <article class:mine={l.from === seat}>
              <header>{l.from === seat ? t.you : fill(t.they, rn(l.from))} · {fill(t.turn, l.turn)}</header>
              <p>{l.text}</p>
            </article>
          {/each}
        </div>
        <div class="choice">
          <button class="no" onclick={() => (view = { mode: 'list', other: '' })}>{t.back}</button>
          <button class="yes" onclick={() => (view = { mode: 'write', other: view.other })}>{t.reply}</button>
        </div>
      {:else}
        <p class="head">{fill(t.from, styled(seat))}<br />{fill(t.to, styled(view.other))}</p>
        <textarea rows="6" maxlength="2000" placeholder={t.placeholder} aria-label={fill(t.resume, rn(view.other))} bind:value={text}
          oninput={() => writeDraft(view.other, text)} disabled={sending}></textarea>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <div class="choice">
          {#if thread.length}<button class="no" onclick={() => (view = { mode: 'thread', other: view.other })}>←</button>{/if}
          <button class="no" onclick={onclose}>{t.map}</button>
          <button class="yes" onclick={send} disabled={sending || !text.trim()}>{sending ? t.sending : t.send}</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .doc { position: absolute; left: 8px; right: 8px; top: calc(8px + env(safe-area-inset-top)); max-width: 460px; margin: 0 auto; z-index: 6; color: #2E2112;
    filter: drop-shadow(0 10px 9px rgba(0,0,0,.45)) drop-shadow(0 1px 1px rgba(0,0,0,.35)); animation: lay .2s cubic-bezier(.3,.7,.3,1) both; }
  .paper { position: absolute; left: 0; top: 0; pointer-events: none; }
  .body { position: relative; display: flex; flex-direction: column; max-height: calc(100dvh - 190px); padding: 18px 22px 20px; font: 16px/1.35 var(--text); }
  h3 { margin: 0 30px 8px 0; font: 600 21px var(--title); color: #4d0f07; }
  .withArms { display: flex; align-items: center; gap: 8px; } .withArms img { width: 26px; height: 30px; }
  .x { position: absolute; right: 10px; top: 8px; background: none; border: 0; font-size: 26px; line-height: 1; color: #4d0f07; z-index: 1; }
  .scroll { overflow-y: auto; min-height: 0; overscroll-behavior: contain; }
  .bundle { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 2px; background: none; border: 0; border-bottom: 1px solid #4A3A2455; text-align: left; font: inherit; color: inherit; }
  .bundle img { width: 28px; height: 33px; flex: none; }
  .who { display: flex; flex-direction: column; min-width: 0; flex: 1; } .who b { font: 600 16px var(--title); }
  .peek { font-size: 14px; opacity: .75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .wax { flex: none; min-width: 24px; height: 24px; border-radius: 13px 11px 12px 14px; background: #A3322A; border: 1px solid #5E1410; color: #F6ECCB; font: 700 12px sans-serif; display: grid; place-items: center; }
  .draft { flex: none; font-style: italic; font-size: 13px; opacity: .7; }
  .none { font-style: italic; margin: 6px 0 4px; }
  article { margin: 0 0 12px; max-width: 90%; } article.mine { margin-left: auto; text-align: right; }
  article header { font: 600 12px var(--title); letter-spacing: .3px; opacity: .65; }
  article p { margin: 2px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
  article.mine p { font-style: italic; }
  .head { margin: 0 30px 8px 0; font: 600 16px var(--title); }
  textarea { width: 100%; box-sizing: border-box; resize: none; padding: 4px 2px; border: 0; border-top: 1.3px solid #4A3A24; border-bottom: 1.3px solid #4A3A24; background: #F8EFD033; color: #2E2112; font: 17px/1.4 var(--text); }
  textarea:focus { outline: none; background: #F8EFD066; }
  .error { margin: 6px 0 0; color: #8E1A0E; font-size: 14px; }
  .choice { display: flex; gap: 10px; margin-top: 12px; flex: none; }
  .choice button { flex: 1; min-height: 44px; padding: 8px 10px; font: 600 16px var(--title); cursor: pointer; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .yes { color: #F6ECCB; background: #8E1A0E; border: 1.3px solid #4d0f07; box-shadow: 0 2px 0 #4d0f07; }
  .yes:disabled { opacity: .55; }
  .no { color: #2E2112; background: #F4E8C233; border: 1.3px solid #4A3A24; }
  .sealed { position: absolute; inset: 0; display: grid; place-items: center; z-index: 11; pointer-events: none; }
  .env { filter: drop-shadow(0 6px 6px rgba(0,0,0,.45)); animation: leave 1.1s ease-in forwards; }
  @keyframes leave { 0% { opacity: 0; transform: scale(1.3); } 20% { opacity: 1; transform: none; } 55% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-40vh) scale(.25); } }
  @keyframes lay { from { opacity: 0; transform: translateY(-6px) scale(1.015); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .doc, .env { animation: none; } }
</style>
