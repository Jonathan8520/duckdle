<script lang="ts">
  // Planche venue d'Inducks : chargement différé, fondu à l'arrivée, repli si elle manque.
  import ImageOff from "@lucide/svelte/icons/image-off";
  import { imageUrl } from "../lib/data.svelte";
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
  }
  let { image, alt = "", position = "50% 55%", duotone = false, eager = false, fit = "cover", zoom = 1 }: Props = $props();
  let state = $state<"loading" | "ready" | "failed">("loading");
  const src = $derived(imageUrl({ image }));

  $effect(() => {
    src;
    state = "loading";
  });
</script>

<span class="comic" class:duotone class:ready={state === "ready"} class:contain={fit === "contain"}>
  {#if state !== "failed"}
    <img
      {src}
      {alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerpolicy="no-referrer"
      style:object-position={position}
      style:transform={zoom !== 1 ? `scale(${zoom})` : undefined}
      style:transform-origin={zoom !== 1 ? position : undefined}
      onload={(event) => {
        const img = event.currentTarget as HTMLImageElement;
        state = img.naturalWidth < 60 ? "failed" : "ready";
      }}
      onerror={() => (state = "failed")}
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
