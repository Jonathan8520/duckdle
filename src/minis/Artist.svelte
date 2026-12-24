<script lang="ts">
  // Qui a dessiné ? : une planche, quatre grands noms. Après une erreur, une autre planche de
  // chacun des deux, côte à côte : c'est là qu'on apprend à les distinguer.
  import Choices from "./Choices.svelte";
  import Plate from "../ui/Plate.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import type { ArtistRound } from "../lib/minis";
  import { titleText, type Caption } from "../lib/slides";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    round: ArtistRound;
    caption: Caption;
    nameOf: (code: string) => string;
    chosen: number | null;
    ready: boolean;
    onready: () => void;
    onanswer: (choice: number, correct: boolean) => void;
    onfail: () => void;
    onzoom: () => void;
    // Les deux planches à comparer, celle du bon dessinateur d'abord.
    oncompare: (index: number) => void;
  }
  let { round, caption, nameOf, chosen, ready, onready, onanswer, onfail, onzoom, oncompare }: Props = $props();
  const page = $derived(caption(round.item));
  const answered = $derived(chosen !== null);
  const pair = $derived(chosen !== null && chosen !== round.answer ? [round.answer, chosen].map((i) => ({ code: round.options[i], image: round.faces[i][2] })) : []);
</script>

<Choices names label={t("mini.artist.rule")} options={round.options.map(nameOf)} answer={round.answer} {chosen} {ready} {onanswer} {onzoom}>
  {#snippet plate()}
    <Plate image={page.image} revealed={answered} {onready} onfail={() => {
      onready();
      onfail();
    }} />
  {/snippet}
  {#snippet after()}
    <p class="explain"><span class="serif">{titleText(page)}</span>, {page.year}</p>
    {#if pair.length}
      <div class="compare">
        <p>{t("compare.title")}</p>
        <div class="pair">
          {#each pair as face, i (face.code)}
            <button type="button" class:right={i === 0} onclick={() => oncompare(i)}>
              <ComicImage image={face.image} position="50% 45%" zoom={1.2} eager />
              <span class="by">{nameOf(face.code)}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {/snippet}
</Choices>

<style>
  .explain {
    font-size: 15px;
  }
  .explain .serif {
    font-size: 17px;
  }
  .compare p {
    margin-bottom: 6px;
    font-size: 14px;
    font-weight: 800;
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .pair button {
    position: relative;
    height: clamp(112px, 21vh, 260px);
    border: var(--frame) solid var(--red);
    border-radius: var(--r-frame);
    overflow: hidden;
    text-align: left;
    cursor: zoom-in;
  }
  .pair .right {
    border-color: var(--blue);
  }
  .by {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 3px 8px 4px;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
    font-weight: 800;
    line-height: 1.2;
  }
</style>
