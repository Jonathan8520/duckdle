<script lang="ts">
  // Planches en grand : glisser ou flèches pour passer de l'une à l'autre, toucher pour zoomer.
  import X from "@lucide/svelte/icons/x";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import { gallery, lockPage } from "../lib/ui.svelte";
  import { holdOverlay } from "../lib/router.svelte";
  import { imageSources } from "../lib/images";
  import { PageSource } from "../lib/pageSource.svelte";
  import { t } from "../lib/i18n.svelte";

  let dialog: HTMLDialogElement;
  let stage: HTMLDivElement | undefined = $state();
  let closing = $state(false);
  let zoomed = $state(false);
  // Largeur de la planche agrandie (px).
  let zoomWidth = $state(0);
  let drag = $state(0);
  // Glissé vers le bas pour fermer (px).
  let pull = $state(0);
  let direction = $state(0);
  // Entrée d'historique de la visionneuse ouverte (le bouton retour la ferme), et l'élément
  // qui avait la main avant elle.
  let release: (() => void) | null = null;
  let opener: HTMLElement | null = null;

  const slide = $derived(gallery.slides[gallery.index]);
  const many = $derived(gallery.slides.length > 1);
  const source = new PageSource(() => slide?.image, { armed: () => gallery.open });
  const src = $derived(source.src);

  $effect(() => {
    if (gallery.open && !dialog.open) {
      closing = false;
      pull = 0;
      opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      dialog.showModal();
      lockPage(true);
      release = holdOverlay(() => (gallery.open = false));
    } else if (!gallery.open && dialog.open && !closing) {
      closing = true;
      release?.();
      release = null;
      setTimeout(() => {
        closing = false;
        dialog.close();
        lockPage(false);
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        opener = null;
      }, 180);
    }
  });

  // Nouvelle planche : chargement, zoom remis à zéro, voisines préchargées.
  $effect(() => {
    if (!slide?.image) return;
    zoomed = false;
    for (const near of [gallery.slides[gallery.index - 1], gallery.slides[gallery.index + 1]]) {
      if (near) new Image().src = imageSources(near.image)[0];
    }
  });

  function go(step: number): void {
    const next = gallery.index + step;
    if (next < 0 || next >= gallery.slides.length) return;
    direction = step;
    gallery.index = next;
  }

  function close(): void {
    gallery.open = false;
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === "ArrowLeft") go(-1);
    else if (event.key === "ArrowRight") go(1);
  }

  // Toucher l'image : agrandie (jusqu'au double, sans dépasser trois fois sa taille réelle),
  // centrée sur le point touché.
  function toggleZoom(event: MouseEvent): void {
    if (source.phase !== "ready" || Math.abs(drag) > 4) return;
    if (zoomed) {
      zoomed = false;
      return;
    }
    const img = event.currentTarget as HTMLImageElement;
    const rect = img.getBoundingClientRect();
    const fit = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const shownW = img.naturalWidth * fit;
    const shownH = img.naturalHeight * fit;
    const fx = Math.min(1, Math.max(0, (event.clientX - rect.left - (rect.width - shownW) / 2) / shownW));
    const fy = Math.min(1, Math.max(0, (event.clientY - rect.top - (rect.height - shownH) / 2) / shownH));
    zoomWidth = Math.round(Math.max(shownW * 1.25, Math.min(shownW * 2, img.naturalWidth * 3)));
    zoomed = true;
    requestAnimationFrame(() => {
      if (!stage) return;
      stage.scrollLeft = fx * stage.scrollWidth - stage.clientWidth / 2;
      stage.scrollTop = fy * stage.scrollHeight - stage.clientHeight / 2;
    });
  }

  // Sans zoom : glisser de côté pour changer de planche, vers le bas pour fermer.
  let pointer: number | null = null;
  let startX = 0;
  let startY = 0;
  let axis: "x" | "y" | null = null;
  function onDown(event: PointerEvent): void {
    if (zoomed || event.pointerType === "mouse") return;
    pointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    axis = null;
    drag = 0;
    pull = 0;
  }
  function onMove(event: PointerEvent): void {
    if (pointer !== event.pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!axis && Math.hypot(dx, dy) > 10) axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (axis === "x" && many) drag = dx;
    else if (axis === "y") pull = Math.max(0, dy);
  }
  function onUp(event: PointerEvent): void {
    if (pointer !== event.pointerId) return;
    pointer = null;
    if (pull > 110) {
      close();
      return;
    }
    if (drag < -60) go(1);
    else if (drag > 60) go(-1);
    pull = 0;
    setTimeout(() => (drag = 0));
  }
</script>

<svelte:window onkeydown={gallery.open ? onKey : undefined} />

