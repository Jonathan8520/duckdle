<script lang="ts">
  // Une case de l'édition du jour : un jeu, son encre, et ce qu'on y a fait.
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import GameArt from "./GameArt.svelte";
  import Marks from "../ui/Marks.svelte";
  import type { GameId, Ink } from "../lib/edition";
  import type { Mark } from "../lib/store";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    id: GameId;
    ink: Ink;
    href: string;
    // Manches déjà jouées.
    marks: Mark[];
    total: number;
    done: boolean;
    // Ce que le résultat dit en chiffres (« 4 sur 5 », « 1 240 pts »).
    result?: string;
    // Précision sous la règle (thème du grand défi).
    note?: string;
    // Le bouton relance une partie entière (grand défi d'une édition passée) au lieu de montrer
    // ou de reprendre celle qu'on a jouée.
    again?: boolean;
  }
  let { id, ink, href, marks, total, done, result = "", note = "", again = false }: Props = $props();
  const action = $derived(again && done ? t("end.replay") : done ? t("mini.review") : marks.length && !again ? t("game.resume") : t("common.play"));
</script>

<a class="panel {ink}" class:done {href} data-game={id}>
  <span class="art"><GameArt {id} /></span>
  <span class="text">
    <span class="name display">{t(`mini.${id}.name`)}</span>
    {#if done}
      <span class="result num">{result}</span>
    {:else}
      <span class="rule">{t(`mini.${id}.rule`)}{#if note}<span class="note">{" "}{note}</span>{/if}</span>
    {/if}
  </span>
  <span class="foot">
    {#if marks.length}
      <Marks {marks} {total} size="sm" label={result} />
    {/if}
    <span class="go">{action} <ArrowRight size={16} strokeWidth={2.8} aria-hidden="true" /></span>
  </span>
</a>

<style>
  .panel {
    position: relative;
    display: grid;
    grid-template-rows: auto 1fr auto;
    gap: 8px;
    min-width: 0;
    padding: 12px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    color: var(--on-print);
    text-decoration: none;
    overflow: hidden;
    transition:
      transform var(--d-state) var(--ease-out),
      box-shadow var(--d-state) var(--ease-out);
  }
  /* La trame d'imprimerie, dans un coin seulement. */
  .panel::before {
    content: "";
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgb(22 19 14 / 0.2) 1.3px, transparent 1.7px);
    background-size: 8px 8px;
    -webkit-mask-image: linear-gradient(215deg, #000 0 18%, transparent 52%);
    mask-image: linear-gradient(215deg, #000 0 18%, transparent 52%);
    pointer-events: none;
  }
  .panel > * {
    position: relative;
  }
  .y {
    background: var(--print-y);
  }
  .c {
    background: var(--print-c);
  }
  .m {
    background: var(--print-m);
  }
  .k {
    background: var(--print-k);
    color: var(--on-print-k);
  }
  .k::before {
    background-image: radial-gradient(rgb(251 248 241 / 0.2) 1.3px, transparent 1.7px);
  }
  .art {
    display: block;
    width: min(100%, 124px);
    aspect-ratio: 160 / 96;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .name {
    font-size: clamp(25px, 7.4vw, 30px);
    line-height: 0.95;
    text-wrap: balance;
  }
  .rule {
    font-size: 13.5px;
    line-height: 1.28;
  }
  .note {
    font-weight: 800;
  }
  .result {
    font-size: 17px;
    font-weight: 800;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .go {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 12px;
    border-radius: var(--r-pill);
    background: #16130e;
    color: #fbf8f1;
    font-size: 14px;
    font-weight: 800;
  }
  .k .go {
    background: var(--print-y);
    color: #16130e;
  }
  .done .go {
    background: transparent;
    color: inherit;
    box-shadow: inset 0 0 0 1.5px currentColor;
  }
  /* Les marques reposent sur l'encre du jeu : un fond de papier les garde lisibles. */
  .foot :global(.marks) {
    padding: 4px 5px;
    border-radius: 6px;
    background: #fbf8f1;
    --ink: #16130e;
    --ink-3: #6b6457;
    --blue: #1f4e8c;
    --on-blue: #fff;
    --red: #b3372b;
    --red-wash: #f4dcd6;
    --yellow: #ffc414;
  }
  @media (hover: hover) {
    .panel:hover {
      transform: translateY(-3px);
      box-shadow: 0 4px 0 var(--ink);
    }
  }
  .panel:active {
    transform: translateY(1px);
    box-shadow: none;
  }
  @media (min-width: 720px) {
    .panel {
      grid-template-columns: minmax(0, 1fr) minmax(96px, 46%);
      grid-template-rows: 1fr auto;
      gap: 12px 16px;
      min-height: 230px;
      padding: 18px;
    }
    .art {
      grid-area: 1 / 2 / 3 / 3;
      align-self: end;
      width: 100%;
    }
    .text {
      grid-area: 1 / 1;
      gap: 8px;
    }
    .foot {
      grid-area: 2 / 1;
      flex-direction: column;
      align-items: flex-start;
    }
    .name {
      font-size: clamp(30px, 3.2vw, 44px);
    }
    .rule {
      font-size: 15.5px;
    }
    .go {
      min-height: 40px;
      padding: 0 16px;
      font-size: 15px;
    }
  }
</style>
