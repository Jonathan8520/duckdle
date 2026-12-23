<script lang="ts">
  // Après la réponse : le verdict, les points, l'histoire, et la case suivante.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import Clock from "@lucide/svelte/icons/clock";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import Maximize from "@lucide/svelte/icons/maximize-2";
  import Button from "../ui/Button.svelte";
  import Rich from "../ui/Rich.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import type { Result } from "../lib/engine.svelte";
  import { storyTitle, storyUrl, lifeSpan, type Item, type People } from "../lib/data.svelte";
  import { t, formatNumber, countryName } from "../lib/i18n.svelte";

  interface Props {
    result: Result;
    people: People;
    last: boolean;
    zen: boolean;
    share: number | null;
    // Après une erreur : une autre planche de la bonne réponse, et une du nom choisi.
    compare?: Item[];
    onnext: () => void;
    onexpand: () => void;
    oncompare?: (index: number) => void;
  }
  let { result, people, last, zen, share, compare = [], onnext, onexpand, oncompare }: Props = $props();

  const tone = $derived(result.correct ? "good" : result.timeout ? "late" : "bad");
  const title = $derived(storyTitle(result.item) || t("common.untitled"));
  // L'année seulement : le numéro de la publication (code Inducks) est derrière le lien.
  const meta = $derived(result.item.year ? String(result.item.year) : "");
  const artist = $derived(people[result.answer]);
  // Pays, et années de vie pour les dessinateurs disparus (« né en » se dirait mal dans toutes les langues).
  const about = $derived([countryName(artist?.country), artist?.died ? lifeSpan(artist) : ""].filter(Boolean).join(" · "));
  let next: HTMLElement | undefined = $state();

  // Le bouton suivant prend le focus : Entrée ou Espace enchaînent.
  $effect(() => {
    next?.querySelector("button")?.focus({ preventScroll: true });
  });
</script>

