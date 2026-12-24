<script lang="ts">
  // Les planches de la partie, une fois finie : titre, dessinateur, année, juste ou faux, et la
  // réponse donnée. On les retrouve en grand d'un toucher.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import ComicImage from "../ui/ComicImage.svelte";
  import Rich from "../ui/Rich.svelte";
  import type { Row } from "../lib/minis";
  import type { Mark } from "../lib/store";
  import type { Round } from "../lib/rounds";
  import { pageSlide, slotText, titleText, type Caption, type Page } from "../lib/slides";
  import { openGallery } from "../lib/ui.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    rounds: Round[];
    marks: Mark[];
    picks: (number | null)[];
    // Avant, après : la planche posée d'avance.
    first?: Row;
    caption: Caption;
    nameOf: (code: string) => string;
  }
  let { rounds, marks, picks, first, caption, nameOf }: Props = $props();

  interface Entry {
    pages: Page[];
    mark: Mark | null;
    // Rang de la bonne planche parmi les quatre de L'intrus.
    odd: number | null;
    yours: string;
  }
  const entries = $derived.by((): Entry[] => {
    const list = marks.flatMap((mark, i): Entry[] => {
      const round = rounds[i];
      if (!round) return [];
      const pick = mark === "ko" ? picks[i] : null;
      if (round.kind === "odd") return [{ pages: round.data.items.map((row) => caption(row)), mark, odd: round.data.odd, yours: pick === null ? "" : t("mini.odd.pick", { n: pick + 1 }) }];
      if (round.kind === "line") {
        // La place choisie se dit avec les années des planches déjà rangées à ce moment-là.
        const years = [first, ...rounds.slice(0, i).flatMap((r, k) => (r.kind === "line" && marks[k] !== "skip" ? [r.card] : []))].flatMap((row) => (row ? [row[3]] : []));
        return [{ pages: [caption(round.card)], mark, odd: null, yours: pick === null ? "" : slotText(years.sort((a, b) => a - b), pick) }];
      }
      if (round.kind === "title") return [{ pages: [caption(round.data.item, round.data.options[round.data.answer][1])], mark, odd: null, yours: pick === null ? "" : round.data.options[pick][1] }];
      return [{ pages: [caption(round.data.item)], mark, odd: null, yours: pick === null ? "" : nameOf(round.data.options[pick]) }];
    });
    // La frise se relit dans l'ordre du temps.
    return first ? [{ pages: [caption(first)], mark: null, odd: null, yours: "" }, ...list].sort((a, b) => a.pages[0].year - b.pages[0].year) : list;
  });
  const slides = $derived(entries.flatMap((e) => e.pages.map((page) => pageSlide(page))));
  const open = (entry: number, k: number): void => openGallery(slides, entries.slice(0, entry).reduce((sum, e) => sum + e.pages.length, 0) + k);
</script>

{#snippet verdict(mark: Mark | null)}
  {#if mark === "ok"}<span class="badge good"><Check size={16} strokeWidth={3.2} aria-hidden="true" /><span class="visually-hidden">{t("game.right")}</span></span>
  {:else if mark === "ko"}<span class="badge bad"><X size={16} strokeWidth={3.2} aria-hidden="true" /><span class="visually-hidden">{t("game.wrong")}</span></span>{/if}
{/snippet}

<section class="recap" aria-labelledby="recap-title">
  <h2 id="recap-title" class="display">{t("end.pages")}</h2>
  <ol>
    {#each entries as entry, i (i)}
      {#if entry.odd !== null}
        {@const stranger = entry.pages[entry.odd].name}
        {@const regular = entry.pages[entry.odd === 0 ? 1 : 0].name}
        <li class="four">
          <p>{@render verdict(entry.mark)}<span><Rich key="mini.odd.explain">{#snippet odd()}<b>{stranger}</b>{/snippet}{#snippet main()}<b>{regular}</b>{/snippet}</Rich>{#if entry.yours}<span class="yours">{t("end.answered", { name: entry.yours })}</span>{/if}</span></p>
          <div class="row">
            {#each entry.pages as page, k (page.story)}
              <button type="button" class="thumb" class:odd={k === entry.odd} onclick={() => open(i, k)} aria-label="{titleText(page)}, {page.name}, {page.year}"><ComicImage image={page.image} position="50% 45%" /></button>
            {/each}
          </div>
        </li>
      {:else}
        {@const page = entry.pages[0]}
        <li>
          <button type="button" class="one" onclick={() => open(i, 0)}>
            <span class="thumb"><ComicImage image={page.image} position="50% 45%" /></span>
            <span class="text">
              <span class="title serif">{titleText(page)}</span>
              <span class="by">{page.name}, {page.year}</span>
              {#if entry.yours}<span class="yours">{t("end.answered", { name: entry.yours })}</span>{/if}
            </span>
            {@render verdict(entry.mark)}
          </button>
        </li>
      {/if}
    {/each}
  </ol>
</section>

<style>
  h2 {
    font-size: 30px;
  }
  ol {
    margin-top: 10px;
    border-top: var(--line) solid var(--ink);
  }
  li {
    border-bottom: var(--line) solid var(--rule);
  }
  .one {
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 10px 0;
    color: var(--ink);
    text-align: left;
    cursor: zoom-in;
  }
  .thumb {
    display: block;
    aspect-ratio: 0.72;
    border: var(--line) solid var(--ink);
    border-radius: 3px;
    background: var(--paper-2);
    overflow: hidden;
    cursor: zoom-in;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .title {
    font-size: 18px;
    line-height: 1.2;
  }
  .by,
  .yours {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
  }
  .yours {
    color: var(--red);
  }
  .badge {
    display: grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
  }
  .good {
    background: var(--blue);
    color: var(--on-blue);
  }
  .bad {
    background: var(--red);
    color: var(--on-red);
  }
  .four {
    padding: 12px 0;
  }
  .four p {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
    line-height: 1.3;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 88px));
    gap: 8px;
    margin-top: 10px;
  }
  .row .odd {
    border-color: var(--blue);
    box-shadow: 0 0 0 2px var(--blue);
  }
</style>
