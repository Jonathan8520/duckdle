<script lang="ts">
  // Le dessin de chaque jeu, au trait épais : son principe en un coup d'œil, sans rien charger.
  import type { GameId } from "../lib/edition";
  let { id }: { id: GameId } = $props();
</script>

<svg viewBox="0 0 160 96" fill="none" stroke="#16130e" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
  {#if id === "odd"}
    {#each [8, 46, 122] as x (x)}
      <rect {x} y="24" width="30" height="44" rx="2" fill="#fbf8f1" />
      <path d="M{x} 42h30M{x + 15} 42v26" />
      <circle cx={x + 15} cy="33" r="3.6" fill="#16130e" stroke="none" />
    {/each}
    <g transform="rotate(9 99 50)">
      <rect x="84" y="12" width="30" height="44" rx="2" fill="#f48cb8" />
      <path d="M84 36h30M94 36v20M104 36v20" />
      <path d="M95 20l8 8M103 20l-8 8" />
    </g>
    <path d="M99 88V72M92 79l7-7 7 7" />
  {:else if id === "line"}
    <path d="M8 78h140M140 70l9 8-9 8" />
    {#each [[14, 34], [54, 26], [110, 14]] as [x, y] (x)}
      <rect {x} {y} width="26" height="36" rx="2" fill="#fbf8f1" />
      <path d="M{x} {y + 14}h26M{x + 13} {y + 14}v22" />
      <circle cx={x + 13} cy="78" r="4.5" fill="#16130e" stroke="none" />
    {/each}
    <rect x="84" y="34" width="20" height="30" rx="2" stroke-dasharray="4 5" />
  {:else if id === "title"}
    <rect x="12" y="14" width="50" height="70" rx="2" fill="#fbf8f1" />
    <path d="M12 38h50M36 38v46M12 62h24" />
    <path d="M12 26h50" stroke-dasharray="1 7" />
    <path d="M80 14h62a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8h-34l-16 16 2-16H80a8 8 0 0 1-8-8V22a8 8 0 0 1 8-8z" fill="#fbf8f1" />
    <path d="M104 28c1-6 15-6 15 2 0 6-7 5-7 11" />
    <circle cx="112" cy="47" r="2.4" fill="#16130e" stroke="none" />
  {:else}
    <g stroke="#fbf8f1">
      <rect x="10" y="14" width="66" height="68" rx="2" fill="#2b261d" />
      <path d="M24 70c4-26 18-40 38-44-2 20-14 36-38 44zM24 70l22-24" />
      {#each [14, 40, 66] as y, i (y)}
        <rect x="90" {y} width="58" height="16" rx="5" fill={i === 1 ? "#ffc414" : "none"} />
      {/each}
    </g>
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
