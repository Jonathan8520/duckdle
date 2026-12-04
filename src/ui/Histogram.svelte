<script lang="ts">
  // Répartition des cases trouvées (0 à 8) : une colonne par score, la sienne en jaune.
  import { formatNumber } from "../lib/i18n.svelte";

  interface Props {
    values: number[];
    mine?: number | null;
    caption: string;
    // Ce qu'une colonne dit à un lecteur d'écran (« 3 sur 8 : 2 défis »), et la légende du jaune.
    describe: (k: number, count: number) => string;
    mineNote?: string;
  }
  let { values, mine = null, caption, describe, mineNote = "" }: Props = $props();
  const most = $derived(Math.max(1, ...values));
</script>

<figure class="chart">
  <ol>
    {#each values as count, k (k)}
      <li class:mine={k === mine}>
        <span class="n num" aria-hidden="true">{formatNumber(count)}</span>
        <span class="bar" style:--h={count / most} aria-hidden="true"></span>
        <span class="k num" aria-hidden="true">{k}</span>
        <span class="visually-hidden">{describe(k, count)}</span>
      </li>
    {/each}
  </ol>
  <figcaption>{caption}{#if mine !== null && mineNote}<span class="note"> · {mineNote}</span>{/if}</figcaption>
</figure>

<style>
  ol {
    display: grid;
    grid-template-columns: repeat(9, minmax(0, 1fr));
    align-items: end;
    gap: 6px;
    height: 132px;
  }
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    height: 100%;
  }
  .bar {
    width: 100%;
    height: calc(var(--h) * 84px + 3px);
    border-radius: 3px 3px 0 0;
    background: var(--rule);
    transform-origin: bottom;
    animation: grow 600ms var(--ease-out) both;
  }
  .mine .bar {
    background: var(--yellow);
    box-shadow: inset 0 0 0 var(--line) var(--ink);
  }
  .n {
    color: var(--ink-3);
    font-size: 12px;
    font-weight: 700;
  }
  .k {
    font-family: var(--f-display);
    font-size: 18px;
    font-weight: 800;
  }
  .mine .k,
  .mine .n {
    color: var(--ink);
  }
  figcaption {
    margin-top: 8px;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
    text-align: center;
  }
  .note {
    font-weight: 600;
  }
  @keyframes grow {
    from {
      transform: scaleY(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
    }
  }
</style>
