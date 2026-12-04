<script lang="ts">
  // Un mode, comme une couverture : sa planche, son nom, le nombre de dessinateurs.
  import ComicImage from "../ui/ComicImage.svelte";
  import type { ModeInfo } from "../lib/data.svelte";
  import { modeName } from "../lib/modes";
  import { t } from "../lib/i18n.svelte";

  let { mode, onopen }: { mode: ModeInfo; onopen: (mode: ModeInfo) => void } = $props();
</script>

<button class="tile" type="button" onclick={() => onopen(mode)}>
  <span class="cover">
    {#if mode.cover}<ComicImage image={mode.cover} position="50% 58%" zoom={1.35} />{/if}
  </span>
  <span class="name">{modeName(mode)}</span>
  <span class="count">{t("common.artists", { n: mode.artists })}</span>
</button>

<style>
  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    min-width: 0;
    text-align: left;
    border-radius: var(--r-frame);
  }
  .cover {
    display: block;
    aspect-ratio: 4 / 3;
    margin-bottom: 8px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
    transition:
      transform var(--d-state) var(--ease-out),
      box-shadow var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .tile:hover .cover {
      transform: translateY(-2px);
      box-shadow: 0 3px 0 var(--ink);
    }
  }
  .tile:active .cover {
    transform: translateY(1px);
  }
  /* Un nom long passe sur deux lignes plutôt que d'être coupé. */
  .name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    text-wrap: balance;
    font-weight: 800;
    font-size: 16px;
    line-height: 1.2;
  }
  .count {
    color: var(--ink-3);
    font-size: 14px;
  }
</style>
