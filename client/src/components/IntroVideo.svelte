<script lang="ts">
  // Opening video (phone): a pre-rendered 9:16 shot of the war room that ends straight above the table, framed exactly like the
  // whole-map view the game starts from (MapView.overview(): top-left of the world, smallest zoom allowed). It lies over the phone
  // table, which loads underneath; when the video is over it fades out onto that view and calls onDone, which lets the table do
  // its usual zoom to the player's castle.
  //
  // Framing: on a phone the overview always shows 260 d top to bottom, starting at the left edge of the world, so the video is
  // scaled to the screen height and pinned to the left at the end (object-position 0). Earlier on it is centred, then slides left.
  // A screen wider than 0.6 (tablets) cannot be matched: no video there.
  import { onMount } from 'svelte';
  import type { MapView } from '../map/MapView';
  import { t as T } from '../lib/i18n';
  const t = T();

  let { ready, onDone }: { ready: Promise<MapView>; onDone: () => void } = $props();

  let v: HTMLVideoElement;
  let fading = $state(false), shown = $state(false);
  let finished = false, dead = false, raf = 0;
  const sstep = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

  async function finish() {
    if (finished || dead) return; finished = true;
    cancelAnimationFrame(raf);
    await Promise.race([ready, new Promise((r) => setTimeout(r, 6000))]).catch(() => {});   // hold the last frame until the table is up
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (dead) return;
    fading = true;
    setTimeout(() => { if (!dead) onDone(); }, 600 + 350);   // fade, then a short hold on the whole-map view
  }

  function pan() {
    if (v) v.style.objectPosition = `${50 * (1 - sstep(4.6, 7.0, v.currentTime))}% 0%`;
    raf = requestAnimationFrame(pan);
  }

  onMount(() => {
    if (innerWidth / innerHeight > 0.6) { finish(); return; }
    const safety = setTimeout(finish, 20000);
    v.addEventListener('ended', finish);
    v.addEventListener('error', finish);
    v.addEventListener('playing', () => { shown = true; raf = requestAnimationFrame(pan); }, { once: true });
    v.play().catch(finish);                  // autoplay refused: straight to the table
    return () => { dead = true; clearTimeout(safety); cancelAnimationFrame(raf); };
  });
</script>

<div class="intro" class:fading class:shown aria-hidden="true">
  <video bind:this={v} src="/video/intro.mp4" muted playsinline preload="auto" disablepictureinpicture></video>
  {#if !fading}<button class="skip" onclick={finish}>{t.splash.skip}</button>{/if}
</div>

<style>
  .intro { position: fixed; inset: 0; z-index: 100; background: #0b0907; opacity: 1; transition: opacity 0.55s ease; touch-action: none; }
  .intro.fading { opacity: 0; pointer-events: none; }
  video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 0; display: block; opacity: 0; transition: opacity 0.3s; }
  .shown video { opacity: 1; }
  .skip {
    position: absolute; top: calc(env(safe-area-inset-top) + 14px); right: 14px; min-height: 44px;
    font: 600 14px/1 var(--text, system-ui); color: #f1e6c8; background: rgba(20, 14, 8, 0.62);
    border: 1px solid rgba(217, 180, 90, 0.6); border-radius: 999px; padding: 0 18px; cursor: pointer; touch-action: manipulation;
  }
</style>
