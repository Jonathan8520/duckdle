<script lang="ts">
  // Répartition des cases trouvées (0 à 8) : une colonne par score, la sienne en jaune.
  import { formatNumber } from "../lib/i18n.svelte";

  let { values, mine = null, caption }: { values: number[]; mine?: number | null; caption: string } = $props();
  const most = $derived(Math.max(1, ...values));
</script>

<figure class="chart">
  <ol>
    {#each values as count, k (k)}
      <li class:mine={k === mine}>
        <span class="n num">{formatNumber(count)}</span>
        <span class="bar" style:--h={count / most}></span>
        <span class="k num">{k}</span>
      </li>
    {/each}
  </ol>
  <figcaption>{caption}</figcaption>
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
