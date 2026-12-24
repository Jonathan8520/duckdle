<script lang="ts">
  // L'encre qu'un jeu vient de gagner se dépose sur la planche du jour ; à la quatrième, la planche
  // se montre en grand, avec son titre et son dessinateur.
  import Newspaper from "@lucide/svelte/icons/newspaper";
  import Button from "./Button.svelte";
  import Poster from "./Poster.svelte";
  import { inkCount, inksOf, loadEdition, type Ink } from "../lib/edition";
  import type { Edition } from "../lib/minis";
  import { captions, pageSlide, titleText } from "../lib/slides";
  import { progress } from "../lib/progress.svelte";
  import { openGallery } from "../lib/ui.svelte";
  import { ibbStory } from "../lib/links";
  import { t, lang } from "../lib/i18n.svelte";

  interface Props {
    day: string;
    ink: Ink;
    // L'encre vient d'être gagnée : elle s'imprime sous les yeux du joueur.
    fresh: boolean;
  }
  let { day, ink, fresh }: Props = $props();

  let edition = $state.raw<Edition | null>(null);
  $effect(() => {
    let alive = true;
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
  const complete = $derived(count === 4);
  const page = $derived(edition && captions((story) => edition!.titles[lang()]?.[story] ?? "", (code) => edition!.names[code] ?? code)(edition.poster));
</script>

{#if page}
  <section class="print" class:complete aria-labelledby="print-title">
    <button class="paper" type="button" disabled={!complete} onclick={() => page && openGallery([pageSlide(page)])} aria-label={complete ? titleText(page) : t("edition.poster")}>
      <Poster image={page.image} {inks} fresh={fresh && inks[ink] ? ink : null} />
    </button>
    <div class="what">
      <h2 id="print-title" class="display">{complete ? t("edition.complete") : t(`ink.${ink}`)}</h2>
      {#if complete}
        <p><span class="serif">{titleText(page)}</span><br />{page.name}, {page.year}</p>
        <Button variant="outline" size="sm" icon={Newspaper} href={ibbStory(page.story)} target="_blank" rel="noopener">{t("ibb.story")}</Button>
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
  .complete {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .paper {
    display: block;
    width: 100%;
    aspect-ratio: 0.72;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
    container-type: inline-size;
  }
  .complete .paper {
    max-width: 440px;
    margin: 0 auto;
    cursor: zoom-in;
  }
  .complete .what {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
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
  .complete p {
    margin-top: 0;
  }
  .serif {
    color: var(--ink);
    font-size: 21px;
  }
</style>
