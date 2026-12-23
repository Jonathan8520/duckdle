<script lang="ts">
  // La case à identifier : la planche s'ouvre sur un détail puis s'élargit lentement ; à la
  // réponse, elle se montre en entier.
  import { untrack } from "svelte";
  import { SAFE, FULL, viewTransform, detailRect, type Rect } from "./view";
  import { reducedMotion } from "../lib/ui.svelte";
  import { t } from "../lib/i18n.svelte";

  const ZOOM_MS = 5200;
  const ZOOM_DELAY_MS = 900;

  interface Props {
    img: HTMLImageElement | null;
    // Le zoom avance (manche en cours) ; faux : il s'arrête là où il en est (pause).
    running: boolean;
    revealed: boolean;
    loading: boolean;
    slow: boolean;
    // Cadrage fixe, sans départ sur un détail (Le bon titre).
    still?: boolean;
    onexpand?: () => void;
  }
  let { img, running, revealed, loading, slow, still = false, onexpand }: Props = $props();

  let box: HTMLDivElement;
  let size = $state({ w: 0, h: 0 });
  let detail: Rect | null = null;
  let current: HTMLImageElement | null = null;
  // Temps de zoom restant (ms), pour reprendre après une pause.
  let zoomLeft = ZOOM_MS;
  let zoomStart = 0;
  let zoomTimer: ReturnType<typeof setTimeout> | undefined;

  function place(rect: Rect, fit: "cover" | "contain", ms: number, delay = 0, easing = "var(--ease-io)"): void {
    if (!current || !size.w || !size.h) return;
    const transform = viewTransform(size.w, size.h, current.naturalWidth, current.naturalHeight, rect, fit);
    current.style.transition = ms ? `transform ${ms}ms ${easing} ${delay}ms` : "none";
    current.style.transform = transform;
  }

  // Nouvelle image : on part du détail, puis le zoom arrière commence.
  $effect(() => {
    const next = img;
    if (!box || next === current) return;
    box.querySelector("img.page")?.remove();
    current = next;
    clearTimeout(zoomTimer);
    if (!next) return;
    next.className = "page";
    next.alt = t("game.frame_label");
    next.draggable = false;
    next.style.width = `${next.naturalWidth}px`;
    next.style.height = `${next.naturalHeight}px`;
    box.prepend(next);
    zoomLeft = ZOOM_MS;
    detail = size.w ? detailRect(size.w, size.h, next.naturalWidth, next.naturalHeight) : null;
    if (still || reducedMotion() || !detail) {
      // Cadrage fixe : toute la zone montrable, et rien du bandeau de titre au-dessus.
      if (still) next.style.clipPath = `inset(${100 * SAFE.y}% ${100 * (1 - SAFE.x - SAFE.w)}% ${100 * (1 - SAFE.y - SAFE.h)}% ${100 * SAFE.x}%)`;
      place(SAFE, still ? "contain" : "cover", 0);
    } else {
      place(detail, "cover", 0);
      void next.offsetWidth;
      startZoom(ZOOM_DELAY_MS);
    }
    // Le zoom vient d'être lancé : l'effet de pause ne doit pas le relancer.
    wasRunning = untrack(() => running);
    requestAnimationFrame(() => next.classList.add("shown"));
  });

  function startZoom(delay: number): void {
    if (!current || zoomLeft <= 0) return;
    zoomStart = performance.now() + delay;
    place(SAFE, "cover", zoomLeft, delay, "cubic-bezier(.45,0,.3,1)");
  }

  // Pause : l'image reste où elle est ; reprise : le zoom finit avec le temps restant.
  let wasRunning = true;
  $effect(() => {
    const go = running;
    if (!current || revealed) return;
    if (!go && wasRunning) {
      const now = performance.now();
      if (now > zoomStart) zoomLeft = Math.max(0, zoomLeft - (now - zoomStart));
      const frozen = getComputedStyle(current).transform;
      current.style.transition = "none";
      current.style.transform = frozen;
    } else if (go && !wasRunning && !reducedMotion()) {
      startZoom(0);
    }
    wasRunning = go;
  });

  // Réponse donnée : la planche entière.
  $effect(() => {
    // revealed est lu d'abord : l'effet doit se relancer même si l'image arrive après.
    const show = revealed;
    img;
    if (!current) return;
    if (show) {
      clearTimeout(zoomTimer);
      current.style.clipPath = "";
      place(FULL, "contain", reducedMotion() ? 0 : 520, 0, "var(--ease-io)");
    }
  });

  // Le cadre change de taille (rotation, fenêtre) : on recadre sans animation.
  $effect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w === size.w && h === size.h) return;
      const first = !size.w;
      size = { w, h };
      if (!current) return;
      if (revealed) place(FULL, "contain", 0);
      else if (still) place(SAFE, "contain", 0);
      else if (first && detail === null && !reducedMotion()) {
        detail = detailRect(w, h, current.naturalWidth, current.naturalHeight);
        place(detail, "cover", 0);
        void current.offsetWidth;
        startZoom(ZOOM_DELAY_MS);
      } else {
        zoomLeft = 0;
        place(SAFE, "cover", 0);
      }
    });
    observer.observe(box);
    return () => observer.disconnect();
  });
</script>

<!-- La planche révélée s'ouvre en grand au toucher (le bouton de la carte réponse fait de même). -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="frame" class:revealed onclick={() => revealed && onexpand?.()}>
  <div class="box" bind:this={box}>
    {#if loading}
      <div class="loading" class:slow aria-live="polite">
        <span class="spinner" aria-hidden="true"></span>
        {#if slow}<span>{t("game.loading_one")}</span>{/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    overflow: hidden;
    transition: background-color 400ms var(--ease-out);
  }
  .revealed {
    background: var(--surface);
    cursor: zoom-in;
  }
  .box {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .box :global(img.page) {
    position: absolute;
    top: 0;
    left: 0;
    max-width: none;
    transform-origin: 0 0;
    will-change: transform;
    user-select: none;
    -webkit-user-drag: none;
    opacity: 0;
    transition: opacity 260ms var(--ease-out);
  }
  .box :global(img.page.shown) {
    opacity: 1;
  }
  .loading {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    color: var(--ink-3);
    font-size: 14px;
    font-weight: 700;
    background: var(--paper-2);
    z-index: 1;
    animation: appear 200ms 150ms var(--ease-out) both;
  }
  .spinner {
    width: 26px;
    height: 26px;
    border: 3px solid var(--rule);
    border-top-color: var(--ink);
    border-radius: 50%;
    animation: spin 800ms linear infinite;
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
</style>
