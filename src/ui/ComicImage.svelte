<script lang="ts">
  // Une planche : chargement différé, fondu à l'arrivée, autres sources si la première ne répond
  // pas (images.ts), et un repli quand aucune ne la donne.
  import ImageOff from "@lucide/svelte/icons/image-off";
  import { PageSource } from "../lib/pageSource.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    image: string;
    alt?: string;
    // Cadrage dans la vignette (object-position).
    position?: string;
    // Bichromie jaune et noir avec trame, façon affiche.
    duotone?: boolean;
    eager?: boolean;
    fit?: "cover" | "contain";
    // Agrandissement autour de `position` (vignette cadrée sur une case).
    zoom?: number;
    // Aucune source n'a donné la planche.
    onfail?: () => void;
    onready?: () => void;
  }
  let { image, alt = "", position = "50% 55%", duotone = false, eager = false, fit = "cover", zoom = 1, onfail, onready }: Props = $props();

  // Une source muette ne bloque pas la planche. Le compte ne part qu'une fois l'image demandée :
  // une vignette loin de l'écran attend son tour sans que rien ne soit en panne.
  let img = $state<HTMLImageElement>();
  let near = $state(false);
  $effect(() => {
    if (eager || !img || typeof IntersectionObserver === "undefined") {
      near = true;
      return;
    }
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && (near = true), { rootMargin: "300px" });
    observer.observe(img);
    return () => observer.disconnect();
  });
  const source = new PageSource(() => image, { armed: () => near, onready: () => onready?.(), onfail: () => onfail?.() });
  const src = $derived(source.src);
</script>

<span class="comic" class:duotone class:ready={source.phase === "ready"} class:contain={fit === "contain"}>
  {#if source.phase !== "failed"}
    <img
      bind:this={img}
      {src}
      {alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerpolicy="no-referrer"
      draggable="false"
      style:object-position={position}
      style:transform={zoom !== 1 ? `scale(${zoom})` : undefined}
      style:transform-origin={zoom !== 1 ? position : undefined}
      onload={(event) => source.loaded(src, event.currentTarget as HTMLImageElement)}
      onerror={() => source.failed(src)}
    />
    {#if eager && source.phase === "loading"}<span class="wait" aria-hidden="true"></span>{/if}
  {:else}
    <span class="missing" role="img" aria-label={t("common.image_missing")}>
      <ImageOff size={22} strokeWidth={2} aria-hidden="true" />
    </span>
  {/if}
</span>

<style>
  .comic {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--paper-2);
  }
  /* L'image ne donne jamais sa taille au cadre : c'est le cadre qui décide. */
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 360ms var(--ease-out);
  }
  .contain img {
    object-fit: contain;
  }
  .ready img {
    opacity: 1;
  }
  /* L'attente ne se montre que si elle dure. */
  .wait {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 26px;
    height: 26px;
    margin: -13px 0 0 -13px;
    border: 3px solid var(--ink-3);
    border-right-color: transparent;
    border-radius: 50%;
    animation:
      spin 800ms linear infinite,
      fade-in 200ms 600ms both;
  }
  .missing {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--ink-3);
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
  /* Bichromie : la planche en niveaux de gris, multipliée sur le jaune, puis une trame. */
  .duotone {
    background: var(--yellow);
    isolation: isolate;
  }
  .duotone img {
    filter: grayscale(1) contrast(1.18) brightness(1.04);
    mix-blend-mode: multiply;
  }
  .duotone.ready img {
    opacity: 0.95;
  }
  .duotone::after {
    content: "";
    position: absolute;
    inset: 0;
    background-image: radial-gradient(var(--halftone) 0.9px, transparent 1.3px);
    background-size: 4px 4px;
    mix-blend-mode: multiply;
    pointer-events: none;
  }
  /* Contraste élevé (Windows) : la planche garde ses vraies couleurs au lieu d'un fond effacé. */
  @media (forced-colors: active) {
    .comic {
      forced-color-adjust: none;
    }
    .duotone img {
      mix-blend-mode: normal;
    }
  }
</style>
