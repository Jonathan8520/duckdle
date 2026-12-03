<script lang="ts">
  // Haut de l'écran de jeu : quitter, la case en cours parmi les huit, le score.
  import X from "@lucide/svelte/icons/x";
  import Check from "@lucide/svelte/icons/check";
  import type { Result } from "../lib/engine.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    title: string;
    index: number;
    total: number;
    results: Result[];
    score: number;
    zen: boolean;
    onquit: () => void;
  }
  let { title, index, total, results, score, zen, onquit }: Props = $props();

  const round = $derived(Math.max(0, Math.min(index, total - 1)) + 1);
  function stateOf(i: number): string {
    const r = results[i];
    if (r) return r.skipped ? "skip" : r.correct ? "right" : r.timeout ? "late" : "wrong";
    return i === index ? "now" : "next";
  }
</script>

<header class="top">
  <button class="quit" type="button" onclick={onquit} aria-label={t("game.quit")} title={t("game.quit")}>
    <X size={20} strokeWidth={2.4} aria-hidden="true" />
    <span class="quit-label">{t("game.quit_confirm")}</span>
  </button>

  <div class="where">
    <p class="line">
      {#if title}<span class="title">{title}</span>{/if}
      <span class="round display">{t("game.round_short", { i: round, total })}</span>
    </p>
    <ol class="steps" aria-label={t("game.round", { i: round, total })}>
      {#each Array.from({ length: total }) as _, i (i)}
        {@const state = stateOf(i)}
        <li class="step {state}">
          {#if state === "right"}<Check size={11} strokeWidth={3.4} aria-hidden="true" />{:else if state === "wrong" || state === "late"}<X size={11} strokeWidth={3.4} aria-hidden="true" />{/if}
        </li>
      {/each}
    </ol>
  </div>

  <div class="score" class:hidden={zen}>
    <span class="value display num">{formatNumber(score)}</span>
    <span class="unit">{t("game.score")}</span>
  </div>
</header>

<style>
  .top {
    display: grid;
    grid-template-columns: minmax(44px, 1fr) auto minmax(44px, 1fr);
    align-items: center;
    gap: 8px;
  }
  .quit {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 44px;
    min-width: 44px;
    padding: 0 10px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
    font-weight: 800;
    font-size: 15px;
    transition: background-color var(--d-state);
  }
  .quit-label {
    display: none;
  }
  @media (hover: hover) {
    .quit:hover {
      background: var(--paper-2);
    }
  }
  .where {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    max-width: 100%;
    white-space: nowrap;
  }
  .title {
    display: none;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--ink-3);
    font-family: var(--f-display);
    font-size: 22px;
    font-weight: 700;
  }
  .round {
    font-size: 24px;
  }
  .steps {
    display: flex;
    gap: 4px;
  }
  .step {
    display: grid;
    place-items: center;
    width: 22px;
    height: 16px;
    border: 1.5px solid var(--ink-3);
    border-radius: 4px;
    background: transparent;
    transition:
      background-color 240ms var(--ease-out),
      border-color 240ms var(--ease-out),
      width 240ms var(--ease-out);
  }
  .step :global(svg) {
    animation: stamp 300ms var(--ease-pop) both;
  }
  .step.now {
    width: 30px;
    border-color: var(--ink);
    background: var(--yellow);
  }
  .step.right {
    border-color: var(--blue);
    background: var(--blue);
    color: var(--on-blue);
  }
  .step.wrong {
    border-color: var(--red);
    background: var(--red-wash);
    color: var(--red);
  }
  .step.late {
    border-color: var(--ink);
    color: var(--ink);
  }
  .step.skip {
    border-style: dashed;
    opacity: 0.5;
  }
  @keyframes stamp {
    from {
      transform: scale(0.2);
    }
  }
  .score {
    justify-self: end;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .score.hidden {
    visibility: hidden;
  }
  .value {
    font-size: 30px;
    line-height: 0.9;
  }
  .unit {
    color: var(--ink-3);
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  @media (min-width: 900px) {
    .quit {
      padding: 0 16px 0 12px;
    }
    .quit-label {
      display: inline;
    }
    .title {
      display: inline;
    }
    .step {
      width: 28px;
      height: 18px;
    }
    .step.now {
      width: 38px;
    }
  }
  @media (max-width: 359px) {
    .steps {
      gap: 3px;
    }
    .step {
      width: 18px;
      height: 15px;
    }
    .step.now {
      width: 24px;
    }
  }
</style>