<section class="answer {tone}">
  <div class="verdict">
    <span class="badge" aria-hidden="true">
      {#if result.correct}<Check size={24} strokeWidth={3} />{:else if result.timeout}<Clock size={22} strokeWidth={2.6} />{:else}<X size={24} strokeWidth={3} />{/if}
    </span>
    <div class="what">
      <h2 class="display">{result.correct ? t("game.right") : result.timeout ? t("game.timeout") : t("game.wrong")}</h2>
      <p>
        {#if result.correct}
          <Rich key="game.it_is">{#snippet name()}<strong>{people[result.answer]?.name || result.answer}</strong>{/snippet}</Rich>
        {:else}
          <Rich key="game.it_was">{#snippet name()}<strong>{people[result.answer]?.name || result.answer}</strong>{/snippet}</Rich>
        {/if}
      </p>
      {#if about}<p class="about-artist">{about}</p>{/if}
    </div>
    {#if !zen}
      <div class="points num">
        <span class="total display">{result.correct ? `+${formatNumber(result.base + result.bonus)}` : "0"}</span>
        {#if result.correct && result.bonus > 0}
          <span class="speed">{t("game.speed_part", { n: result.bonus })}</span>
        {/if}
      </div>
    {/if}
  </div>

  <div class="story">
    <div class="about">
      <p class="title serif">{title}</p>
      {#if meta}<p class="meta">{meta}</p>{/if}
    </div>
    <button class="link" type="button" onclick={onexpand} aria-label={t("game.frame_full")} title={t("game.frame_full")}>
      <Maximize size={18} strokeWidth={2.4} aria-hidden="true" />
    </button>
    <a class="link" href={storyUrl(result.item.story)} target="_blank" rel="noopener" aria-label={t("common.see_story")} title={t("common.see_story")}>
      <ExternalLink size={18} strokeWidth={2.4} aria-hidden="true" />
    </a>
  </div>
  {#if compare.length === 2}
    <div class="compare">
      <p class="compare-title">{t("compare.title")}</p>
      <div class="pair">
        {#each compare as item, i (item.id)}
          <button type="button" class:right={i === 0} onclick={() => oncompare?.(i)}>
            <span class="thumb"><ComicImage image={item.image} position="50% 62%" zoom={1.5} eager /></span>
            <span class="by">{people[item.artist]?.name || item.artist}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
  {#if share !== null}
    <p class="crowd">{t("game.crowd", { percent: t("stats.percent", { n: share }) })}</p>
  {/if}

  <div class="next" bind:this={next}>
    <Button variant="primary" size="lg" block iconAfter={ArrowRight} onclick={onnext}>
      {last ? t("game.see_score") : t("game.next")}
    </Button>
  </div>
</section>

<style>
  .answer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    flex: 1 1 auto;
    padding: 14px 14px 12px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
    animation: rise var(--d-sheet) var(--ease-sheet) both;
    container-type: inline-size;
  }
  .verdict {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .badge {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    animation: pop 380ms 80ms var(--ease-pop) both;
  }
  .good .badge {
    background: var(--blue);
    color: var(--on-blue);
  }
  .bad .badge {
    background: var(--red);
    color: var(--on-red);
  }
  .late .badge {
    background: var(--ink);
    color: var(--paper);
  }
  .what {
    flex: 1;
    min-width: 0;
  }
  h2 {
    font-size: 34px;
    line-height: 0.95;
  }
  .what p {
    margin-top: 3px;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.25;
  }
  .what strong {
    color: var(--ink);
    font-weight: 800;
  }
  .what .about-artist {
    margin-top: 1px;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
  }
  .points {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex: none;
  }
  .total {
    font-size: 36px;
    line-height: 0.95;
  }
  .good .total {
    color: var(--blue);
  }
  .speed {
    margin-top: 3px;
    max-width: 11ch;
    color: var(--ink-2);
    font-size: 13px;
    font-weight: 700;
    line-height: 1.2;
    text-align: right;
  }
  /* Carte très étroite (petits téléphones) : les points d'une bonne réponse passent sous le
     verdict, pour que « Bien vu » et le nom du dessinateur gardent leur ligne. */
  @container (max-width: 300px) {
    .good .verdict {
      flex-wrap: wrap;
      row-gap: 8px;
    }
    .good .points {
      flex-direction: row;
      align-items: baseline;
      gap: 8px;
      flex-basis: 100%;
      padding-left: 56px;
    }
    .good .total {
      font-size: 30px;
    }
  }
  .story {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-top: 12px;
    border-top: var(--line) solid var(--rule);
  }
  .about {
    flex: 1;
    min-width: 0;
  }
  .title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: 19px;
    line-height: 1.15;
  }
  .meta {
    margin-top: 2px;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
  }
  .link {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: var(--line) solid var(--ink);
    border-radius: 50%;
    color: var(--ink);
    transition: background-color var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .link:hover {
      background: var(--paper-2);
    }
  }
  /* Les deux mains côte à côte : c'est là qu'on apprend à les distinguer. */
  .compare {
    padding-top: 12px;
    border-top: var(--line) solid var(--rule);
  }
  .compare-title {
    margin-bottom: 8px;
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
    border: var(--frame) solid var(--red);
    border-radius: var(--r-frame);
    overflow: hidden;
    text-align: left;
    cursor: zoom-in;
  }
  .pair .right {
    border-color: var(--blue);
  }
  .thumb {
    display: block;
    height: clamp(84px, 11vh, 150px);
  }
  .by {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 3px 8px 4px;
    background: var(--surface);
    font-size: 13px;
    font-weight: 800;
    line-height: 1.2;
  }
  /* Écran bas : la place va au verdict et au bouton. */
  @media (max-height: 800px) and (max-width: 899px), (max-height: 640px) {
    .compare {
      display: none;
    }
  }
  .crowd {
    color: var(--ink-2);
    font-size: 14px;
  }
  .next {
    margin-top: auto;
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(16px);
    }
  }
  @keyframes pop {
    from {
      transform: scale(0.4);
      opacity: 0;
    }
  }
</style>