<dialog
  bind:this={dialog}
  class="lightbox"
  class:closing
  class:pulling={pull > 0}
  style:--pull="{pull}px"
  style:--fade={Math.min(pull / 600, 0.6)}
  aria-label={slide?.title || t("game.frame_full")}
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  {#if slide}
    <div class="bar">
      {#if many}
        <span class="count num" aria-label={t("picture.position", { n: gallery.index + 1, total: gallery.slides.length })}>{gallery.index + 1} / {gallery.slides.length}</span>
      {/if}
      <button class="round close" type="button" onclick={close} aria-label={t("common.close")}>
        <X size={22} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </div>

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="stage"
      class:zoomed
      bind:this={stage}
      onpointerdown={onDown}
      onpointermove={onMove}
      onpointerup={onUp}
      onpointercancel={onUp}
    >
      {#key src}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <img
          class="page"
          class:ready={source.phase === "ready"}
          style:--drag="{drag}px"
          style:--from="{direction * 24}px"
          style:width={zoomed ? `${zoomWidth}px` : undefined}
          {src}
          alt={slide.title}
          draggable="false"
          onload={(event) => source.loaded(src, event.currentTarget as HTMLImageElement)}
          onerror={() => source.failed(src)}
          onclick={toggleZoom}
        />
      {/key}
      {#if source.phase === "loading"}
        <span class="spinner" aria-hidden="true"></span>
      {:else if source.phase === "failed"}
        <p class="broken"><ImageOff size={28} strokeWidth={2} aria-hidden="true" />{t("common.image_missing")}</p>
      {/if}
    </div>

    {#if many}
      <button class="round arrow prev" type="button" onclick={() => go(-1)} disabled={gallery.index === 0} aria-label={t("picture.prev")}>
        <ChevronLeft size={26} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button class="round arrow next" type="button" onclick={() => go(1)} disabled={gallery.index === gallery.slides.length - 1} aria-label={t("picture.next")}>
        <ChevronRight size={26} strokeWidth={2.4} aria-hidden="true" />
      </button>
    {/if}

    <div class="caption">
      <div class="text">
        {#if slide.note}<p class="note {slide.tone || ''}">{slide.note}</p>{/if}
        <p class="title serif">{slide.title}</p>
        <p class="meta">{slide.meta}</p>
      </div>
      <a class="round link" href={slide.link} target="_blank" rel="noopener" aria-label={t("common.see_story")} title={t("common.see_story")}>
        <ExternalLink size={19} strokeWidth={2.4} aria-hidden="true" />
      </a>
    </div>
  {/if}
</dialog>

<style>
  .lightbox {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: #0f0d0a;
    color: #f2ecdf;
    overflow: hidden;
  }
  /* Une seule colonne, jamais plus large que l'écran (un long titre ne l'élargit pas). */
  .lightbox[open] {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    animation: fade-in 200ms var(--ease-out) both;
  }
  .lightbox.pulling {
    background: rgb(15 13 10 / calc(1 - var(--fade)));
  }
  .lightbox.closing {
    animation: fade-out 180ms var(--ease-out) both;
  }
  .lightbox::backdrop {
    background: transparent;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: calc(var(--safe-top) + 10px) 12px 6px 18px;
  }
  .count {
    font-family: var(--f-display);
    font-size: 22px;
    font-weight: 800;
  }
  .close {
    margin-left: auto;
  }
  .round {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1.5px solid rgb(242 236 223 / 0.4);
    border-radius: 50%;
    background: rgb(15 13 10 / 0.6);
    color: inherit;
    transition:
      background-color var(--d-state) var(--ease-out),
      opacity var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .round:not(:disabled):hover {
      background: rgb(242 236 223 / 0.14);
    }
  }
  .round:disabled {
    opacity: 0.25;
    cursor: default;
  }
  /* La planche tient dans la place laissée par la barre et la légende : rien n'est coupé. */
  .stage {
    position: relative;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    min-height: 0;
    padding: 8px 12px;
    overflow: hidden;
    /* Les glissés (côté, bas) sont pour la visionneuse ; le pincement reste au navigateur. */
    touch-action: pinch-zoom;
  }
  .stage.zoomed {
    display: block;
    overflow: auto;
    touch-action: auto;
  }
  /* Les planches d'Inducks font 400 pixels de haut : pas plus du double, sinon elles floutent. */
  .page {
    width: 100%;
    height: 100%;
    max-height: 820px;
    object-fit: contain;
    border-radius: 2px;
    cursor: zoom-in;
    opacity: 0;
    transform: translateX(calc(var(--from) + var(--drag)));
    transition:
      opacity 220ms var(--ease-out),
      transform 280ms var(--ease-out);
    user-select: none;
    -webkit-user-drag: none;
  }
  .page.ready {
    opacity: 1;
    transform: translate(var(--drag), var(--pull, 0px));
  }
  .pulling .page {
    transition: opacity 220ms var(--ease-out);
  }
  .zoomed .page {
    height: auto;
    max-width: none;
    max-height: none;
    margin: auto;
    cursor: zoom-out;
  }
  .spinner {
    position: absolute;
    width: 28px;
    height: 28px;
    border: 3px solid rgb(242 236 223 / 0.25);
    border-top-color: #f2ecdf;
    border-radius: 50%;
    animation: spin 800ms linear infinite;
  }
  .broken {
    position: absolute;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    color: rgb(242 236 223 / 0.7);
    font-weight: 700;
  }
  .arrow {
    position: absolute;
    top: 50%;
    width: 52px;
    height: 52px;
    margin-top: -26px;
    display: none;
  }
  .prev {
    left: 16px;
  }
  .next {
    right: 16px;
  }
  @media (hover: hover) and (min-width: 700px) {
    .arrow {
      display: grid;
    }
    .stage {
      padding: 8px 84px;
    }
  }
  .caption {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    max-width: 760px;
    margin: 0 auto;
    padding: 10px 18px calc(var(--safe-bottom) + 16px);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .note {
    margin-bottom: 4px;
    font-size: 14px;
    font-weight: 800;
  }
  .note.good {
    color: #8db0e6;
  }
  .note.bad {
    color: #f08a7c;
  }
  .title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: 20px;
    line-height: 1.15;
  }
  .meta {
    margin-top: 3px;
    color: rgb(242 236 223 / 0.7);
    font-size: 14px;
    font-weight: 700;
  }
  .link {
    flex: none;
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
  @keyframes fade-out {
    to {
      opacity: 0;
    }
  }
</style>
