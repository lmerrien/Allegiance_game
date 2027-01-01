<script lang="ts">
  // The shadow a roll of paper lying on the map casts: the roll swept to the north-east, in the direction of the props' and the pieces' shadows
  // (0.8 across, 0.74 up per unit of height). `size` is the roll's thickness; being round, it reaches about half of that beyond its edge.
  // It lies under everything else of its sheet (z-index -1 in the nearest stacking context).
  let { size }: { size: number } = $props();
  const dx = $derived(size * 0.53), dy = $derived(size * 0.49);
</script>

<span class="cast" aria-hidden="true" style="--dx: {dx}px; --dy: {dy}px; --tall: {size + dy}px; --soft: {1.5 + size / 22}px"><i></i></span>

<style>
  .cast { position: absolute; z-index: -1; left: -5px; right: calc(-5px - var(--dx)); top: calc(var(--dy) * -1); height: var(--tall); filter: blur(var(--soft)); opacity: .5; pointer-events: none; }
  i { position: absolute; inset: 0; background: #140c04;
    clip-path: polygon(0 var(--dy), var(--dx) 0, 100% 0, 100% calc(100% - var(--dy)), calc(100% - var(--dx)) 100%, 0 100%); }
</style>
