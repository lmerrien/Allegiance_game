<script lang="ts">
  // Messages: what this player has received and sent, in two separate lists, and the sheet he writes on. Each message has a title,
  // like an email; there are no threads to manage: a reply is a new message titled "Re: …". One sheet of the map's paper at the
  // top of the screen (the keyboard takes the bottom), not modal: the map stays live underneath, and a touch on it only lowers
  // the sheet. What is being written is kept as a draft on this device.
  import { api, NoAnswer, type Letter } from '../lib/api';
  import { realmName } from '../lib/names';
  import { deckle } from '../lib/deckle';
  import { hueDeg } from '../map/MapView';
  import { t as T } from '../lib/i18n';
  import { sideLines } from '../lib/offer';
  import { letterKey, readDraft, writeDraft, removeDraft, listDrafts, type DraftInfo } from '../lib/drafts';
  import { formalize } from '../lib/formal';
  import DraftChoice from './DraftChoice.svelte';
  const t = T().letters, to_ = T().offer;

  // fromChip: the letter was started with the envelope chip on a castle, so sending it ends there and leaves the map.
  // id: the message being read. re: the message being answered (0 or absent: a new one). box: which list is shown.
  export type LetterView = { mode: 'list' | 'read' | 'write'; other: string; box?: 'in' | 'out' | 'draft'; id?: number; re?: number; fromChip?: boolean };
  let { seat, token, state: game, keys, letters, turn = 1, view = $bindable(), onletters, onpick, onclose, onaccept, oncounter, onpropose, onresumeoffer }:
    { seat: string; token: string; state: any; keys: string; letters: Letter[]; turn?: number; view: LetterView;
      onletters: (l: Letter[]) => void; onpick: () => void; onclose: () => void; onaccept?: (l: Letter) => void; oncounter?: (l: Letter) => void; onpropose?: (l: Letter) => void; onresumeoffer?: (to: string, re: number) => void } = $props();

  const fill = (s: string, v: string | number) => s.replace('{0}', String(v));
  const rn = (k: string) => realmName(game, k);
  /** "Baron of Essex": the highest title of a realm, else its name. */
  function styled(k: string): string {
    const all = Object.values<any>(game?.led?.titles || {}).filter((x) => x.holder === k).sort((a, b) => b.rank - a.rank);
    return all[0]?.name || rn(k);
  }
  const arms = (k: string) => { const i = Math.max(0, keys.indexOf(k)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  const otherOf = (l: Letter) => (l.from === seat ? l.to : l.from);

  const heading = (l: Letter) => l.title || t.noTitle;

  // A draft is kept for each recipient, and apart for each message being answered (lib/drafts.ts); the Drafts tab lists them all.
  const draftKey = (v: LetterView) => letterKey(seat, v.other, v.re || 0);
  const lastDraft = (v: LetterView) => { const d = readDraft<{ title: string; text: string }>(draftKey(v)); return d && typeof d.text === 'string' ? d : null; };
  const writeLast = (v: LetterView, d: { title: string; text: string } | null) => writeDraft(draftKey(v), d);
  let tick = $state(0), delKey = $state<string | null>(null);
  const drafts = $derived.by<DraftInfo[]>(() => { tick; view; return listDrafts(seat); });
  function openDraft(d: DraftInfo) { if (d.kind === 'offer') onresumeoffer?.(d.other, d.re); else view = { mode: 'write', other: d.other, re: d.re || undefined, box: 'draft' }; }
  function delDraft(d: DraftInfo) { removeDraft(d.key); delKey = null; tick++; }

  const box = $derived(view.box || 'in');
  const newest = $derived([...letters].sort((a, b) => b.id - a.id));
  const received = $derived(newest.filter((l) => l.to === seat));
  const sentOnes = $derived(newest.filter((l) => l.from === seat));
  const unread = $derived(received.filter((l) => !l.read).length);
  const shown = $derived(view.mode === 'read' ? letters.find((l) => l.id === view.id) : undefined);

  // Opening a received message breaks its seal.
  $effect(() => {
    const l = shown;
    if (!l || l.to !== seat || l.read) return;
    onletters(letters.map((x) => (x.id === l.id ? { ...x, read: true } : x)));
    api.readLetter(seat, token, l.id).catch(() => { /* the next poll shows it sealed again */ });
  });

  const open = (l: Letter) => (view = { mode: 'read', other: otherOf(l), id: l.id, box: l.from === seat ? 'out' : 'in' });
  function reply(l: Letter) { view = { mode: 'write', other: l.from, re: l.id, box: 'in' }; }
  const replyTitle = (id: number) => { const l = letters.find((x) => x.id === id); return l?.title ? (l.title.startsWith(t.re) ? l.title : t.re + l.title).slice(0, 80) : ''; };

  let title = $state(''), text = $state(''), textFor = '';
  $effect(() => {
    if (view.mode !== 'write') { textFor = ''; return; }
    if (textFor === draftKey(view)) return;
    textFor = draftKey(view);
    const d = lastDraft(view);
    title = d?.title ?? (view.re ? replyTitle(view.re) : ''); text = d?.text ?? ''; error = '';
  });
  const keep = () => writeLast(view, title || text ? { title, text } : null);
  let sending = $state(false), error = $state(''), sealed = $state<string | null>(null), leaving = $state(false), before = $state<string | null>(null);

  // The × (and Show the map): a sheet with words on it asks whether to keep them as a draft; then it closes completely, so nothing is left
  // behind on the map. Delete removes the draft; Keep leaves it in Messages, under Drafts.
  function finish() { leaving = false; before = null; view = { mode: 'list', other: '', box: view.box === 'draft' ? 'draft' : 'out' }; onclose(); }
  /** Escape on the computer: as the ×, or back to the sheet when it asks what to do with the words. */
  export function escape() { if (leaving) leaving = false; else leave(); }
  function leave() { if (view.mode === 'write' && (title.trim() || text.trim()) && !sending) leaving = true; else if (view.mode === 'write') finish(); else onclose(); }
  function drop() { writeLast(view, null); title = ''; text = ''; textFor = ''; finish(); }
  let scribing = $state(false);
  async function polish() {
    if (scribing || !text.trim()) return; const was = text, tgt = view; scribing = true;
    let out: string;
    try { out = (await api.improveLetter(seat, token, was, rn(tgt.other), styled(seat), tgt.re)).text; }
    catch { out = formalize(was, { to: rn(tgt.other), from: styled(seat) }); }          // the scribe is away: the plain rules of form
    scribing = false; if (view !== tgt || text !== was) return;
    before = was; text = out; keep();
  }
  function unpolish() { if (before !== null) { text = before; before = null; keep(); } }

  async function send() {
    const v = view, to = v.other, head = title.trim(), body = text.trim(), fromChip = !!v.fromChip;
    if (!head || !body || sending) return;
    sending = true; error = '';
    try {
      const r = await api.sendLetter(seat, token, to, head, body);
      writeLast(v, null); title = ''; text = ''; textFor = ''; navigator.vibrate?.(30);
      onletters(r.letters);
      sealed = to;                                                  // the letter is folded, sealed and leaves the table
      setTimeout(() => {
        sealed = null;
        view = { mode: 'list', other: '', box: 'out' };
        if (fromChip) onclose();
      }, 1100);
    } catch (e: any) { error = e instanceof NoAnswer ? T().table.noAnswer : t.failed + e.message; }
    finally { sending = false; }
  }

  let w = $state(0), h = $state(0);
  const edge = $derived(w > 40 && h > 40 ? deckle(w - 8, h - 4, 23) : '');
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
      <button class="x" aria-label={T().table.closeSheet} onclick={leave}>×</button>
      {#if view.mode === 'list' || (view.mode === 'read' && !shown)}
        <h3>{t.title}</h3>
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected={box === 'in'} onclick={() => (view = { mode: 'list', other: '', box: 'in' })}>
            {t.received}{#if unread}<span class="wax" aria-label={fill(t.unread, unread)}>{unread}</span>{/if}</button>
          <button role="tab" aria-selected={box === 'out'} onclick={() => (view = { mode: 'list', other: '', box: 'out' })}>{t.sent}</button>
          <button role="tab" aria-selected={box === 'draft'} onclick={() => (view = { mode: 'list', other: '', box: 'draft' })}>{t.drafts}{#if drafts.length}<span class="cnt">{drafts.length}</span>{/if}</button>
        </div>
        <div class="scroll">
          {#if box === 'draft'}
            {#each drafts as d (d.key)}
              <div class="drow">
                <button class="row" onclick={() => openDraft(d)}>
                  <img src={arms(d.other)} alt="" />
                  <span class="who">
                    <span class="top"><span class="name">{fill(d.kind === 'offer' ? t.draftOffer : t.draftTo, rn(d.other))}</span></span>
                    <span class="subject">{#if d.kind === 'offer'}<span class="tag">{to_.mark}</span> {/if}{d.title || d.text.slice(0, 60) || t.untitled}</span>
                  </span>
                </button>
                {#if delKey === d.key}
                  <span class="sure"><button class="del yes" onclick={() => delDraft(d)}>{t.delYes}</button><button class="del" onclick={() => (delKey = null)}>{t.delNo}</button></span>
                {:else}<button class="del" aria-label={t.del} onclick={() => (delKey = d.key)}>{t.del}</button>{/if}
              </div>
            {:else}<p class="none">{t.noneDraft}</p>{/each}
          {:else}
          {#each box === 'in' ? received : sentOnes as l (l.id)}
            <button class="row" class:sealed-row={box === 'in' && !l.read} onclick={() => open(l)}>
              <img src={arms(otherOf(l))} alt="" />
              <span class="who">
                <span class="top"><span class="name">{fill(box === 'in' ? t.fromShort : t.toShort, rn(otherOf(l)))}</span><span class="when">{fill(t.turn, l.turn)}</span></span>
                <span class="subject">{#if l.offer}<span class="tag">{to_.mark}</span> {/if}{heading(l)}</span>
              </span>
              <span class="dot" aria-hidden="true"></span>
            </button>
          {:else}
            <p class="none">{box === 'in' ? t.noneIn : t.noneOut}</p>
          {/each}
          {/if}
        </div>
        <div class="choice"><button class="yes" onclick={onpick}>{t.fresh}</button></div>
      {:else if view.mode === 'read' && shown}
        {@const mine = shown.from === seat}
        <p class="kind">{mine ? t.sent : t.received} · {fill(t.turn, shown.turn)}</p>
        <h3>{heading(shown)}</h3>
        <p class="with"><img src={arms(view.other)} alt="" />{fill(mine ? t.to : t.from, styled(view.other))}</p>
        <div class="scroll"><p class="message">{shown.text}</p>
          {#if shown.offer}
            {@const o = shown.offer}
            {@const third = o.third ? rn(o.third) : ''}
            {@const giver = rn(shown.from)}
            <div class="terms">
              <h4>{to_.terms}</h4>
              <div class="cols2">
                <div><b>{mine ? to_.youGive : fill(to_.theyGive, giver)}</b>{#each sideLines(o.give, third) as x}<div>{x}</div>{:else}<div class="dash">—</div>{/each}</div>
                <div><b>{mine ? fill(to_.theyAsk, rn(shown.to)) : to_.youAsk}</b>{#each sideLines(o.ask, third) as x}<div>{x}</div>{:else}<div class="dash">—</div>{/each}</div>
              </div>
              <i>{o.turns == null ? to_.noEndText : fill(to_.lastsFor, o.turns)}</i>
            </div>
            {#if o.signed}<p class="state">{fill(to_.signed, o.signed.turn)}</p>
            {:else if turn > (o.till ?? 0)}<p class="state lapsed">{fill(to_.lapsed, o.till ?? 0)}</p>
            {:else}<p class="state"><span class="open" aria-hidden="true"></span>{fill(to_.openTill, o.till ?? 0)}</p>{/if}
          {/if}
        </div>
        <div class="choice">
          <button class="no" onclick={() => (view = { mode: 'list', other: '', box: mine ? 'out' : 'in' })}>{t.back}</button>
          {#if !mine}<button class={shown.offer ? 'no' : 'yes'} onclick={() => reply(shown)}>{t.reply}</button>{/if}
          {#if !mine && !shown.offer && onpropose}<button class="no" onclick={() => onpropose(shown)}>{to_.proposeReply}</button>{/if}
          {#if !mine && shown.offer && !shown.offer.signed && oncounter}<button class="no" onclick={() => oncounter(shown)}>{to_.counter}</button>{/if}
          {#if !mine && shown.offer && !shown.offer.signed && turn <= (shown.offer.till ?? 0) && onaccept}<button class="yes" onclick={() => onaccept(shown)}>{to_.accept}</button>
          {/if}
        </div>
      {:else}
        <p class="head">{fill(t.from, styled(seat))}<br />{fill(t.to, styled(view.other))}</p>
        <input type="text" maxlength="80" placeholder={t.subject} aria-label={t.subject} bind:value={title} oninput={keep} disabled={sending} />
        <textarea rows={text.length > 140 ? 9 : 5} maxlength="2000" placeholder={t.placeholder} aria-label={fill(t.resume, rn(view.other))} bind:value={text} oninput={() => { before = null; keep(); }} disabled={sending}></textarea>
        <div class="polish">{#if before !== null}<button onclick={unpolish}>{t.formalized}</button>{:else}<button title={t.formalHint} disabled={!text.trim() || sending || scribing} onclick={polish}>{scribing ? t.writing : t.formalize}</button>{/if}</div>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <div class="choice">
          {#if view.re}<button class="no" aria-label={t.back} onclick={() => (view = { mode: 'read', other: view.other, id: view.re, box: 'in' })}>←</button>{/if}
          <button class="yes" onclick={send} disabled={sending || !title.trim() || !text.trim()}>{sending ? t.sending : t.send}</button>
        </div>
      {/if}
    </div>
    {#if leaving}<DraftChoice onkeep={finish} ondrop={drop} onback={() => (leaving = false)} />{/if}
  </div>
{/if}

<style>
  .doc { position: absolute; left: 8px; right: 8px; top: calc(8px + env(safe-area-inset-top)); max-width: 460px; margin: 0 auto; z-index: 6; color: #2E2112;
    animation: lay .2s cubic-bezier(.3,.7,.3,1) both; }
  /* On the computer's table: at the left side of the map, which stays in use. */
  :global(.desk .docs) .doc { left: 42px; right: auto; top: 38px; width: 460px; max-width: calc(100% - 84px); margin: 0; }
  :global(.desk .docs) .body { max-height: calc(100dvh - 130px); }
  .paper { position: absolute; left: 0; top: 0; pointer-events: none; filter: drop-shadow(0 10px 9px rgba(0,0,0,.45)) drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
  .body { position: relative; display: flex; flex-direction: column; max-height: calc(100dvh - 190px); padding: 18px 22px 20px; font: 16px/1.35 var(--text); }
  h3 { margin: 0 30px 8px 0; font: 600 21px var(--title); color: #4d0f07; }
  .x { position: absolute; right: 10px; top: 8px; background: none; border: 0; font-size: 26px; line-height: 1; color: #4d0f07; z-index: 1; }
  .scroll { overflow-y: auto; min-height: 0; overscroll-behavior: contain; }
  .tabs { display: flex; gap: 4px; border-bottom: 1.3px solid #4A3A24; flex: none; }
  .tabs button { flex: 1; display: flex; justify-content: center; align-items: center; gap: 7px; min-height: 40px; font: 600 16px var(--title); color: #4A3A24; background: #4A3A2414; border: 1.3px solid #4A3A2466; border-bottom: 0; border-radius: 6px 7px 0 0; }
  .tabs button[aria-selected='true'] { color: #F6ECCB; background: #4d2a12; border-color: #2E2112; }
  .row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 2px; background: none; border: 0; border-bottom: 1px solid #4A3A2455; text-align: left; font: inherit; color: inherit; }
  .row img { width: 26px; height: 31px; flex: none; }
  .who { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .top { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; opacity: .75; }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .when { flex: none; }
  .subject { font: 16px/1.3 var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sealed-row .subject { font: 600 17px var(--title); color: #4d0f07; } .sealed-row .top { opacity: 1; }
  .tag { font: 600 12px var(--title); color: #F6ECCB; background: #4d2a12; border-radius: 3px; padding: 1px 5px; vertical-align: 2px; }
  .terms { margin-top: 10px; padding: 8px 10px 10px; border: 1.3px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; background: rgba(255,250,232,.38); display: flex; flex-direction: column; gap: 6px; }
  .terms h4 { margin: 0; font: 600 18px var(--title); } .terms i { font-size: 14px; }
  .cols2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 15px; line-height: 1.3; } .cols2 b { display: block; font: 600 16px var(--title); margin-bottom: 2px; } .dash { opacity: .5; }
  .state { margin: 8px 0 0; font-size: 15px; display: flex; align-items: center; gap: 8px; font-style: italic; } .state.lapsed { color: #8E2A1C; }
  .open { flex: none; width: 9px; height: 9px; border-radius: 50%; background: #4a7a3a; }
  .dot { flex: none; width: 12px; height: 12px; }
  .sealed-row .dot { border-radius: 7px 5px 6px 8px; background: #A3322A; border: 1px solid #5E1410; }
  .wax { min-width: 22px; height: 22px; border-radius: 12px 10px 11px 13px; background: #A3322A; border: 1px solid #5E1410; color: #F6ECCB; font: 700 12px sans-serif; display: grid; place-items: center; }
  .cnt { min-width: 20px; height: 20px; border-radius: 10px; background: #4d2a12; color: #F6ECCB; font: 700 12px/20px sans-serif; text-align: center; }
  .tabs button[aria-selected='true'] .cnt { background: #F6ECCB; color: #4d2a12; }
  .drow { display: flex; align-items: center; gap: 6px; border-bottom: 1px solid #4A3A2455; } .drow .row { border-bottom: 0; flex: 1; min-width: 0; }
  .sure { display: flex; gap: 4px; }
  .del { flex: none; min-height: 44px; padding: 0 10px; font: 600 14px var(--title); color: #8E1A0E; background: none; border: 1.3px solid #8E1A0E; border-radius: 5px; cursor: pointer; }
  .del.yes { color: #F6ECCB; background: #8E1A0E; }
  .polish { display: flex; justify-content: flex-end; margin-top: 4px; } .polish button { min-height: 40px; padding: 0 10px; background: none; border: 0; font: 15px var(--text); text-decoration: underline; color: #8E2A1C; cursor: pointer; } .polish button:disabled { opacity: .4; text-decoration: none; }
  .none { font-style: italic; margin: 10px 0 4px; }
  .kind { margin: 0 30px 2px 0; font: 600 13px var(--title); letter-spacing: .3px; opacity: .7; }
  .with { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1.3px solid #4A3A24; font-size: 15px; }
  .with img { width: 22px; height: 26px; }
  .message { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
  input { width: 100%; box-sizing: border-box; flex: none; padding: 6px 2px; border: 0; border-top: 1.3px solid #4A3A24; background: #F8EFD033; color: #2E2112; font: 600 17px var(--title); border-radius: 0; }
  input:focus { outline: none; background: #F8EFD066; }
  .head { margin: 0 30px 8px 0; font: 600 16px var(--title); }
  textarea { width: 100%; box-sizing: border-box; resize: none; padding: 4px 2px; border: 0; border-top: 1.3px solid #4A3A24; border-bottom: 1.3px solid #4A3A24; background: #F8EFD033; color: #2E2112; font: 17px/1.4 var(--text); }
  textarea:focus { outline: none; background: #F8EFD066; }
  .error { margin: 6px 0 0; color: #8E1A0E; font-size: 14px; }
  .choice { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; flex: none; }
  .choice button { flex: 1 1 40%; min-height: 44px; padding: 8px 10px; font: 600 16px var(--title); cursor: pointer; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; }
  .yes { color: #F6ECCB; background: #8E1A0E; border: 1.3px solid #4d0f07; box-shadow: 0 2px 0 #4d0f07; }
  .yes:disabled { opacity: .55; }
  .no { color: #2E2112; background: #F4E8C233; border: 1.3px solid #4A3A24; }
  .sealed { position: absolute; inset: 0; display: grid; place-items: center; z-index: 11; pointer-events: none; }
  .env { filter: drop-shadow(0 6px 6px rgba(0,0,0,.45)); animation: leave 1.1s ease-in forwards; }
  @keyframes leave { 0% { opacity: 0; transform: scale(1.3); } 20% { opacity: 1; transform: none; } 55% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-40vh) scale(.25); } }
  @keyframes lay { from { opacity: 0; transform: translateY(-6px) scale(1.015); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .doc, .env { animation: none; } }
</style>
