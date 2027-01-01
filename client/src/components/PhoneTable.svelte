<script lang="ts">
  // The game table, on the phone and on the computer: one logic, two layouts.
  // Phone: the map fills the screen; five objects wait in a wooden drawer. Computer (`desk`): the map is a sheet laid on the wooden table (DeskFrame),
  // the five objects stand in a column at its right, and a document opens at its left while the map stays in use.
  // Orders are given on the map (drag an army); the objects only open documents.
  import { onMount, onDestroy } from 'svelte';
  import Parchment from './Parchment.svelte';
  import DeskFrame from './DeskFrame.svelte';
  import TreasuryDoc from './TreasuryDoc.svelte';
  import PaperCard from './PaperCard.svelte';
  import Guide from './Guide.svelte';
  import { guideCard, guideLocks, type GuideIn } from '../lib/guide';
  import LettersDoc, { type LetterView } from './LettersDoc.svelte';
  import OfferDoc from './OfferDoc.svelte';
  import VassalBook from './VassalBook.svelte';
  import { playerName } from '../lib/players';
  import AgreementsDoc from './AgreementsDoc.svelte';
  import { acceptLines } from '../lib/offer';
  import { formalize } from '../lib/formal';
  import { api, NoAnswer, type GameState, type Notice, type Order, type Pledge, type Letter, type Agreement, type Offer, type Contracts } from '../lib/api';
  import { MapView, hue, hueDeg, type Ask, type Hover } from '../map/MapView';
  import { t as T, domain } from '../lib/i18n';
  import { realmName, nameReportLine } from '../lib/names';
  import { tipSeen, tipMark, resetTips } from '../lib/tips';
  import { profile, can } from '../lib/profile';
  const t = T();

  let { seat, token, intro = false, hold = null, desk = false, onReady }: { seat: string; token: string; intro?: boolean; desk?: boolean; hold?: Promise<void> | null; onReady?: (map: MapView) => void } = $props();   // hold: the opening cinematic; the zoom to the castle waits for it

  type Prop = 'book' | 'scroll' | 'pile' | 'clock' | 'chest';
  // The profile (lib/profiles.js on the server) says which props the drawer shows: on, greyed out (not built yet, not tappable) or hidden.
  const prof = profile();
  const PROPS: { id: Prop; img: string; label: string }[] = (['book', 'scroll', 'pile', 'clock', 'chest'] as Prop[])
    .filter((id) => prof.props?.[id] !== 'hidden')
    .map((id) => ({ id, img: id === 'pile' && can('letters') ? 'letters' : id, label: id === 'pile' && can('letters') ? t.letters.title : id === 'scroll' && can('agreements') ? t.agree.title : t.table.props[id] }));
  const TALL: Record<Prop, number> = { book: 92, scroll: 74, pile: 92, clock: 98, chest: 84 };   // their heights on the computer's table
  const GREY = PROPS.map((p) => p.id).filter((id) => prof.props?.[id] === 'grey');
  // Dispatches (profile feature `letters`): what is open in the sheet is kept when the sheet is lowered to look at the map.
  const mail = can('letters') && !GREY.includes('pile');
  let letters = $state<Letter[]>([]);
  let lv = $state<LetterView>({ mode: 'list', other: '' });
  const unread = $derived(letters.filter((l) => l.to === seat && !l.read));
  function writeTo(realm: string, fromChip: boolean) { lv = { mode: 'write', other: realm, fromChip }; sheet = 'pile'; open = false; showHint(null); }
  // Offers (profile feature `agreements`): the scroll chip on a castle opens the sheet that writes one; an offer letter is accepted from Messages.
  let agreements = $state<Agreement[]>([]);                                   // the agreements this player is a party to (the scrolls)
  // A chip on the Agreements prop for each agreement not yet looked at (the other player accepted one of my offers); opening the menu clears it.
  const agrSeenKey = `allegiance.agreements.seen.${seat}`;
  let agrSeen = $state<number[]>((() => { try { return JSON.parse(localStorage.getItem(agrSeenKey) || '[]'); } catch { return []; } })());
  const newAgr = $derived(can('agreements') ? agreements.filter((a) => !agrSeen.includes(a.id)) : []);
  function markAgreementsSeen() {
    if (!agreements.some((a) => !agrSeen.includes(a.id))) return;
    agrSeen = agreements.map((a) => a.id);
    try { localStorage.setItem(agrSeenKey, JSON.stringify(agrSeen)); } catch { /* storage unavailable */ }
  }
  $effect(() => { if (sheet === 'scroll' && can('agreements')) markAgreementsSeen(); });
  const loadAgreements = () => { if (can('agreements')) api.agreements(seat, token).then((r) => (agreements = r.agreements)).catch(() => { /* offline: next time */ }); };
  onMount(loadAgreements);
  let offerTo = $state<string | null>(null), offerBase = $state<Offer | undefined>(undefined), offerRe = $state(0);
  function offerTo_(realm: string, base?: Offer, re = 0) { offerTo = realm; offerBase = base; offerRe = re; sheet = null; open = false; showHint(null); }
  // Answering an offer with terms of one's own: the sheet starts from the terms received, mirrored, and sends a new offer.
  function propose(l: Letter) { lv = { mode: 'list', other: '', box: 'in' }; offerTo_(l.from, undefined, l.id); }   // answer an ordinary letter with a fresh proposal
  function counter(l: Letter) { if (l.offer) { lv = { mode: 'list', other: '' }; offerTo_(l.from, l.offer, l.id); } }
  function pickThird(exclude: string[], done: (realm: string | null) => void) { map?.pickRealm(exclude, done); }
  function offerClosed() { offerTo = null; offerBase = undefined; offerRe = 0; }
  let accepting = $state<Letter | null>(null), acceptBusy = $state(false);
  const acceptCard = $derived.by(() => {
    const l = accepting, o = l?.offer; if (!l || !o) return null;
    const x = t.offer;
    return { title: x.askTitle, yes: x.doAccept, no: x.notNow, lines: acceptLines(o, rn(l.from), o.third ? rn(o.third) : '') };
  });
  // A few words may go with the acceptance (optional): they travel as a letter to the sender; "Help me write" embellishes them.
  let replyText = $state(''), replyBefore = $state<string | null>(null), replyScribing = $state(false);
  $effect(() => { if (!accepting) { replyText = ''; replyBefore = null; } });
  async function polishReply() {
    const l = accepting; if (!l || replyScribing || !replyText.trim()) return; const was = replyText; replyScribing = true;
    let out: string;
    try { out = (await api.improveLetter(seat, token, was, rn(l.from), rn(seat), l.id)).text; }
    catch { out = formalize(was, { to: rn(l.from), from: rn(seat) }); }
    replyScribing = false; if (accepting !== l || replyText !== was) return;
    replyBefore = was; replyText = out;
  }
  async function confirmAccept() {
    const l = accepting; if (!l || acceptBusy) return; const words = replyText.trim();
    acceptBusy = true; navigator.vibrate?.(30); accepting = null; lv = { mode: 'list', other: '', box: 'in' };   // back to the main message list, not to the letter just answered
    try { const r = await api.acceptOffer(seat, token, l.id, words); letters = r.letters; agreements = r.agreements; }
    catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : t.offer.acceptFailed + e.message; setTimeout(() => (status = ''), 5000); }
    finally { acceptBusy = false; }
  }
  function pickRecipient() { sheet = null; open = false; lv = { mode: 'list', other: '' }; map?.pickRecipient(); }
  const sealArms = (k: string) => { const i = Math.max(0, keys.indexOf(k)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  let zooming = $state(intro && (prof.zoom !== false || !!hold));   // the opening zoom: the drawer, handle included, stays out of sight until it is over
  const zoomIn = intro && (prof.zoom !== false || !!hold);   // the test profile skips the opening zoom

  // The computer's layout: the sheet of the map, and the column of objects at its right.
  let winW = $state(innerWidth), winH = $state(innerHeight);
  const MARGIN = 18, column = $derived(winW < 1100 ? 120 : 150);
  const sheetBox = $derived({ x: MARGIN, y: MARGIN, w: Math.max(320, winW - MARGIN - column), h: Math.max(320, winH - 2 * MARGIN) });
  let hover = $state<Hover | null>(null);
  const docOpen = $derived((!!sheet && sheet !== 'book') || !!offerTo);
  const hoverAt = $derived.by(() => {                // beside the thing, toward the inside of the map
    if (!hover) return ''; const h = hover, left = h.left ?? h.x > sheetBox.w / 2, y = Math.max(40, Math.min(sheetBox.h - 60, h.y));
    if (left && docOpen && h.x - h.r - 250 < 510) return `left: ${Math.max(516, h.x - 40)}px; top: ${Math.min(sheetBox.h - 60, h.below ?? h.y + h.r + 50)}px`;   // never over the document at the left: below the ring
    return `${left ? `right: ${sheetBox.w - h.x + h.r + 10}px` : `left: ${h.x + h.r + 10}px`}; top: ${y}px`;
  });
  let lettersDoc = $state<{ escape: () => void }>(), offerDoc = $state<{ escape: () => void }>();
  // Escape closes what is in front: a confirmation card, the book and the agreements listen for themselves; then the letter or the offer (which ask
  // about unfinished words), any other document, and last what is selected on the map.
  function onKey(e: KeyboardEvent) {
    if (!desk || e.key !== 'Escape' || e.defaultPrevented || card || acceptCard) return;
    if (sheet === 'book' && can('contracts') || sheet === 'scroll' && can('agreements')) return;
    if (sheet === 'pile' && mail) lettersDoc?.escape(); else if (sheet) sheet = null; else if (offerTo && !hint) offerDoc?.escape(); else if (backTo) backTo = null; else map?.escape();
  }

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
  let busy = $state(false);
  let now = $state(Date.now());
  let timer = 0, saveT = 0, noteTimer = 0;
  let tip = $state<string | null>(null);
  let tipT = 0;
  function showTip(id: string) {
    if (prof.tips === false || tipSeen(seat, id)) return;
    tipMark(seat, id); tip = id; clearTimeout(tipT); tipT = window.setTimeout(() => { if (tip === id) tip = null; }, 11000);
  }
  function onTip(ev: 'select' | 'move' | 'banner' | 'stack') {
    if (ev === 'select') { tipMark(seat, 'pick'); if (tip === 'pick') tip = null; showTip('order'); }
    else if (ev === 'stack') { tipMark(seat, 'pick'); showTip('stack'); }
    else if (ev === 'banner') showTip('banner');
    else { tipMark(seat, 'order'); tipMark(seat, 'pick'); if (!tipSeen(seat, 'cancel')) showTip('cancel'); else showTip('deselect'); }
  }
  // Notices of acts done by another realm are not shown for now (9 Dec): they are only used to refresh the board.
  let notices = $state<Notice[]>([]);
  let pledges = $state<Pledge[]>([]);
  // Vassal contracts (the Vassals book) and their levies (on the map). The book wears a chip when a liege has written new terms, or when a contract I was the liege of has ended.
  let ct = $state<Contracts>({ contracts: [], next: [] });
  let strip = $state<{ tid: string; place: string; n: number; of: number } | null>(null);
  const bookKey = `allegiance.contracts.seen.${seat}`;
  let bookSeen = $state<Record<string, string>>((() => { try { return JSON.parse(localStorage.getItem(bookKey) || '{}'); } catch { return {}; } })());
  let ctReady = $state(false);
  const sigOf = (c: Contracts['contracts'][number]) => (c.lord === seat ? 'L|' + (S?.state?.led?.titles?.[c.tid]?.name ?? '') : `V|${c.lord}|${c.next ? c.next.c + ',' + c.next.a : c.c + ',' + c.a}`);
  const bookNews = $derived(ct.contracts.filter((c) => c.lord !== seat && sigOf(c) !== bookSeen[c.tid] && !(sigOf(c).endsWith('|0,0') && !bookSeen[c.tid])).length);
  const endedNow = $derived(ctReady ? Object.keys(bookSeen).filter((k) => bookSeen[k].startsWith('L|') && !ct.contracts.some((c) => c.tid === k && c.lord === seat)).map((k) => bookSeen[k].slice(2)) : []);
  let ended = $state<string[]>([]);                 // what the open book says has ended (kept until it is closed)
  function keepBook() {
    bookSeen = Object.fromEntries(ct.contracts.map((c) => [c.tid, sigOf(c)]));
    try { localStorage.setItem(bookKey, JSON.stringify(bookSeen)); } catch { /* storage unavailable */ }
  }
  $effect(() => { if (sheet === 'book' && ctReady) { if (endedNow.length && !selfEnded) ended = endedNow; selfEnded = false; if (JSON.stringify(Object.fromEntries(ct.contracts.map((c) => [c.tid, sigOf(c)]))) !== JSON.stringify(bookSeen)) keepBook(); } else if (sheet !== 'book' && ended.length) ended = []; });
  let selfEnded = false;                            // I dissolved it myself: no need to be told
  // the liege's side is noted without opening the book, so that a renunciation is noticed later
  $effect(() => { if (ctReady && ct.contracts.some((c) => c.lord === seat && !bookSeen[c.tid])) { bookSeen = { ...bookSeen, ...Object.fromEntries(ct.contracts.filter((c) => c.lord === seat).map((c) => [c.tid, sigOf(c)])) }; try { localStorage.setItem(bookKey, JSON.stringify(bookSeen)); } catch { /* storage unavailable */ } } });
  function keepContracts(c: Contracts) { ct = c; ctReady = true; map?.setContracts(c); }
  const loadContracts = async () => { if (!can('contracts') || map?.acting) return; try { const c = await api.contracts(seat, token); if (!map?.acting) keepContracts(c); } catch { /* offline: next time */ } };
  function bookActed(c: Contracts, links: boolean) { if (links) selfEnded = true; keepContracts(c); if (links) void load(false); }
  function bookLevy(tid: string) {
    sheet = null; open = false;
    if (!map?.startLevy(tid)) { status = fill(t.levy.noArmy, domain(S?.state.led.titles[tid]?.name ?? '')); setTimeout(() => (status = ''), 4000); }
  }
  const news = $derived(can('contracts') ? bookNews + (sheet === 'book' ? 0 : endedNow.length) : 0);
  let backTo = $state<string | null>(null);        // the title shown on the map from the book: a card offers the way back to it
  const bookArms = (who: string) => { const i = Math.max(0, keys.indexOf(who)); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent((window as any).Pieces.armsSVG(i, hueDeg(i), 64)); };
  function keepPledges(list: Pledge[]) { pledges = list; map?.setPledges(list); }
  const rn = (k: string | null | undefined) => realmName(S?.state, k);   // a realm by its name, never its letter
  const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((acc, x, i) => acc.replaceAll(`{${i}}`, String(x)), s);
  const noteText = (n: Notice) => n.kind === 'lower'
    ? fill(n.by === n.owner ? t.notice.byArmy : t.notice.byBanner, rn(n.by), n.army!)
    : fill(t.notice[n.kind], rn(n.by), domain(n.title!));

  // Acts (lowering a banner, pledging): a hint while a gesture is under way, then a written confirmation before anything is sent.
  let ask = $state<Ask | null>(null);
  let hint = $state<'pickLiege' | 'pickTitle' | 'startOwn' | 'pickRecipient' | 'pickThird' | null>(null);
  let hintT = 0;
  function showHint(h: typeof hint) { clearTimeout(hintT); hint = h; if (h === 'startOwn') hintT = window.setTimeout(() => (hint = null), 4500); }
  let sending = $state(false);
  const card = $derived.by(() => {
    if (!ask) return null;
    if (ask.kind === 'unclaim') { const U = t.unclaim; return { title: fill(U.ask, ask.names[0]), lines: [fill(U.now, ask.turns, ask.need)], yes: U.doIt, no: U.cancel }; }
    if (ask.kind === 'lower') {
      const L = t.lower, who = fill(ask.names.length > 1 ? L.armies : L.army, ask.names.join(', '));
      return ask.mine
        ? { title: fill(L.askMine, rn(ask.banner), who), lines: [fill(L.nowMine, rn(ask.banner))], yes: L.doLower, no: L.cancel }
        : { title: fill(L.askTheirs, rn(ask.owner), who), lines: [fill(L.nowTheirs, rn(ask.owner))], yes: L.doLower, no: L.cancel };
    }
    if (ask.kind === 'release') {
      const L = t.levy, many = ask.names.length > 1;
      return { title: fill(many ? L.askN : L.ask, ask.place, ask.names.length), lines: [fill(many ? L.nowN : L.now, ask.place), ...(ask.owed ? [fill(L.owed, ask.owed)] : [])], yes: L.doIt, no: L.cancel };
    }
    const p = t.pledge;
    if (ask.kind === 'pledge') return { title: fill(p.askPledge, domain(ask.name), rn(ask.to)), yes: p.doPledge, no: p.cancel, lines: [fill(p.withIt, ask.provinces, rn(ask.to)),
      ...(ask.leaves ? [fill(p.willLeave, rn(ask.leaves))] : []), ...(ask.ownLiege ? [fill(p.leavesOwn, domain(ask.ownLiege))] : [])] };
    if (ask.kind === 'accept') return { title: fill(p.askAccept, rn(ask.from)), yes: p.doAccept, no: p.notNow,
      lines: [fill(p.willReport, domain(ask.name), domain(ask.targetName), ask.provinces), ...(ask.leaves ? [fill(p.theyLeave, rn(ask.leaves))] : [])] };
    return { title: fill(p.askWithdraw, domain(ask.name), rn(ask.to)), yes: p.doWithdraw, no: p.keep, lines: [fill(p.withdrawNow, rn(ask.to))] };
  });
  function dropAsk() { ask = null; map?.clearPledge(); }
  function confirmAsk() {
    if (!ask || sending) return;
    if (ask.kind === 'lower') { const a = ask; ask = null; map?.lower(a.names); return; }
    if (ask.kind === 'release') { const a = ask; ask = null; void map?.release(a.names); return; }
    if (ask.kind === 'unclaim') { const a = ask; ask = null; void map?.unclaim(a.names); return; }   // closes at once; the act is shown before the server answers
    void sendPledgeAct(ask);
  }
  /** The card closes at once and the board shows the act straight away (chip, letter, cord); the server's answer then replaces
   *  the pledge list. If the server refuses, the list goes back as it was and the reason is shown. */
  async function sendPledgeAct(a: Exclude<Ask, { kind: 'lower' | 'release' | 'unclaim' }>) {
    const before = pledges;
    sending = true; navigator.vibrate?.(30); dropAsk(); status = '';
    keepPledges(a.kind === 'pledge' ? [...before, { id: -1, from: seat, to: a.to, tid: a.title }] : before.filter((q) => q.id !== a.id));
    try {
      const r = await api.pledgeAct(seat, token, a.kind === 'pledge' ? { act: 'pledge', title: a.title, to: a.to }
        : a.kind === 'accept' ? { act: 'accept', id: a.id, target: a.target } : { act: 'withdraw', id: a.id });
      keepPledges(r.pledges);
      if (a.kind === 'accept') await load(false); void loadContracts();
    } catch (e: any) { keepPledges(before); status = e instanceof NoAnswer ? t.table.noAnswer : e.message; setTimeout(() => (status = ''), 5000); }
    finally { sending = false; }
  }
  // Acts done by the other party (e.g. a banner lowered) are polled every few seconds; a new one refreshes the board so the colour change shows.
  // A new turn on the server (closed by another player, by the deadline, or by us while the page was in the background) also reloads the board, with the march.
  let polling = false, mailTimer = 0;
  async function pollNotices() {
    if (polling) return; polling = true;
    try {
      if (mail) api.letters(seat, token).then((m) => (letters = m.letters)).catch(() => { /* offline: next time */ });
      loadAgreements(); void loadContracts();
      api.claimsOrdered(seat, token).then((r) => map?.setOtherClaims(r.claims)).catch(() => { /* offline: next time */ });
      const [r, pl] = await Promise.all([api.notices(seat, token), api.pledges(seat, token)]);
      if (!sending) keepPledges(pl.pledges);              // not while an act of mine is on its way (it would undo what the board shows)
      const fresh = r.notices.length !== notices.length;
      notices = r.notices;
      const newTurn = !!S && r.turn !== S.turn;
      if ((fresh || newTurn) && map && !busy) await load(newTurn);
    } catch { /* hors ligne: on réessaie au prochain passage */ }
    finally { polling = false; }
  }
  // Mail is checked more often than the rest (every 3 s while the page is in view), so a letter just sent shows its chip at once.
  let mailBusy = false;
  async function pollMail() {
    if (!mail || mailBusy || document.visibilityState !== 'visible') return; mailBusy = true;
    try { const m = await api.letters(seat, token); letters = m.letters; } catch { /* offline: next time */ } finally { mailBusy = false; }
  }
  // Back from another app or a locked screen: the phone paused the page, so check at once instead of waiting for the next poll.
  function onVisible() { if (document.visibilityState === 'visible' && map) { void pollNotices(); void pollMail(); } }

  const left = $derived.by(() => {
    if (!S?.deadline) return '';
    const ms = Date.parse(S.deadline) - now;
    if (ms <= 0) return t.table.closing;
    const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
  });
  const moveOrders = $derived(orders.filter((o) => o.op === 'move'));

  // ---------- the guide of a scripted demo (lib/guide.ts; the story itself is played by the server, lib/scenario.js) ----------
  const script = $derived(S?.state?.script as { name: string; run: string; phase: string; t: number; forced?: boolean; cast?: { me: string; foe: string; ally: string; meArmy?: string; foeArmy?: string; ally?: string } } | undefined);
  let guideReady = $state(false);                 // after the opening zoom
  let selCount = $state(0);
  let seenTick = $state(0);                       // bumps when an information card is closed
  const seenKey = (id: string) => `allegiance.guide.${script?.run}.${id}`;
  const seen = (id: string) => { void seenTick; try { return !!localStorage.getItem(seenKey(id)); } catch { return false; } };
  const markSeen = (id: string) => { try { localStorage.setItem(seenKey(id), '1'); } catch { /* stockage indisponible */ } seenTick++; };
  const allyLetters = $derived(letters.filter((l) => l.to === seat && l.from === script?.cast?.ally).sort((a, b) => a.id - b.id));
  const guideIn = $derived.by((): GuideIn | null => {
    if (!script || !S) return null;
    const mine = S.state.discs.filter((d: any) => d.owner === seat);
    return {
      phase: script.phase, t: script.t || 0, selected: selCount, armies: mine.length,
      // armies in the line: those with a march ordered this turn, and the one that already holds the first invader
      lined: new Set([...(script.phase === 'muster' ? mine.filter((u: any) => S!.state.discs.some((f: any) => f.owner === script.cast?.foe && Math.hypot(u.x - f.x, u.y - f.y) < 35.5)).map((u: any) => u.name) : []), ...orders.filter((o) => o.op === 'move').map((o) => o.army)].filter((n) => mine.some((d: any) => d.name === n))).size,
      meMoved: orders.some((o) => o.op === 'move' && o.army === (script.cast?.meArmy || 'U4')),
      moves: new Set(orders.filter((o) => o.op === 'move' && mine.some((d: any) => d.name === o.army)).map((o) => o.army)).size,
      replied: allyLetters[0]?.read === true, replied2: allyLetters[1]?.read === true,
      claimOrdered: orders.some((o) => o.op === 'claim'), claimStanding: (S.state.claims || []).some((c: any) => mine.some((d: any) => d.id === c.armyId)),
      flagOrdered: orders.some((o) => o.op === 'flag'), busy, seen, selectedOnce: seen('selected'),
    };
  });
  const gcard = $derived(guideIn && guideReady ? guideCard(guideIn) : null);
  const NOT_YET = { banner: t.guide.notYet, claim: t.guide.notYet };
  const glocks = $derived(guideIn ? guideLocks(guideIn) : script ? { chips: NOT_YET, props: 'all' as const } : null);   // before the guide is ready, everything is held back
  // The Close-the-turn button of a scripted demo: drawn at the top right from the first time the guide asks for it, and kept for the rest of the demo.
  const endBtn = $derived(!!script && guideReady && (seen('closeShown') || !!gcard?.close));
  $effect(() => { if (script && gcard?.close && !seen('closeShown')) markSeen('closeShown'); });
  const UNBUILT = $derived(new Set<Prop>([...GREY, ...PROPS.map((p) => p.id).filter((id) =>
    glocks?.props === 'all' || (glocks?.props === 'allButClock' && id !== 'clock'))]));
  $effect(() => { map?.setLocks(glocks?.chips ?? {}); });
  $effect(() => { if (selCount > 0 && script && !seen('selected')) markSeen('selected'); });
  $effect(() => { if (script?.phase === 'march' && guideIn && guideIn.moves >= 1 && selCount === 0 && !seen('practice')) markSeen('practice'); });   // a march ordered and the army let go: the gesture is learnt
  // The camera follows the story: it goes where the card points when the card appears.
  const armyAt = (name?: string, owner?: string): [number, number] | null => { const d = (S?.state.discs || []).find((a: any) => a.name === name && (!owner || a.owner === owner)); return d ? [d.x / 34, d.y / 34] : null; };
  let looked = '';
  $effect(() => {
    const id = gcard?.id, look = gcard?.look; if (!id || !look || id === looked || !map || !script) return;
    looked = id;
    const cast = script.cast || ({} as any), mine = (S?.state.discs || []).filter((a: any) => a.owner === seat && a.name !== (cast.meArmy || 'U4'));
    if (look === 'ally') {                           // Sussex's castle, with the front in the corner of the view
      const c = (S?.state.structures || []).find((b: any) => b.owner === cast.ally && (b.kind === 'castle' || b.kind === 'capital'));
      if (c) { open = false; sheet = null; map.flyTo(c.x / 34, c.y / 34 - 2, 24); }
      return;
    }
    if (look === 'both') {                           // the army that claimed and Sussex's castle, together, below the card
      const c = (S?.state.structures || []).find((b: any) => b.owner === cast.ally && (b.kind === 'castle' || b.kind === 'capital')), u = (S?.state.discs || []).find((d: any) => d.name === (cast.meArmy || 'U4') && d.owner === seat);
      if (c && u) { open = false; sheet = null; map.flyTo((c.x + u.x) / 68, (c.y + u.y) / 68 - 3.4, 22); }
      return;
    }
    if (look === 'front') {                          // both lines of armies at once, kept below the card
      const f = (S?.state.discs || []).filter((d: any) => d.owner === seat || d.owner === cast.foe || d.flag === seat);
      if (!f.length) return;
      const xs = f.map((d: any) => d.x / 34), ys = f.map((d: any) => d.y / 34);
      open = false; sheet = null; map.flyTo((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 - 3, 28);
      return;
    }
    const south = mine.sort((a: any, b: any) => b.y - a.y)[0];
    const p = look === 'south' ? (south ? [south.x / 34, south.y / 34] as [number, number] : null) : look === 'foe' ? armyAt(cast.foeArmy || 'V4') : armyAt(cast.meArmy || 'U4');
    if (p) { open = false; sheet = null; map.flyTo(p[0], p[1], 30); }
  });
  $effect(() => { if (UNBUILT.has(sheet as Prop)) sheet = null; });
  // The letter the guide asks for is already written (kept as the draft for Sussex); the guest only presses Send.
  $effect(() => {
    if (gcard?.id !== 'ask' || !script?.cast?.ally || seen('drafted')) return;
    try { localStorage.setItem(`allegiance.draft.${seat}.${script.cast.ally}.0`, JSON.stringify({ title: t.guide.letterTitle, text: t.guide.letterText })); } catch { /* storage unavailable */ }
    markSeen('drafted');
  });
  function guideNext() { if (gcard) markSeen(gcard.id); }
  function guideShow(what: 'drawer' | 'free') {
    if (what === 'drawer') { sheet = null; open = true; return; }
    // "Show me" on the card that asks for more armies: the Wiltshire army that none of ours faces yet
    const ds = S?.state.discs || [], cast = script?.cast, mine = ds.filter((d: any) => d.owner === seat);
    const free = ds.filter((d: any) => d.owner === cast?.foe && !mine.some((u: any) => Math.hypot(u.x - d.x, u.y - d.y) < 35.5));
    const f = free.find((d: any) => !orders.some((o) => o.op === 'move' && mine.some((u: any) => u.name === o.army && Math.hypot((o.x ?? 0) - d.x / 34, (o.y ?? 0) - d.y / 34) < 1.6))) || free[0];
    if (f && map) { open = false; sheet = null; map.flyTo(f.x / 34, f.y / 34, 34); }
  }

  function badge(p: Prop): number { return p === 'scroll' ? (can('agreements') ? newAgr.length : orders.length) : p === 'pile' && mail ? unread.length : p === 'book' ? news : 0; }

  function persist(list: Order[]) {
    orders = list;
    clearTimeout(saveT);
    saveT = window.setTimeout(async () => {
      try { await api.sendOrders(seat, token, list, S?.turn); status = ''; }
      catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : t.table.notSaved + e.message; }
    }, 350);
  }

  async function load(animate = false) {
    const [st, mine] = await Promise.all([api.state(), api.orders(seat, token).catch(() => ({ turn: 0, orders: [] as Order[] }))]);
    S = st;
    orders = mine.turn === st.turn ? mine.orders : [];
    map!.setState(st, keys, animate);
    map!.setOrders(orders);
    await loadContracts();
  }

  onMount(async () => {
    const meta = await api.meta();
    keys = meta.realms || '';
    map = new MapView(canvas, {
      seat, token, maxScale: desk ? 80 : 40, maxTiles: desk ? 240 : 90,
      onHover: desk ? (h) => (hover = h) : undefined,
      onOrders: persist,
      onTip,
      onTouchMap: () => { if (desk) return; if (open) open = false; sheet = null; },   // the computer keeps the document open beside the map
      onAsk: (a) => (ask = a),
      onHint: showHint,
      onWrite: writeTo,
      onOffer: offerTo_,
      onLevy: (x) => (strip = x),
      onContracts: (c) => (ct = c),
      onSelect: (a) => (selCount = a.filter((n) => S?.state.discs.some((d: any) => d.name === n && d.owner === seat)).length),
    });
    if (new URLSearchParams(location.search).has('debug')) (window as any).__mv = map;   // test hook (?debug)
    if (zoomIn) map.overview();           // start on the whole world, not the default close-up, while tiles and state load
    await map.loadTiles();
    if (zoomIn) map.overview();           // again, now that the world size (WD) is known
    await load();
    onReady?.(map);                       // the cinematic takes its table picture from here
    if (hold) await hold;                 // ... and hands over when its last frame (the whole-map view) is on screen
    if (zoomIn) open = false;             // the table appears with the drawer shut and out of sight: the map alone, then the zoom
    if (zoomIn) map.intro(3600, 26); else map.centreOnSeat(26);
    setTimeout(() => showTip('pick'), zoomIn ? 4000 : 800);
    setTimeout(() => { zooming = false; open = false; }, zoomIn ? 3700 : 0);   // zoom over: the handle slides up, drawer closed
    setTimeout(() => (guideReady = true), zoomIn ? 3800 : 400);
    timer = window.setInterval(() => (now = Date.now()), 15000);
    await pollNotices(); noteTimer = window.setInterval(pollNotices, 6000); mailTimer = window.setInterval(pollMail, 3000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
  });
  onDestroy(() => {
    clearInterval(timer); clearInterval(noteTimer); clearInterval(mailTimer); clearTimeout(saveT); map?.destroy();
    document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('pageshow', onVisible);
  });

  function pick(p: Prop) {
    sheet = sheet === p ? null : p; backTo = null;
    if (sheet === 'book' && can('contracts')) { open = false; map?.endLevy(); }
    if (sheet === 'pile' && mail && lv.mode !== 'write') lv = { mode: 'list', other: '' };
  }

  // Resolving takes about a minute. If the phone drops the request (the browser was sent to the background), the server goes on:
  // keep the lords marching and watch for the new turn instead of reporting a failure.
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function waitForTurn(from: number, ms = 300000): Promise<boolean> {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      await sleep(4000);
      try { if ((await api.notices(seat, token)).turn !== from) return true; } catch { /* still offline: keep waiting */ }
    }
    return false;
  }
  async function endTurn() {
    if (busy) return; busy = true; status = t.table.marching;
    if (script) { sheet = null; open = false; }
    const from = S?.turn ?? 0;
    try {
      clearTimeout(saveT); await api.sendOrders(seat, token, orders, S?.turn);
      try { await api.demo.resolve(token); }
      catch (e) { if (!(e instanceof NoAnswer) || !(await waitForTurn(from))) throw e; }
      await load(true); status = ''; sheet = null; open = false;
    }
    catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : e.message; } finally { busy = false; }
  }
  async function restart() {
    if (busy) return; busy = true;
    try { resetTips(); const s = await api.demo.reset(seat); location.replace('/?' + new URLSearchParams({ seat: s.seat, token: s.token, layout: desk ? 'table' : 'phone', intro: '1' })); }
    catch (e: any) { status = e instanceof NoAnswer ? t.table.noAnswer : e.message; busy = false; }
  }
  // Replay of the last turn's march (hourglass sheet): close the sheet and drawer so the map is clear, then let the armies slide again.
  const marched = $derived(MapView.replayCount(S));
  function replay() { if (busy || !map) return; sheet = null; open = false; map.replay(); }
  function cancelOrder(o: Order) { if (o.army) map?.cancelMove(o.army); orders = map!.orders; }
</script>

<svelte:window bind:innerWidth={winW} bind:innerHeight={winH} onkeydown={onKey} />
{#snippet sea()}<canvas bind:this={canvas}></canvas>{/snippet}
<div class="root" class:desk style:--col="{column}px">
  {#if desk}<DeskFrame {...sheetBox}>{@render sea()}</DeskFrame>{:else}{@render sea()}{/if}
  <div class="docs" style={desk ? `left: ${sheetBox.x}px; top: ${sheetBox.y}px; width: ${sheetBox.w}px; height: ${sheetBox.h}px` : ''}>
  {#if hover && !ask}<div class="hover" class:slow={!hover.chip} role="tooltip" style={hoverAt}><b>{hover.title}</b>{#if hover.text}<span>{hover.text}</span>{/if}</div>{/if}

  {#if gcard && !ask && sheet !== 'pile'}<Guide card={gcard} onnext={guideNext} onshow={guideShow} lowered={endBtn} />{/if}
  {#if tip && !sheet}
    <div class="tip" role="status"><span>{(t.tips as Record<string, string>)[tip]}</span><button onclick={() => (tip = null)}>{t.tips.dismiss}</button></div>
  {/if}
  {#if hint && !ask}<div class="hint" role="status">{hint === 'pickRecipient' ? t.letters.pickRecipient : hint === 'pickThird' ? t.offer.pickThirdHint : t.pledge[hint]}</div>{/if}
  {#if acceptCard}
    <PaperCard title={acceptCard.title} lines={acceptCard.lines} yes={acceptCard.yes} no={acceptCard.no} onyes={confirmAccept} onno={() => (accepting = null)}>
      <div class="reply">
        <div class="replyhead"><label for="reply-words">{t.offer.replyWords}</label>
          {#if replyBefore !== null}<button onclick={() => { replyText = replyBefore ?? ''; replyBefore = null; }}>{t.letters.formalized}</button>
          {:else if replyText.trim()}<button disabled={replyScribing} onclick={polishReply}>{replyScribing ? t.letters.writing : t.letters.formalize}</button>{/if}</div>
        <textarea id="reply-words" rows="3" maxlength="600" placeholder={t.offer.replyPlaceholder} bind:value={replyText} oninput={() => (replyBefore = null)}></textarea>
      </div>
    </PaperCard>
  {/if}
  {#if offerTo && !sheet}
    <OfferDoc bind:this={offerDoc} {seat} {token} state={S?.state} {keys} to={offerTo} turn={S?.turn ?? 1} base={offerBase} re={offerRe} onletters={(l) => (letters = l)} onpickthird={pickThird} onclose={offerClosed} />
  {/if}
  {#if card}
    <PaperCard title={card.title} lines={card.lines} yes={card.yes} no={card.no} onyes={confirmAsk} onno={() => (ask = null)} />
  {/if}
  {#if status && !busy}<div class="status">{status}</div>{/if}
  {#if (script ? endBtn && gcard?.id !== 'ask' : prof.endButton && !sheet) && !busy && !ask}
    <button class="endbtn" onclick={endTurn} aria-label={t.table.closeTurn}>
      <svg viewBox="0 0 40 56" width="14" height="20" aria-hidden="true"><path class="g" d="M9 4c0 14 9 16 11 24-2 8-11 10-11 24M31 4c0 14-9 16-11 24 2 8 11 10 11 24M5 4h30M5 52h30" /><path class="s" d="M11 7c0 9 6 12 9 19 3-7 9-10 9-19z" /></svg>
      {t.table.closeTurn}
    </button>
  {/if}
  {#if busy}
    <!-- the turn is being played: a small hourglass that pours, then turns over (top right, where the Close the turn button was) -->
    <div class="wait" role="status" aria-label={t.table.marching}>
      <svg viewBox="0 0 40 56" width="30" height="42" class="hg" aria-hidden="true">
        <g class="sandtop"><path d="M11 7c0 9 6 12 9 19 3-7 9-10 9-19z" /></g>
        <g class="sandbot"><path d="M11 49c0-9 6-12 9-19 3 7 9 10 9 19z" /></g>
        <path class="glass" d="M9 4c0 14 9 16 11 24-2 8-11 10-11 24M31 4c0 14-9 16-11 24 2 8 11 10 11 24" />
        <path class="frame" d="M5 4h30M5 52h30" />
      </svg>
    </div>
  {/if}

  {#if sheet === 'chest'}
    <Parchment initial={t.treasury.title[0]} title={t.treasury.title.slice(1)} subtitle={t.treasury.subtitle}
      colour="#8B5E34" closeLabel={t.table.closeSheet} onclose={() => (sheet = null)} ready={chestReady}>
      <TreasuryDoc {seat} {token} {orders} turn={S?.turn} game={S?.state} onready={() => (chestReady = true)} />
    </Parchment>
  {:else if sheet === 'pile' && mail}
    <LettersDoc bind:this={lettersDoc} {seat} {token} state={S?.state} {keys} {letters} turn={S?.turn ?? 1} onaccept={(l) => (accepting = l)} oncounter={counter} onpropose={can('agreements') ? propose : undefined} onresumeoffer={(to, re) => { const l = letters.find((x) => x.id === re); lv = { mode: 'list', other: '' }; offerTo_(to, l?.offer, re); }} bind:view={lv} onletters={(l) => { letters = l; if (script) void load(false); }} onpick={pickRecipient} onclose={() => (sheet = null)} />
  {:else if sheet === 'scroll' && can('agreements')}
    <AgreementsDoc {seat} state={S?.state} {keys} {agreements} turn={S?.turn ?? 1} onclose={() => (sheet = null)} />
  {:else if sheet === 'book' && can('contracts')}
    <VassalBook flat={desk && sheetBox.w >= 600} fit={Math.min(1, (sheetBox.w - 16) / 871, (sheetBox.h - 20) / 560)} {seat} {token} game={S?.state} {keys} turn={S?.turn ?? 1} contracts={ct.contracts} {ended} start={backTo} news={news > 0} onclose={() => { sheet = null; backTo = null; }} onlevy={bookLevy} onmap={(k) => { sheet = null; open = false; backTo = k; map?.showTitle(k); }} onacted={bookActed} />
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
              <li><span>{o.op === 'flag' ? t.orders.banner : (t.orders as Record<string, string>)[o.op] ?? o.op} · {o.op === 'raise' ? S?.state.structures.find((b: any) => b.id === o.building)?.name ?? '' : o.army}{#if o.op === 'flag'} · {o.color === 'none' ? t.ring.ownColours : o.color}{/if}</span>
                {#if o.op === 'move'}<button onclick={() => cancelOrder(o)}>{t.table.cancel}</button>{/if}</li>
            {/each}
          </ul>
          <p class="soon">{t.table.savedNote}</p>
        {/if}
      {:else if sheet === 'pile'}
        <h2>{t.table.dispatches} {S?.turn}</h2>
        {#if S?.report?.length}<ul>{#each S.report as l}<li>{nameReportLine(l, S.state, keys)}</li>{/each}</ul>
        {:else}<p class="soon">{t.table.quiet}</p>{/if}
      {:else if sheet === 'book'}
        <h2>{t.table.vassalsTitle}</h2>
        <p class="soon">{t.table.vassalsSoon}</p>
      {:else if sheet === 'clock'}
        <h2>{t.table.clockTitle}</h2>
        <div class="row"><span>{t.table.turn}</span><b>{S?.turn}</b></div>
        <div class="row"><span>{t.table.deadline}</span><b>{left || '—'}</b></div>
        {#if !script}<button class="big" disabled={busy} onclick={endTurn}>{busy ? t.table.marching : t.table.closeTurn}</button>{/if}
        <button class="again" disabled={busy || !marched} onclick={replay}>{marched ? t.table.replay : t.table.noReplay}</button>
        {#if prof.restart !== false}<button class="small" disabled={busy} onclick={restart}>{t.table.restart}</button>{/if}
      {/if}
    </div>
  {/if}

  {#if strip && !sheet && !ask}
    <!-- the levy of one contract, designated on the map: the count, the vassal's armies one by one, then back to the book -->
    <div class="levy" role="group" aria-label={fill(t.levy.strip, strip.place)}>
      <button class="step" aria-label={t.levy.prev} onclick={() => map?.stepLevy(-1)}><svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true"><path d="M11 2 3 11l8 9" /></svg></button>
      <div><b>{fill(t.levy.strip, strip.place)}</b><span aria-live="polite">{fill(t.levy.count, strip.n, strip.of)}</span></div>
      <button class="step" aria-label={t.levy.next} onclick={() => map?.stepLevy(1)}><svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true"><path d="M3 2l8 9-8 9" /></svg></button>
      <button class="done" onclick={() => { map?.endLevy(); sheet = 'book'; }}>{t.levy.done}</button>
    </div>
  {/if}
  {#if backTo && !sheet && !strip && !ask && S?.state?.led?.titles?.[backTo]}
    {@const d = S.state.led.titles[backTo]}
    <!-- the seat of a title, shown from the Vassals book: the way back to the page left open -->
    <div class="back">
      <img src={bookArms(d.holder)} alt="" width="34" /><span><b>{playerName(keys, d.holder)}</b><i>{d.name}</i></span>
      <button class="shut" aria-label={t.book.dismiss} onclick={() => (backTo = null)}>×</button>
      <button class="go" onclick={() => (sheet = 'book')}>‹ {t.book.backToBook}</button>
    </div>
  {/if}
  {#if mail && !sheet && !strip && !backTo && lv.mode === 'write' && !hint}
    <button class="resume" onclick={() => (sheet = 'pile')}>{t.letters.resume.replace('{0}', rn(lv.other))}</button>
  {/if}

  </div>

  <div class="drawer" class:open class:away={zooming}>
    <button class="lip" aria-label={open ? t.table.closeDrawer : t.table.openDrawer} onclick={() => (open = !open)}>
      <span class="knob"></span>
      {#if !open && ((can('agreements') && newAgr.length) || news)}<span class="cnt">{(can('agreements') ? newAgr.length : 0) + news}</span>{/if}
      {#if !open && mail && unread.length}<span class="cnt mailcnt">✉{unread.length}</span>{/if}
    </button>
    <div class="shelf">
      {#each PROPS as p}
        <button class="prop" style:--tall="{TALL[p.id]}px" class:on={sheet === p.id} class:beckon={gcard?.beckon === p.id && sheet !== p.id} disabled={UNBUILT.has(p.id)} onclick={() => pick(p.id)}>
          <span class="pimg">
            <img src={`/img/props/${p.img}.png`} alt="" draggable="false" />
            {#if p.id === 'pile' && mail && unread.length}<img class="sealArms" src={sealArms(unread[unread.length - 1].from)} alt="" />{/if}
          </span>
          {#if badge(p.id) && !UNBUILT.has(p.id)}<span class="b">{badge(p.id)}</span>{/if}
          <span class="l">{p.id === 'clock' && left ? left : p.label}</span>
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  /* The documents and the messages are laid on the screen on the phone, on the map's sheet on the computer. */
  .docs { display: contents; }
  .root.desk { background: url(/img/table-wood.jpg) center/cover, #4A3220; }
  .desk .docs { display: block; position: absolute; pointer-events: none; z-index: 2; }
  .desk .docs > :global(*) { pointer-events: auto; }
  .desk .docs > .hover { pointer-events: none; }
  .hover { position: absolute; z-index: 5; width: max-content; max-width: 230px; transform: translateY(-50%); padding: 7px 12px 8px; background: #F4EAD0; color: #2E2112; border: 1.3px solid #4A3A24;
    border-radius: 5px 7px 4px 8px; box-shadow: 4px -3.7px 6px #140c0470; font: 16px/1.25 var(--text); }
  .hover b { display: block; font: 600 18px/1.2 var(--title); } .hover span { display: block; }
  .hover.slow { animation: hoverin .12s .3s both; } @keyframes hoverin { from { opacity: 0; } }
  .back { position: absolute; left: 12px; right: 12px; bottom: calc(96px + env(safe-area-inset-bottom)); z-index: 6; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px 12px; padding: 12px 14px; background: #E9DBB2; border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; box-shadow: 0 8px 12px #0000006b; }
  .back span { display: flex; flex-direction: column; gap: 3px; } .back b { font: 700 21px/1 var(--title); } .back i { font: 16px/1 var(--text); font-style: normal; }
  .back button { cursor: pointer; color: #2E2112; } .back .shut { width: 44px; height: 44px; background: none; border: 0; font: 26px var(--text); }
  .back .go { grid-column: 1 / -1; min-height: 44px; background: #F4E8C2; border: 1.3px solid #4A3A24; border-radius: inherit; font: 600 17px var(--title); }
  .root { position: fixed; inset: 0; overflow: hidden; background: #2A1C10; color: #2E2112; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .wait { position: absolute; right: 10px; top: calc(8px + env(safe-area-inset-top)); z-index: 6; width: 54px; height: 54px; border-radius: 50%;
    display: grid; place-items: center; background: #F4EAD0ee; border: 1px solid #6B4A2088; box-shadow: 0 3px 10px #0006; }
  .endbtn { position: absolute; right: 10px; top: calc(10px + env(safe-area-inset-top)); z-index: 6; min-height: 44px; padding: 8px 16px; display: flex; align-items: center; gap: 8px;
    color: #F6ECCB; background: #8E1A0E; border: 1.3px solid #4d0f07; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; box-shadow: 0 2px 0 #4d0f07, 0 4px 10px #0007; font: 600 16px var(--title); cursor: pointer; }
  .endbtn .g { fill: none; stroke: #F6ECCB; stroke-width: 3.2; stroke-linecap: round; }
  .endbtn .s { fill: #E3B960; }
  .hg { animation: turnover 4s ease-in-out infinite; transform-origin: 50% 50%; }
  .hg .glass { fill: none; stroke: #4d0f07; stroke-width: 2; stroke-linecap: round; }
  .hg .frame { fill: none; stroke: #4d0f07; stroke-width: 3.4; stroke-linecap: round; }
  .hg .sandtop path, .hg .sandbot path { fill: #B8862B; }
  .hg .sandtop { transform-box: fill-box; transform-origin: 50% 100%; animation: pourTop 4s linear infinite; }
  .hg .sandbot { transform-box: fill-box; transform-origin: 50% 100%; animation: pourBot 4s linear infinite; }
  @keyframes pourTop { 0% { transform: scaleY(1); } 80%, 100% { transform: scaleY(0.03); } }
  @keyframes pourBot { 0% { transform: scaleY(0.03); } 80%, 100% { transform: scaleY(1); } }
  @keyframes turnover { 0%, 82% { transform: rotate(0); } 100% { transform: rotate(180deg); } }
  @media (prefers-reduced-motion: reduce) { .hg, .hg .sandtop, .hg .sandbot { animation-duration: 12s; } }
  .levy { position: absolute; left: 10px; right: 10px; max-width: 420px; margin: 0 auto; top: calc(10px + env(safe-area-inset-top)); z-index: 6; height: 56px; display: flex; align-items: center; color: #2E2112; background: #F4EAD0; border: 1.4px solid #2E2112; border-radius: 5px; box-shadow: 0 3px 8px rgba(20,12,4,.45); }
  .levy div { flex: 1; text-align: center; } .levy b { display: block; font: 600 19px/1.1 var(--title); } .levy span { display: block; margin-top: 3px; font: 16px/1.1 var(--text); }
  .levy button { cursor: pointer; } .step { width: 44px; height: 54px; flex: none; border: 0; padding: 0; background: none; } .step path { fill: none; stroke: #8E2A1C; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .levy .done { height: 44px; margin-right: 6px; padding: 0 12px; color: #2E2112; background: #F4E8C2; border: 1.3px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; font: 600 17px var(--title); }
  .status { position: absolute; left: 50%; top: calc(10px + env(safe-area-inset-top)); transform: translateX(-50%); background: #4d0f07ee; color: #F4EAD0; padding: 6px 12px; border-radius: 3px; font-size: 14px; }

  .tip { position: absolute; left: 12px; right: 12px; bottom: calc(86px + env(safe-area-inset-bottom)); display: flex; gap: 10px; align-items: center; justify-content: space-between; background: #F4EAD0f5; color: #4A1B0C; border: 1px solid #993C1D; border-radius: 3px; padding: 8px 8px 8px 12px; font: 16px var(--text); box-shadow: 0 3px 10px #000a; z-index: 5; }
  .tip button { background: #993C1D; color: #F4EAD0; border: 0; border-radius: 3px; padding: 6px 10px; font: 600 15px var(--title); white-space: nowrap; }
  .hint { position: absolute; left: 12px; right: 12px; bottom: calc(40px + env(safe-area-inset-bottom)); text-align: center; background: #4d0f07ee; color: #F4EAD0; padding: 8px 12px; border-radius: 3px; font: 15px var(--text); pointer-events: none; z-index: 4; }
  .drawer { position: absolute; left: 0; right: 0; bottom: 0; transform: translateY(calc(100% - 0px)); transition: transform .35s cubic-bezier(.3,.8,.3,1);
    background: url(/img/wood.jpg) center/cover, #4A3220; border-top: 3px solid #1a0f06; box-shadow: 0 -6px 18px #000a; padding-bottom: env(safe-area-inset-bottom); }
  .drawer.open { transform: none; }
  .drawer.away { transform: translateY(calc(100% + 40px)); }
  .lip { position: absolute; left: 50%; top: -24px; transform: translateX(-50%); width: 92px; height: 24px; border: 3px solid #1a0f06; border-bottom: 0; border-radius: 10px 10px 0 0;
    background: url(/img/wood.jpg) center/cover, #4A3220; padding: 0; cursor: pointer; }
  .knob { position: absolute; left: 50%; top: 5px; width: 46px; height: 9px; transform: translateX(-50%); border-radius: 5px; background: linear-gradient(#f3d98a, #9a7424 60%, #5e4012); box-shadow: 0 1px 2px #000a; }
  .cnt { position: absolute; right: -8px; top: -9px; min-width: 20px; height: 20px; border-radius: 10px; background: #8E1A0E; color: #fff; font: 700 12px sans-serif; display: grid; place-items: center; border: 1px solid #F4EAD0; }
  .shelf { display: flex; justify-content: space-around; align-items: flex-end; padding: 10px 6px 8px; height: 84px; box-sizing: content-box; }
  .prop { position: relative; background: none; border: 0; padding: 0; width: 19%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; color: #F4EAD0; }
  .pimg { position: relative; display: block; line-height: 0; max-width: 100%; }
  .prop .sealArms { position: absolute; left: 47.8%; top: 71%; width: 14%; height: auto; transform: translate(-50%, -50%); filter: none; }
  .prop.on .sealArms { transform: translate(-50%, calc(-50% - 5px)); }
  .mailcnt { right: auto; left: -14px; width: auto; padding: 0 5px; }
  .resume { position: absolute; left: 50%; transform: translateX(-50%); top: calc(10px + env(safe-area-inset-top)); z-index: 5; padding: 8px 14px; white-space: nowrap;
    font: 600 15px var(--title); color: #2E2112; background: url(/img/map-paper.jpg), #F4EAD0; border: 1.3px solid #4A3A24; border-radius: 5px 7px 4px 8px; box-shadow: 0 4px 10px #000a; }
  .prop img { max-width: 100%; max-height: 54px; object-fit: contain; filter: drop-shadow(0 3px 3px #000a); transition: transform .15s; }
  .prop.on img, .prop:active img { transform: translateY(-5px) scale(1.06); }
  .prop:disabled { cursor: default; }
  .prop.beckon img { animation: beckon 1.4s ease-in-out infinite; }   /* the guide points at this prop */
  @keyframes beckon { 0%, 100% { transform: none; filter: drop-shadow(0 3px 3px #000a); } 50% { transform: translateY(-7px) scale(1.08); filter: drop-shadow(0 0 9px #f3d98a) drop-shadow(0 3px 3px #000a); } }
  .prop:disabled img { filter: grayscale(1) brightness(.8) drop-shadow(0 3px 3px #000a); opacity: .45; transform: none; }
  .prop:disabled .l { opacity: .45; }
  .prop .l { font: 600 13px var(--title); letter-spacing: .2px; margin-top: 4px; text-shadow: 0 1px 2px #000; white-space: nowrap; }
  .b { position: absolute; right: 8%; top: 2px; min-width: 18px; height: 18px; border-radius: 9px; background: #8E1A0E; color: #fff; font: 700 11px sans-serif; display: grid; place-items: center; border: 1px solid #F4EAD0; }

  /* ---------- the computer's table ---------- */
  .desk .sheet { left: 42px; right: auto; top: 40px; bottom: auto; width: 360px; max-height: calc(100% - 90px); }
  .desk .back { left: 60px; right: auto; bottom: 30px; width: 340px; }
  .desk .levy { top: 30px; } .desk .status, .desk .resume { top: 30px; }
  .desk .tip, .desk .hint { max-width: 480px; margin: 0 auto; bottom: 34px; }
  .desk .endbtn, .desk .wait { right: 66px; top: 26px; }
  .desk .drawer { left: auto; top: 0; width: var(--col); transform: none; transition: none; background: none; border: 0; box-shadow: none; padding: 0; z-index: 3; }
  .desk .lip { display: none; }
  .desk .shelf { flex-direction: column; justify-content: space-between; align-items: center; height: 100%; box-sizing: border-box; padding: 34px 0; }
  .desk .prop { width: 100%; height: auto; cursor: pointer; } .desk .prop:disabled { cursor: default; }
  .desk .prop img { filter: none; }   /* their shadow is painted with them */
  .desk .prop:disabled img { filter: grayscale(1) brightness(.8); }
  .desk .prop .pimg > img:first-child { height: min(var(--tall), 11.5vh); max-height: none; max-width: none; }
  .desk .pimg { width: max-content; max-width: none; }
  .desk .prop .l { font-size: 19px; margin-top: 8px; } .desk .prop.on .l { color: #F3D98A; }
  .desk .prop:not(:disabled):hover img:not(.sealArms) { transform: translateY(-4px); } .desk .prop:focus-visible { outline: 2px solid #F3D98A; outline-offset: 4px; }
  .desk .b { right: 22%; min-width: 22px; height: 22px; font-size: 13px; border-radius: 11px; }

  .sheet { position: absolute; left: 12px; right: 12px; bottom: calc(112px + env(safe-area-inset-bottom)); max-height: 55%; overflow: auto; padding: 16px 18px 18px;
    background: url(/img/parchment.jpg) center/cover, #F4EAD0; border: 1px solid #6B4A20; border-radius: 4px; box-shadow: 5px -4.6px 8px #140c0480; }
  .sheet h2 { margin: 0 0 10px; font: 600 22px var(--title); color: #4d0f07; }
  .sheet ul { margin: 0; padding-left: 18px; } .sheet li { margin: 4px 0; display: flex; justify-content: space-between; gap: 8px; font-size: 15px; }
  .row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dotted #6B4A2088; font-size: 16px; }
  .soon { font-style: italic; opacity: .7; font-size: 14px; margin: 10px 0 0; }
  .x { position: absolute; right: 8px; top: 4px; background: none; border: 0; font-size: 26px; color: #4d0f07; }
  .sheet li button, .small { background: none; border: 1px solid #6B4A20; border-radius: 3px; color: #4d0f07; font: 600 14px var(--title); padding: 3px 8px; }
  .big { width: 100%; margin-top: 12px; padding: 14px; font: 600 19px var(--title); color: #F4EAD0; background: #8E1A0E; border: 0; border-radius: 4px; box-shadow: 0 3px 0 #4d0f07; }
  .big[disabled] { opacity: .7; } .small { margin-top: 12px; }
  .again { width: 100%; margin-top: 10px; padding: 11px; font: 600 17px var(--title); color: #4d0f07; background: #F4EAD0aa; border: 1.5px solid #8E1A0E; border-radius: 4px; }
  .again[disabled] { opacity: .55; border-color: #6B4A20; }
  .reply { margin-top: 10px; }
  .replyhead { display: flex; align-items: center; gap: 8px; } .replyhead label { flex: 1; font: italic 15px var(--text); color: #6A5532; }
  .replyhead button { min-height: 36px; background: none; border: 0; font: 14px var(--text); text-decoration: underline; color: #8E2A1C; }
  .reply textarea { width: 100%; box-sizing: border-box; resize: none; padding: 8px 10px; border: 1.4px solid #4A3A24; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; background: rgba(255,250,232,.45); color: #2E2112; font: 16px/1.35 var(--text); }
  .reply textarea:focus { outline: none; background: rgba(255,250,232,.7); }
</style>
