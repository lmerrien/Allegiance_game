<script lang="ts">
  // Shown on a sheet that has unfinished words when the player taps its ×: keep them as a draft (found again in Messages, under Drafts),
  // delete them, or go on writing. The sheet closes completely after the first two.
  import { t as T } from '../lib/i18n';
  const t = T().letters;
  let { onkeep, ondrop, onback }: { onkeep: () => void; ondrop: () => void; onback: () => void } = $props();
</script>

<div class="veil" role="alertdialog" aria-label={t.keepTitle}>
  <h4>{t.keepTitle}</h4>
  <p>{t.keepSub}</p>
  <button class="yes" onclick={onkeep}>{t.keep}</button>
  <button class="drop" onclick={ondrop}>{t.drop}</button>
  <button class="no" onclick={onback}>{t.keepWriting}</button>
</div>

<style>
  .veil { position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; justify-content: center; gap: 10px; padding: 22px 26px; box-sizing: border-box;
    background: rgba(238,224,185,.93); border-radius: 8px; color: #2E2112; font: 16px/1.3 var(--text); }
  h4 { margin: 0; font: 600 23px var(--title); color: #4d0f07; } p { margin: 0 0 4px; font-style: italic; }
  button { min-height: 46px; padding: 8px 10px; font: 600 17px var(--title); cursor: pointer; border-radius: 5px 7px 4px 8px / 7px 4px 8px 5px; border: 1.4px solid #4A3A24; color: #2E2112; background: transparent; }
  .yes { color: #F6ECCB; background: #8E1A0E; border-color: #4d0f07; box-shadow: 0 2px 0 #4d0f07; }
  .drop { color: #8E1A0E; border-color: #8E1A0E; }
  button:focus-visible { outline: 2px solid #8E2A1C; outline-offset: 2px; }
</style>
