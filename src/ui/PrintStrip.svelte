<script lang="ts">
  // L'encre qu'un jeu vient de gagner, qui se dépose sur la planche du jour ; puis, les quatre
  // passées, l'histoire à découvrir.
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Poster from "./Poster.svelte";
  import { inkCount, inksOf, loadEdition, peopleOf, type Ink } from "../lib/edition";
  import type { Edition } from "../lib/minis";
  import { allPeople, loadTitles, storyTitle, storyUrl, toItem, type People } from "../lib/data.svelte";
  import { progress } from "../lib/progress.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    day: string;
    ink: Ink;
    // L'encre vient d'être gagnée : elle s'imprime sous les yeux du joueur.
    fresh: boolean;
  }
  let { day, ink, fresh }: Props = $props();

  let edition = $state.raw<Edition | null>(null);
  let people = $state.raw<People>({});
  $effect(() => {
    let alive = true;
    loadTitles();
    loadEdition(day).then((e) => alive && (edition = e)).catch(() => {});
    allPeople().then((p) => alive && (people = p)).catch(() => {});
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
</script>

{#if poster}
  <section class="print" aria-labelledby="print-title">
    <div class="paper"><Poster image={poster.image} {inks} fresh={fresh && inks[ink] ? ink : null} alt={count === 4 ? storyTitle(poster) : ""} /></div>
    <div class="what">
      <h2 id="print-title" class="display">{count === 4 ? t("edition.complete") : t(`ink.${ink}`)}</h2>
      {#if count === 4}
        <p><span class="serif">{storyTitle(poster)}</span><br />{peopleOf(people, edition)[poster.artist]?.name ?? poster.artist}, {poster.year}</p>
        <a class="more" href={storyUrl(poster.story)} target="_blank" rel="noopener"><BookOpen size={18} strokeWidth={2.4} aria-hidden="true" /> {t("ibb.story")}</a>
      {:else}
        <p>{t("edition.left", { n: 4 - count })}</p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .print {
    display: grid;
    grid-template-columns: minmax(120px, 38%) minmax(0, 1fr);
    align-items: center;
    gap: 18px;
  }
  .paper {
    aspect-ratio: 0.72;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
    container-type: inline-size;
  }
  h2 {
    font-size: 30px;
  }
  p {
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.35;
  }
  .serif {
    color: var(--ink);
    font-size: 19px;
  }
  .more {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    margin-top: 6px;
    font-weight: 800;
  }
</style>
