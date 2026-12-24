<script lang="ts">
  // Une planche à étudier : tant qu'on n'a pas répondu, ni son bandeau de titre ni ses crédits ne
  // se voient (lib/view.ts) ; à la réponse, elle se montre en entier.
  import ImageOff from "@lucide/svelte/icons/image-off";
  import { PageSource } from "../lib/pageSource.svelte";
  import { FULL, SAFE, viewTransform, type Rect } from "../lib/view";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    image: string;
    revealed: boolean;
    // cover : la zone montrée remplit le cadre ; contain : elle y tient en entier.
    fit?: "cover" | "contain";
    // Ce qui se voit avant la réponse.
    zone?: Rect;
    // L'image est là, ou aucune source ne l'a donnée.
    onready: () => void;
    onfail: () => void;
  }
  let { image, revealed, fit = "cover", zone = SAFE, onready, onfail }: Props = $props();

  const source = new PageSource(() => image, { onready: () => onready(), onfail: () => onfail() });
  let w = $state(0);
  let h = $state(0);
  let natural = $state.raw({ w: 0, h: 0 });
  const placed = $derived(natural.w && w && h ? viewTransform(w, h, natural.w, natural.h, revealed ? FULL : zone, revealed ? "contain" : fit) : "");
  // En entier dans son cadre, la zone montrée laisserait voir ce qui dépasse autour : on le masque.
  const mask = $derived(revealed ? "inset(0)" : `inset(${100 * zone.y}% ${100 * (1 - zone.x - zone.w)}% ${100 * (1 - zone.y - zone.h)}% ${100 * zone.x}%)`);

  function loaded(event: Event): void {
    const img = event.currentTarget as HTMLImageElement;
    natural = { w: img.naturalWidth, h: img.naturalHeight };
    source.loaded(event);
  }
</script>

<span class="plate" class:ready={source.phase === "ready"} bind:clientWidth={w} bind:clientHeight={h}>
  {#if source.phase !== "failed"}
    <img
      src={source.src}
      alt=""
      class:revealed
      referrerpolicy="no-referrer"
      draggable="false"
      style:width={natural.w ? `${natural.w}px` : undefined}
      style:height={natural.h ? `${natural.h}px` : undefined}
      style:transform={placed}
      style:clip-path={mask}
      onload={loaded}
      onerror={source.failed}
    />
    {#if source.phase === "loading"}<span class="wait" aria-hidden="true"></span>{/if}
  {:else}
    <span class="missing" role="img" aria-label={t("common.image_missing")}><ImageOff size={24} strokeWidth={2} aria-hidden="true" /></span>
  {/if}
</span>

<style>
  .plate {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  img {
    position: absolute;
    top: 0;
    left: 0;
    max-width: none;
    transform-origin: 0 0;
    opacity: 0;
    transition: opacity 240ms var(--ease-out);
    user-select: none;
  }
  .ready img {
    opacity: 1;
  }
  .ready .revealed {
    transition:
      transform 520ms var(--ease-io),
      clip-path 520ms var(--ease-io);
  }
  /* L'attente ne se montre que si elle dure. */
  .wait {
    position: absolute;
    top: calc(50% - 13px);
    left: calc(50% - 13px);
    width: 26px;
    height: 26px;
    border: 3px solid var(--rule);
    border-top-color: var(--ink);
    border-radius: 50%;
    animation:
      spin 800ms linear infinite,
      appear 200ms 600ms both;
  }
  .missing {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--ink-3);
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ready .revealed {
      transition: none;
    }
  }
</style>
