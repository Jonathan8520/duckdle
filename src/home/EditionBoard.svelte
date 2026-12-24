<script lang="ts">
  // L'édition d'un jour : la planche à imprimer, et les quatre jeux qui l'impriment.
  import GamePanel from "./GamePanel.svelte";
  import Poster from "../ui/Poster.svelte";
  import Button from "../ui/Button.svelte";
  import Share2 from "@lucide/svelte/icons/share-2";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import { GAMES, MINI_TOTAL, challengeResult, countOk, inksOf, inkCount, loadEdition, miniResult, peopleOf, shareText, type GameId } from "../lib/edition";
  import type { Edition } from "../lib/minis";
  import { loadTitles, storyTitle, storyUrl, toItem, type People } from "../lib/data.svelte";
  import { shownMarks } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { href } from "../lib/router.svelte";
  import { siteBase } from "../lib/challenge";
  import { shareOrCopy, toast } from "../lib/ui.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    day: string;
    today: boolean;
    number: number | null;
    // Thème du grand défi.
    theme: string;
    people: People;
  }
  let { day, today, number, theme, people }: Props = $props();

  let edition = $state.raw<Edition | null>(null);
  // Pas d'édition ce jour-là : il reste le grand défi, seul.
  let missing = $state(false);
  $effect(() => {
    let alive = true;
    edition = null;
    missing = false;
    loadTitles();
    loadEdition(day)
      .then((e) => {
        if (!alive) return;
        edition = e;
        missing = !e;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  });

  const inks = $derived.by(() => {
    progress.version;
    return inksOf(day);
  });
  const count = $derived(inkCount(inks));
  const poster = $derived(edition ? toItem(edition.poster) : null);

  const games = $derived.by(() => {
    progress.version;
    return GAMES.filter((g) => !missing || g.id === "daily").map(({ id, ink }) => {
      const arg = today ? "" : day;
      if (id === "daily") {
        const own = challengeResult(day);
        const marks = own ? shownMarks(own) : [];
        return { id, ink, href: href("daily", arg), marks, total: 8, done: inks.k, again: !today, result: own ? t("common.points", { n: own.score }) : "", note: theme ? (theme.includes(":") ? theme : t("daily.theme", { mode: theme })) : "" };
      }
      const marks = miniResult(day, id)?.marks ?? [];
      return { id, ink, href: href(id, arg), marks, total: MINI_TOTAL[id], done: inks[ink], result: t("mini.score", { n: countOk(marks), total: MINI_TOTAL[id] }), note: "" };
    }) satisfies { id: GameId }[];
  });

  async function share(): Promise<void> {
    const outcome = await shareOrCopy(shareText(day, number ?? 0), siteBase());
    if (outcome === "copied") toast(t("common.copied"), { tone: "good" });
    else if (outcome === "failed") toast(t("common.share_failed"), { tone: "bad" });
  }
</script>

<div class="board" class:alone={missing}>
  {#if !missing}
  <section class="sheet" aria-labelledby="poster-title">
    <div class="paper">
      {#if poster}
        <Poster image={poster.image} {inks} alt={count === 4 ? storyTitle(poster) : ""} />
      {:else}
        <span class="ghost"></span>
      {/if}
    </div>
    <div class="legend">
      <h2 id="poster-title" class="display">{t("edition.poster")}</h2>
      {#if count === 4 && poster}
        <p class="reveal"><span class="serif">{storyTitle(poster)}</span><br />{peopleOf(people, edition)[poster.artist]?.name ?? poster.artist}, {poster.year}</p>
        <div class="acts">
          <Button variant="primary" size="sm" icon={Share2} onclick={share}>{t("edition.share")}</Button>
          <Button variant="outline" size="sm" icon={BookOpen} href={storyUrl(poster.story)} target="_blank" rel="noopener">{t("ibb.story")}</Button>
        </div>
      {:else}
        <p>{count === 0 ? t("edition.pitch") : t("edition.left", { n: 4 - count })}</p>
        {#if count > 0}
          <div class="acts"><Button variant="outline" size="sm" icon={Share2} onclick={share}>{t("edition.share")}</Button></div>
        {/if}
      {/if}
    </div>
  </section>
  {/if}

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
    aspect-ratio: 0.72;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    container-type: inline-size;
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
  .alone .games {
    grid-template-columns: minmax(0, 1fr);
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
    .alone {
      grid-template-columns: minmax(0, 1fr);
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
