<script lang="ts">
  // L'édition d'un jour : la planche à imprimer, et les quatre jeux qui l'impriment.
  import GamePanel from "./GamePanel.svelte";
  import Poster from "../ui/Poster.svelte";
  import Button from "../ui/Button.svelte";
  import Share2 from "@lucide/svelte/icons/share-2";
  import Newspaper from "@lucide/svelte/icons/newspaper";
  import { GAMES, gameDone, gameResult, inksOf, inkCount, loadEdition, tally } from "../lib/edition";
  import { ROUNDS, type Edition } from "../lib/minis";
  import { captions, pageSlide, titleText } from "../lib/slides";
  import { getState } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { href } from "../lib/router.svelte";
  import { shareEdition } from "../lib/share";
  import { openGallery } from "../lib/ui.svelte";
  import { ibbStory } from "../lib/links";
  import { t, lang } from "../lib/i18n.svelte";

  let { day, today }: { day: string; today: boolean } = $props();

  let edition = $state.raw<Edition | null>(null);
  $effect(() => {
    let alive = true;
    edition = null;
    loadEdition(day).then((e) => alive && (edition = e)).catch(() => {});
    return () => {
      alive = false;
    };
  });

  const inks = $derived.by(() => {
    progress.version;
    return inksOf(day);
  });
  const count = $derived(inkCount(inks));
  const page = $derived(edition && captions((story) => edition!.titles[lang()]?.[story] ?? "", (code) => edition!.names[code] ?? code)(edition.poster));

  // Tant qu'on n'a jamais joué, la légende dit ce qu'est Duckdle.
  const newcomer = $derived.by(() => {
    progress.version;
    const { minis, arcade } = getState();
    return today && !Object.keys(minis).length && !Object.keys(arcade).length;
  });

  const games = $derived.by(() => {
    progress.version;
    return GAMES.map(({ id, ink }) => {
      const marks = gameResult(day, id)?.marks ?? [];
      const done = gameDone(day, id);
      return { id, ink, href: href(id, today ? "" : day), marks, total: ROUNDS[id], done, result: t("mini.score", tally(marks)) };
    });
  });
</script>

<div class="board">
  <section class="sheet" aria-labelledby="poster-title">
    {#if page && count === 4}
      <button class="paper" type="button" onclick={() => page && openGallery([pageSlide(page)])} aria-label={titleText(page)}><Poster image={page.image} {inks} /></button>
    {:else}
      <div class="paper">{#if page}<Poster image={page.image} {inks} />{:else}<span class="ghost"></span>{/if}</div>
    {/if}
    <div class="legend">
      <h2 id="poster-title" class="display">{t("edition.poster")}</h2>
      {#if count === 4 && page}
        <p class="reveal"><span class="serif">{titleText(page)}</span><br />{page.name}, {page.year}</p>
        <div class="acts">
          <Button variant="primary" size="sm" icon={Share2} onclick={() => shareEdition(day)}>{t("edition.share")}</Button>
          <Button variant="outline" size="sm" icon={Newspaper} href={ibbStory(page.story)} target="_blank" rel="noopener">{t("ibb.story")}</Button>
        </div>
      {:else}
        <p>{newcomer ? t("home.lede") : count === 0 ? t("edition.pitch") : t("edition.left", { n: 4 - count })}</p>
      {/if}
    </div>
  </section>

  <div class="games">
    {#each games as game (game.id)}
      <GamePanel {...game} />
    {/each}
  </div>
</div>

<style>
  .board {
    display: grid;
    gap: 12px;
  }
  .sheet {
    display: grid;
    grid-template-columns: 104px minmax(0, 1fr);
    gap: 14px;
    align-items: center;
  }
  .paper {
    display: block;
    width: 100%;
    aspect-ratio: 0.72;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    container-type: inline-size;
  }
  button.paper {
    cursor: zoom-in;
  }
  .ghost {
    display: block;
    height: 100%;
    background: var(--paper-2);
  }
  .legend {
    min-width: 0;
  }
  .legend h2 {
    font-size: 26px;
  }
  .legend p {
    margin-top: 6px;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.35;
  }
  .reveal .serif {
    color: var(--ink);
    font-size: 18px;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .games {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  /* Téléphone très étroit, ou langue aux mots longs : une case par ligne plutôt que des mots coupés. */
  @media (max-width: 339px) {
    .games {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (min-width: 720px) {
    .sheet {
      grid-template-columns: 150px minmax(0, 1fr);
      gap: 24px;
    }
    .legend h2 {
      font-size: 34px;
    }
    .games {
      gap: 14px;
    }
  }
  /* Grand écran : la planche à gauche sur toute la hauteur, les quatre jeux en damier. */
  @media (min-width: 1000px) {
    .board {
      grid-template-columns: minmax(260px, 27%) minmax(0, 1fr);
      gap: 20px;
      align-items: stretch;
    }
    .sheet {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      gap: 14px;
      align-items: start;
    }
    .games {
      grid-auto-rows: 1fr;
      gap: 16px;
    }
  }
</style>
