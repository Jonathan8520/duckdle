<script lang="ts">
  // Éditions précédentes : une planche par jour, avec les encres déjà passées, de la plus récente à
  // la première.
  import Poster from "../ui/Poster.svelte";
  import { editionNumber, inkCount, inksOf, loadEdition } from "../lib/edition";
  import { FIRST_EDITION } from "../lib/first";
  import { progress } from "../lib/progress.svelte";
  import { previousDay } from "../lib/dates";
  import { href } from "../lib/router.svelte";
  import { t, formatDate } from "../lib/i18n.svelte";

  const editions = $derived.by(() => {
    progress.version;
    const list: { day: string; inks: ReturnType<typeof inksOf>; count: number }[] = [];
    for (let day = previousDay(progress.today); day >= FIRST_EDITION; day = previousDay(day)) {
      const inks = inksOf(day);
      list.push({ day, inks, count: inkCount(inks) });
    }
    return list;
  });
</script>

<div class="page">
  <header class="head">
    <h1 class="title">{t("past.title")}</h1>
    <p class="lede">{editions.length ? t("past.lede") : t("past.empty")}</p>
  </header>

  <ol class="list">
    {#each editions as { day, inks, count } (day)}
      <li>
        <a href={href("edition", day)}>
          <span class="paper">
            {#if count}
              {#await loadEdition(day) then edition}
                {#if edition}<Poster image={edition.poster[2]} {inks} />{/if}
              {:catch}<!-- l'édition se lit sans sa planche -->{/await}
            {:else}
              <Poster image="" {inks} />
            {/if}
          </span>
          <span class="n display">{t("edition.title", { n: editionNumber(day) })}</span>
          <span class="date">{formatDate(day, { day: "numeric", month: "long" })}</span>
          <span class="visually-hidden">{t("past.inks", { n: count })}</span>
        </a>
      </li>
    {/each}
  </ol>
</div>

<style>
  .page {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    padding-bottom: 14px;
    border-bottom: 3px solid var(--ink);
  }
  .title {
    font-family: var(--f-display);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: 800;
    line-height: 0.95;
  }
  .lede {
    max-width: 52ch;
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(140px, 45%), 1fr));
    gap: 24px 16px;
    margin-top: 22px;
  }
  a {
    display: block;
    color: var(--ink);
    text-decoration: none;
  }
  .paper {
    display: block;
    aspect-ratio: 0.72;
    margin-bottom: 8px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
    container-type: inline-size;
    transition: transform var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    a:hover .paper {
      transform: translateY(-3px);
    }
  }
  .n {
    display: block;
    font-size: 24px;
    line-height: 1;
  }
  .date {
    display: block;
    margin-top: 3px;
    color: var(--ink-2);
    font-size: 14px;
  }
  @media (min-width: 720px) {
    .list {
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 32px 24px;
    }
  }
</style>
