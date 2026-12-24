<script lang="ts">
  // Une planche et quatre réponses au choix : Le bon titre, et Qui a dessiné ?.
  import type { Snippet } from "svelte";
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import { showKeys } from "../lib/ui.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    label: string;
    options: string[];
    answer: number;
    chosen: number | null;
    ready: boolean;
    // Des noms : en caractères droits, et les deux autres choix s'effacent après une erreur.
    names?: boolean;
    onanswer: (choice: number, correct: boolean) => void;
    onzoom: () => void;
    plate: Snippet;
    // Sous les réponses, une fois la bonne connue.
    after: Snippet;
  }
  let { label, options, answer, chosen, ready, names = false, onanswer, onzoom, plate, after }: Props = $props();
  const answered = $derived(chosen !== null);
  const wrong = $derived(answered && chosen !== answer);
</script>

<div class="choices" class:names class:wrong-one={names && wrong}>
  <button class="frame" type="button" disabled={!answered} onclick={onzoom} aria-label={t("mini.see_page")}>{@render plate()}</button>
  <div class="side">
    <div class="options" role="group" aria-label={label}>
      {#each options as option, i (i)}
        {@const right = i === answer}
        <button
          type="button"
          class="option"
          class:serif={!names}
          class:right={answered && right}
          class:wrong={chosen === i && !right}
          class:dim={answered && !right && chosen !== i}
          disabled={answered || !ready}
          aria-keyshortcuts={showKeys && !answered ? String(i + 1) : undefined}
          onclick={() => onanswer(i, right)}
        >
          {#if showKeys}<span class="key" aria-hidden="true">{i + 1}</span>{/if}
          <span class="words">{option}</span>
          {#if answered && right}<Check size={20} strokeWidth={3} aria-hidden="true" />{:else if chosen === i}<X size={20} strokeWidth={3} aria-hidden="true" />{/if}
        </button>
      {/each}
    </div>
    {#if answered}{@render after()}{/if}
  </div>
</div>

<style>
  .choices {
    display: flex;
    flex-direction: column;
    gap: 12px;
    height: 100%;
    min-height: 0;
  }
  .frame {
    position: relative;
    flex: 1;
    min-height: 200px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
  }
  .frame:not(:disabled) {
    cursor: zoom-in;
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
    color: var(--ink);
    font-size: 19px;
    line-height: 1.15;
    text-align: left;
    transition:
      background-color var(--d-state) var(--ease-out),
      opacity var(--d-state) var(--ease-out);
  }
  .names .option {
    font-size: 18px;
    font-weight: 800;
  }
  .words {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  @media (hover: hover) {
    .option:not(:disabled):hover {
      background: color-mix(in srgb, var(--print-m) 45%, var(--surface));
    }
    .names .option:not(:disabled):hover {
      background: var(--yellow-wash);
      color: var(--on-yellow);
    }
  }
  .option.right {
    border-color: var(--blue);
    background: var(--blue);
    color: var(--on-blue);
  }
  .option.wrong {
    border-color: var(--red);
    background: var(--red-wash);
    color: var(--red);
  }
  .dim {
    opacity: 0.45;
  }
  /* Une erreur de nom : la place des deux autres choix va aux planches à comparer. */
  .wrong-one .dim {
    display: none;
  }
  /* Sur téléphone, elles passent avant la première, qu'on vient d'étudier. */
  @media (max-width: 639px) {
    .wrong-one .frame {
      min-height: 110px;
    }
  }
  /* Petit téléphone : le cadre cède la place, les quatre réponses restent entières et touchables. */
  @media (max-height: 640px) and (max-width: 639px) {
    .choices,
    .side,
    .options {
      gap: 6px;
    }
    .choices {
      overflow-y: auto;
    }
    .frame {
      min-height: 90px;
    }
    .side {
      flex: none;
    }
    .option {
      min-height: 44px;
      padding-block: 5px;
      font-size: 17px;
    }
  }
  @media (min-width: 900px), (min-width: 640px) and (max-height: 520px) {
    .choices {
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
    .names .option {
      font-size: 20px;
    }
  }
  @media (min-width: 640px) and (max-height: 520px) {
    .choices {
      gap: 20px;
      height: 100%;
    }
    .side,
    .options {
      gap: 6px;
    }
    .option,
    .names .option {
      min-height: 44px;
      padding-block: 5px;
      font-size: 18px;
    }
  }
</style>
