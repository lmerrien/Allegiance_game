<script lang="ts">
  // The computer's table: the map is a sheet of parchment laid on the wood, with a brass weight on each corner. The map itself (the canvas) is the same
  // as on the phone; it is given here as `children`, cut along the sheet's deckled edge. Light comes from the south-west, as on the pieces and the props.
  import type { Snippet } from 'svelte';
  import { deckle } from '../lib/deckle';
  let { x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: Snippet } = $props();   // the sheet, in the window
  const edge = $derived(deckle(w, h, 7));
  const weights = $derived([[30, 30], [w - 30, 30], [30, h - 38], [w - 30, h - 38]]);
</script>

<svg class="under" width="100%" height="100%" aria-hidden="true">
  <defs><filter id="deskShadow" x="-8%" y="-8%" width="116%" height="116%"><feDropShadow dx="7" dy="-6" stdDeviation="9" flood-color="#000" flood-opacity=".5" /></filter></defs>
  <g transform="translate({x} {y})"><path d={edge} fill="#C6D5D3" filter="url(#deskShadow)" /><path d={edge} transform="translate(-2 2)" fill="#D4C08C" stroke="#6B4A20" stroke-width=".8" stroke-opacity=".5" /></g>
</svg>
<div class="map" style="left: {x}px; top: {y}px; width: {w}px; height: {h}px; clip-path: path('{edge}')">{@render children()}</div>
<svg class="over" style="left: {x}px; top: {y}px" width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
  <defs>
    <clipPath id="deskClip"><path d={edge} /></clipPath>
    <filter id="deskB14" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
    <filter id="deskB6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
    <filter id="deskFray" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="9" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" /></filter>
    <filter id="deskWeight" x="-40%" y="-40%" width="200%" height="200%"><feDropShadow dx="5" dy="-6" stdDeviation="4" flood-color="#000" flood-opacity=".5" /></filter>
    <radialGradient id="deskLight" cx="14%" cy="86%" r="105%"><stop offset="0" stop-color="#FFF1CF" stop-opacity=".30" /><stop offset=".5" stop-color="#FFF1CF" stop-opacity="0" /><stop offset="1" stop-color="#1B130A" stop-opacity=".34" /></radialGradient>
    <linearGradient id="deskBrass" x1=".1" y1=".95" x2=".9" y2=".05"><stop offset="0" stop-color="#FFF0B8" /><stop offset=".35" stop-color="#D9AB48" /><stop offset=".7" stop-color="#9A6E22" /><stop offset="1" stop-color="#5E4012" /></linearGradient>
  </defs>
  <g clip-path="url(#deskClip)" fill="none">
    <rect width={w} height={h} fill="url(#deskLight)" />
    <path d={edge} stroke="#5A3A12" stroke-width="46" opacity=".26" filter="url(#deskB14)" />
    <path d={edge} stroke="#8A5E22" stroke-width="20" opacity=".2" filter="url(#deskB6)" />
    <path d={edge} stroke="#5A3A12" stroke-width="5" opacity=".30" filter="url(#deskFray)" />
    <path d={edge} stroke="#2E1C08" stroke-width="2" opacity=".55" filter="url(#deskFray)" />
  </g>
  {#each weights as [cx, cy]}
    <g filter="url(#deskWeight)" transform="translate({cx} {cy})">
      <circle cy="7" r="20" fill="#4A3210" /><circle cy="3.5" r="20" fill="#7A5A1E" /><circle r="20" fill="url(#deskBrass)" />
      <circle r="14.8" fill="none" stroke="#5E4012" stroke-width="1.2" opacity=".8" /><circle r="16" fill="none" stroke="#FFF0B8" stroke-width=".8" opacity=".7" />
      <circle r="4.4" fill="#8A6420" stroke="#FFF0B8" stroke-width=".8" opacity=".9" />
    </g>
  {/each}
</svg>

<style>
  .under, .over, .map { position: absolute; }
  .under { inset: 0; } .under, .over { pointer-events: none; }
  .over { will-change: transform; overflow: visible; }   /* drawn once and kept: the map moves under it */
</style>
