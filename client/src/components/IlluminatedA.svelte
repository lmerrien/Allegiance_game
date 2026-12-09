<script lang="ts">
  // Lettrine de l'écran-titre: cadre d'or, fond lapis semé de losanges, A vermillon filet d'or, vrilles et feuilles.
  // Dessin repris tel quel de l'ancienne page (228 × 214 unités).
  const VINES = [
    'M146 34C186 10 214 36 196 60C184 76 164 66 172 52C177 44 188 48 185 56',
    'M146 112C182 128 208 108 196 90',
    'M24 150C10 176 34 196 58 186C74 178 70 160 56 164',
    'M64 154C74 180 104 190 126 176C140 166 134 148 120 152',
  ];
  // x, y, rotation, échelle, couleur
  const LEAVES: [number, number, number, number, string][] = [
    [160, 24, -30, 0.8, '#3E7A3A'], [188, 24, 15, 0.7, '#B8321F'], [200, 46, 70, 0.7, '#3E7A3A'], [178, 70, 150, 0.7, '#2F5E8E'],
    [176, 122, 10, 0.8, '#3E7A3A'], [198, 110, -60, 0.7, '#B8321F'], [14, 170, 100, 0.8, '#3E7A3A'], [46, 192, 20, 0.7, '#B8321F'],
    [86, 186, -10, 0.8, '#3E7A3A'], [122, 184, -50, 0.7, '#2F5E8E'], [136, 158, -100, 0.6, '#3E7A3A'],
  ];
  const BUDS: [number, number][] = [[196, 60], [196, 90], [58, 186]];
  const CORNERS: [number, number][] = [[4.5, 4.5], [145.5, 4.5], [4.5, 145.5], [145.5, 145.5]];
</script>

<svg width="228" height="214" viewBox="-4 -4 228 214" aria-hidden="true">
  <defs>
    <linearGradient id="ia-gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FBE59A" /><stop offset=".35" stop-color="#D9A83C" />
      <stop offset=".7" stop-color="#9A6E22" /><stop offset="1" stop-color="#E6C25A" />
    </linearGradient>
    <pattern id="ia-lat" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="16" height="16" fill="#1E3A6E" />
      <rect x="7" y="7" width="3" height="3" fill="#D9A83C" opacity=".55" />
      <path d="M0 0H16M0 0V16" stroke="#2F5E8E" stroke-width=".8" />
    </pattern>
  </defs>
  <g fill="none" stroke="#7A5A1E" stroke-width="3" stroke-linecap="round">
    {#each VINES as d}<path {d} />{/each}
  </g>
  <g fill="none" stroke="#D9A83C" stroke-width="1.3" stroke-linecap="round">
    {#each VINES as d}<path {d} />{/each}
  </g>
  {#each LEAVES as [x, y, r, s, c]}
    <g transform="translate({x} {y}) rotate({r}) scale({s})">
      <path d="M0 0C6-9 18-9 26 0C18 9 6 9 0 0z" fill={c} stroke="#1d3d1b" stroke-width=".8" />
      <path d="M2 0H22" stroke="#cfe3a0" stroke-width=".8" opacity=".7" />
    </g>
  {/each}
  {#each BUDS as [cx, cy]}<circle {cx} {cy} r="3.4" fill="#D9A83C" stroke="#7A5A1E" stroke-width=".8" />{/each}
  <rect x="0" y="0" width="150" height="150" rx="5" fill="url(#ia-gold)" stroke="#5E4012" stroke-width="1.6" />
  <rect x="9" y="9" width="132" height="132" rx="2" fill="url(#ia-lat)" stroke="#5E4012" stroke-width="1.2" />
  <rect x="9" y="9" width="132" height="132" rx="2" fill="none" stroke="#FBE59A" stroke-width=".8" opacity=".7" />
  <g font-family="Uncial Antiqua, IM Fell DW Pica, serif" font-size="134" text-anchor="middle">
    <text x="75" y="120" fill="none" stroke="#2a0a05" stroke-width="9" stroke-linejoin="round">A</text>
    <text x="75" y="120" fill="none" stroke="url(#ia-gold)" stroke-width="5.5" stroke-linejoin="round">A</text>
    <text x="75" y="120" fill="#B8321F">A</text>
    <text x="75" y="120" fill="none" stroke="#FFB59A" stroke-width=".8" opacity=".6" transform="translate(-1.4 -1.4)">A</text>
  </g>
  <g fill="#D9A83C" stroke="#5E4012" stroke-width=".8">
    {#each CORNERS as [cx, cy]}<circle {cx} {cy} r="2.6" />{/each}
  </g>
</svg>

<style>
  svg { flex: none; overflow: visible; display: block; }
</style>
