<script lang="ts">
  // Opening cinematic (phone, demo): a 3D shot of the war room that ends straight above the table, framed exactly like the
  // whole-map view the game starts from. It lies on top of the phone table, which loads underneath; when the shot is over
  // it fades out onto that view and calls onDone, which lets the table do its usual zoom to the player's castle.
  import { onMount } from 'svelte';
  import type { MapView } from '../map/MapView';
  import { t as T } from '../lib/i18n';
  const t = T();

  let { ready, onDone }: { ready: Promise<MapView>; onDone: () => void } = $props();

  let cv: HTMLCanvasElement;
  let fading = $state(false), shown = $state(false);
  let cine: { start(): void; skip(): void; setMap(c: HTMLCanvasElement): void; dispose(): void } | null = null;
  let finished = false, dead = false;

  /** Terrain only, from the small tiles: what the table shows until the live map picture (realms, castles) is ready. */
  async function terrain(): Promise<HTMLCanvasElement> {
    const c = document.createElement('canvas'); c.width = c.height = 1500;
    const g = c.getContext('2d')!; g.fillStyle = '#C6D5D3'; g.fillRect(0, 0, 1500, 1500);
    const load = (i: number, j: number) => new Promise<void>((res) => {
      const im = new Image(); im.onload = () => { g.drawImage(im, i * 512, j * 512); res(); }; im.onerror = () => res(); im.src = `/map/5/${i}_${j}.webp`;
    });
    await Promise.race([Promise.all([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => load(i, j)))), new Promise((r) => setTimeout(r, 1500))]);
    return c;
  }

  async function finish(map: MapView | null) {
    if (finished || dead) return; finished = true;
    if (map) { try { cine?.setMap(map.snapshot(3000)); } catch { /* keep the picture we have */ } }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    fading = true;
    setTimeout(() => { if (!dead) onDone(); }, 600 + 350);   // fade, then a short hold on the whole-map view
  }

  onMount(() => {
    let map: MapView | null = null, ended = false;
    const tryFinish = () => { if (ended && map) finish(map); };
    (async () => {
      try {
        const [base, mod] = await Promise.all([terrain(), import('../intro/cinematic')]);
        if (dead) return;
        cine = await mod.createCinematic(cv, { mapCanvas: base, woodUrl: '/img/wood.jpg', onEnd: () => { ended = true; tryFinish(); setTimeout(() => finish(map), 6000); } });
        if (dead) { cine.dispose(); return; }
        shown = true; cine.start();
        ready.then((m) => {
          map = m;
          const upd = () => { if (!dead && !finished) { try { cine?.setMap(m.snapshot(3000)); } catch { /* ignore */ } } };
          upd(); setTimeout(upd, 1200); setTimeout(upd, 2600);   // again once the finer tiles have arrived
          tryFinish();
        }).catch(() => finish(null));
      } catch { finish(null); }               // no WebGL, or the module did not load: straight to the table
    })();
    return () => { dead = true; cine?.dispose(); };
  });
</script>

<div class="intro" class:fading class:shown aria-hidden="true">
  <canvas bind:this={cv}></canvas>
  {#if !fading}<button class="skip" onclick={() => (cine ? cine.skip() : finish(null))}>{t.splash.skip}</button>{/if}
</div>

<style>
  .intro { position: fixed; inset: 0; z-index: 100; background: #0b0907; opacity: 1; transition: opacity 0.55s ease; touch-action: none; }
  .intro.fading { opacity: 0; pointer-events: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 0.4s; }
  .shown canvas { opacity: 1; }
  .skip {
    position: absolute; top: calc(env(safe-area-inset-top) + 14px); right: 14px; min-height: 44px;
    font: 600 14px/1 var(--text, system-ui); color: #f1e6c8; background: rgba(20, 14, 8, 0.62);
    border: 1px solid rgba(217, 180, 90, 0.6); border-radius: 999px; padding: 0 18px; cursor: pointer; touch-action: manipulation;
  }
</style>
