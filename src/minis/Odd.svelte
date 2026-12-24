<script lang="ts">
  // L'intrus : quatre planches, une seule d'une autre main. Un geste, et la réponse.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import ComicImage from "../ui/ComicImage.svelte";
  import Rich from "../ui/Rich.svelte";
  import type { OddRound } from "../lib/minis";
  import { toItem, storyTitle, type People } from "../lib/data.svelte";
  import { showKeys } from "../lib/ui.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    round: OddRound;
    people: People;
    // Planche choisie, une fois la réponse donnée.
    chosen: number | null;
    // Les quatre planches sont affichées ou déclarées introuvables.
    ready: boolean;
    onready: () => void;
    onanswer: (choice: number, correct: boolean) => void;
    onfail: () => void;
    onzoom: (index: number) => void;
  }
  let { round, people, chosen, ready, onready, onanswer, onfail, onzoom }: Props = $props();
  const items = $derived(round.items.map(toItem));
  const name = (i: number) => people[items[i].artist]?.name ?? items[i].artist;
  // N'importe laquelle des trois autres.
  const regular = $derived(round.odd === 0 ? 1 : 0);
  const answered = $derived(chosen !== null);
  let settled = 0;
  function settle(): void {
    settled += 1;
    if (settled === round.items.length) onready();
  }
</script>

<div class="odd">
  <div class="grid" role="group" aria-label={t("mini.odd.rule")}>
    {#each items as item, i (item.id)}
      {@const stranger = i === round.odd}
      <button
        type="button"
        class="page"
        class:answered
        class:stranger={answered && stranger}
        class:same={answered && !stranger}
        class:missed={chosen === i && !stranger}
        disabled={!ready}
        aria-keyshortcuts={showKeys && !answered ? String(i + 1) : undefined}
        aria-label={answered ? `${name(i)} ${item.year}, ${storyTitle(item)}` : t("mini.odd.pick", { n: i + 1 })}
        onclick={() => (answered ? onzoom(i) : onanswer(i, stranger))}
      >
        <ComicImage image={item.image} eager fit="cover" position="50% 40%" zoom={1.04} onready={settle} onfail={() => {
          settle();
          onfail();
        }} />
        {#if showKeys && !answered}<span class="key" aria-hidden="true">{i + 1}</span>{/if}
        {#if answered}
          <span class="label"><b>{name(i)}</b> {item.year}</span>
          {#if stranger}<span class="badge good"><Check size={22} strokeWidth={3} aria-hidden="true" /></span>
          {:else if chosen === i}<span class="badge bad"><X size={22} strokeWidth={3} aria-hidden="true" /></span>{/if}
        {/if}
      </button>
    {/each}
  </div>
  {#if answered}
    <p class="explain">
      <Rich key="mini.odd.explain">{#snippet odd()}<b>{name(round.odd)}</b>{/snippet}{#snippet main()}<b>{name(regular)}</b>{/snippet}</Rich>
    </p>
  {/if}
</div>

<style>
  .odd {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    height: 100%;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(2, minmax(0, 1fr));
    gap: 10px;
    flex: 1;
    min-height: 0;
  }
  .page {
    position: relative;
    min-height: 0;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
    transition:
      transform var(--d-state) var(--ease-out),
      opacity var(--d-state) var(--ease-out);
  }
  .page:not(.answered):active {
    transform: scale(0.98);
  }
  @media (hover: hover) {
    .page:not(.answered):hover {
      box-shadow: 0 0 0 4px var(--print-y);
    }
  }
  .answered {
    cursor: zoom-in;
  }
  .same :global(.comic) {
    opacity: 0.62;
  }
  .stranger {
    border-color: var(--blue);
    box-shadow: 0 0 0 4px var(--blue);
    z-index: 1;
    animation: pop 420ms var(--ease-pop);
  }
  .missed {
    border-color: var(--red);
    box-shadow: 0 0 0 3px var(--red);
  }
  .label {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 5px 8px 6px;
    background: var(--surface);
    border-top: var(--line) solid var(--ink);
    font-size: 13px;
    line-height: 1.2;
    text-align: left;
  }
  .badge {
    position: absolute;
    top: 8px;
    left: 8px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }
  .key {
    position: absolute;
    top: 8px;
    left: 8px;
  }
  .good {
    background: var(--blue);
    color: var(--on-blue);
  }
  .bad {
    background: var(--red);
    color: var(--on-red);
  }
  .explain {
    font-size: 16px;
    line-height: 1.35;
  }
  @keyframes pop {
    40% {
      transform: scale(1.03);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stranger {
      animation: none;
    }
  }
  /* Téléphone couché : une rangée de quatre, pour voir des planches et non des bandes. */
  @media (max-height: 520px) and (min-width: 560px) {
    .odd {
      gap: 6px;
    }
    .grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      grid-template-rows: minmax(0, 1fr);
    }
    .explain {
      font-size: 14px;
    }
  }
  /* Écran large : les quatre planches côte à côte, à la taille du scan. */
  @media (min-width: 900px) and (min-height: 521px) {
    .grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      grid-template-rows: minmax(0, 1fr);
      gap: 16px;
      flex: none;
      height: min(56vh, 440px);
    }
  }
</style>
