<script lang="ts">
  // Une planche : chargement différé, fondu à l'arrivée, autres sources si la première ne répond
  // pas (images.ts), et un repli quand aucune ne la donne.
  import ImageOff from "@lucide/svelte/icons/image-off";
  import { imageSources, reportImage } from "../lib/images";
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

  const PATIENCE_MS = 9000;
  let phase = $state<"loading" | "ready" | "failed">("loading");
  let sources = $state.raw<string[]>([]);
  let at = $state(0);
  const src = $derived(sources[at]);

  $effect.pre(() => {
    sources = imageSources(image);
    at = 0;
    phase = "loading";
  });

  function next(failed: string): void {
    // Une source déjà abandonnée peut encore répondre : elle ne compte plus.
    if (failed !== src || phase !== "loading") return;
    reportImage(failed, false);
    if (at + 1 < sources.length) at += 1;
    else {
      phase = "failed";
      onfail?.();
    }
  }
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
  $effect(() => {
    if (!near || phase !== "loading" || !src) return;
    const current = src;
    const timer = setTimeout(() => next(current), PATIENCE_MS);
    return () => clearTimeout(timer);
  });
</script>

<span class="comic" class:duotone class:ready={phase === "ready"} class:contain={fit === "contain"}>
  {#if phase !== "failed"}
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
      onload={(event) => {
        const loaded = event.currentTarget as HTMLImageElement;
        if (loaded.naturalWidth < 60) return next(src);
        reportImage(src, true);
        phase = "ready";
        onready?.();
      }}
      onerror={() => next(src)}
    />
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
  .missing {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--ink-3);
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
