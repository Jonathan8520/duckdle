<script lang="ts">
  // Le bon titre : la planche sans son bandeau de titre, et quatre titres. À la réponse, la
  // planche se montre en entier : le vrai titre est souvent écrit dessus.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import Frame from "../game/Frame.svelte";
  import { loadPage } from "../lib/engine.svelte";
  import type { TitleRound } from "../lib/minis";
  import { toItem, type People } from "../lib/data.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    round: TitleRound;
    people: People;
    chosen: number | null;
    onanswer: (choice: number, correct: boolean) => void;
    onfail: () => void;
    onzoom: () => void;
  }
  let { round, people, chosen, onanswer, onfail, onzoom }: Props = $props();
  const item = $derived(toItem(round.item));
  const answered = $derived(chosen !== null);

  let img = $state.raw<HTMLImageElement | null>(null);
  $effect(() => {
    let alive = true;
    img = null;
    loadPage(item.image)
      .then((loaded) => alive && (img = loaded))
      .catch(() => alive && onfail());
    return () => {
      alive = false;
    };
  });
</script>

<div class="title">
  <div class="frame"><Frame {img} running={false} still revealed={answered} loading={!img} slow={false} onexpand={onzoom} /></div>
  <div class="side">
    <div class="options" role="group" aria-label={t("mini.title.rule")}>
      {#each round.options as option, i (option[0])}
        {@const right = i === round.answer}
        <button
          type="button"
          class="option serif"
          class:right={answered && right}
          class:wrong={chosen === i && !right}
          class:dim={answered && !right && chosen !== i}
          disabled={answered}
          onclick={() => onanswer(i, right)}
        >
          <span>{option[1]}</span>
          {#if answered && right}<Check size={20} strokeWidth={3} aria-hidden="true" />{:else if chosen === i}<X size={20} strokeWidth={3} aria-hidden="true" />{/if}
        </button>
      {/each}
    </div>
    {#if answered}<p class="explain"><b>{people[item.artist]?.name ?? item.artist}</b>, {item.year}</p>{/if}
  </div>
</div>

<style>
  .title {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100%;
    min-height: 0;
  }
  .frame {
    flex: 1;
    min-height: 200px;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .options {
    display: grid;
    gap: 8px;
  }
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 50px;
    padding: 8px 14px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    font-size: 19px;
    line-height: 1.15;
    text-align: left;
    transition:
      background-color var(--d-state) var(--ease-out),
      opacity var(--d-state) var(--ease-out);
  }
  .option span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  @media (hover: hover) {
    .option:not(:disabled):hover {
      background: color-mix(in srgb, var(--print-m) 45%, var(--surface));
    }
  }
  .right {
    border-color: var(--blue);
    background: var(--blue);
    color: var(--on-blue);
  }
  .wrong {
    border-color: var(--red);
    background: var(--red-wash);
    color: var(--red);
  }
  .dim {
    opacity: 0.45;
  }
  .explain {
    font-size: 15px;
  }
  @media (min-width: 900px), (min-width: 640px) and (max-height: 520px) {
    .title {
      flex-direction: row;
      justify-content: center;
      gap: 32px;
      height: min(62vh, 520px);
    }
    .frame {
      flex: 0 1 460px;
    }
    .side {
      flex: 0 1 460px;
      justify-content: center;
    }
    .option {
      min-height: 60px;
      font-size: 22px;
    }
  }
</style>
