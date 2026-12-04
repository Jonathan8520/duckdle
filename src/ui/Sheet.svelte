<script lang="ts">
  import type { Snippet } from "svelte";
  import X from "@lucide/svelte/icons/x";
  import IconButton from "./IconButton.svelte";
  import { t } from "../lib/i18n.svelte";
  import { lockPage as lockScroll } from "../lib/ui.svelte";
  import { holdOverlay, leaveOverlay } from "../lib/router.svelte";

  interface Props {
    open: boolean;
    title?: string;
    // Titre seulement pour les lecteurs d'écran.
    hideTitle?: boolean;
    wide?: boolean;
    onclose?: () => void;
    children: Snippet;
    footer?: Snippet;
  }
  let { open = $bindable(false), title = "", hideTitle = false, wide = false, onclose, children, footer }: Props = $props();

  let dialog: HTMLDialogElement;
  let panel: HTMLDivElement;
  let closing = $state(false);
  let drag = $state(0);
  const uid = `sheet-${Math.random().toString(36).slice(2, 8)}`;
  // Entrée d'historique de la feuille ouverte : le bouton retour la referme.
  let release: (() => void) | null = null;

  $effect(() => {
    if (open && !dialog.open) {
      closing = false;
      drag = 0;
      dialog.showModal();
      lockScroll(true);
      release = holdOverlay(() => (open = false));
    } else if (!open && dialog.open && !closing) {
      animateClose();
    }
  });

  function letGo(): void {
    release?.();
    release = null;
  }

  // Fermeture animée : la feuille redescend, puis le dialogue se ferme.
  function animateClose(): void {
    closing = true;
    const done = () => {
      panel.removeEventListener("animationend", done);
      clearTimeout(fallback);
      if (!closing) return;
      closing = false;
      drag = 0;
      dialog.close();
      lockScroll(false);
      letGo();
      onclose?.();
    };
    const fallback = setTimeout(done, 400);
    panel.addEventListener("animationend", done);
  }

  function requestClose(): void {
    open = false;
  }

  function onCancel(event: Event): void {
    event.preventDefault();
    requestClose();
  }

  function onClick(event: MouseEvent): void {
    if (event.target === dialog) {
      requestClose();
      return;
    }
    // Lien vers un autre écran de l'appli : il prend la place de la feuille dans l'historique.
    const link = (event.target as Element).closest?.("a[href^='#/']");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    release = null;
    leaveOverlay(link.getAttribute("href") || "#/");
  }

  // Sur téléphone, la feuille se ferme en la tirant vers le bas, par sa poignée ou son titre.
  let startY = 0;
  let startT = 0;
  let pointer = $state<number | null>(null);
  function onDown(event: PointerEvent): void {
    if (event.pointerType === "mouse" || (event.target as Element).closest?.("button, a")) return;
    if (!matchMedia("(max-width: 639px)").matches) return;
    pointer = event.pointerId;
    startY = event.clientY;
    startT = performance.now();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function onMove(event: PointerEvent): void {
    if (pointer !== event.pointerId) return;
    drag = Math.max(0, event.clientY - startY);
  }
  function onUp(event: PointerEvent): void {
    if (pointer !== event.pointerId) return;
    pointer = null;
    const speed = drag / Math.max(1, performance.now() - startT);
    if (drag > 110 || (drag > 30 && speed > 0.6)) requestClose();
    else drag = 0;
  }

  $effect(() => () => {
    if (dialog?.open) lockScroll(false);
    letGo();
  });
</script>

<dialog
  bind:this={dialog}
  class:closing
  class:wide
  aria-labelledby={title ? uid : undefined}
  oncancel={onCancel}
  onclick={onClick}
>
  <div class="panel" bind:this={panel} style:--drag="{drag}px" class:dragging={pointer !== null}>
    <div
      class="grip"
      onpointerdown={onDown}
      onpointermove={onMove}
      onpointerup={onUp}
      onpointercancel={onUp}
      aria-hidden="true"
    ></div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header class:bare={hideTitle} onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp}>
      <h2 id={uid} class:visually-hidden={hideTitle}>{title}</h2>
      <IconButton icon={X} label={t("common.close")} size="sm" bordered={false} onclick={requestClose} />
    </header>
    <div class="body">
      {@render children()}
    </div>
    {#if footer}
      <footer>{@render footer()}</footer>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    overflow: hidden;
    display: none;
    align-items: flex-end;
    justify-content: center;
  }
  dialog[open] {
    display: flex;
  }
  dialog::backdrop {
    background: var(--scrim);
    animation: fade-in var(--d-sheet) var(--ease-out) both;
  }
  dialog.closing::backdrop {
    animation: fade-out var(--d-sheet) var(--ease-out) both;
  }
  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: calc(100dvh - var(--safe-top) - 24px);
    background: var(--paper);
    border-top: var(--frame) solid var(--ink);
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    padding-bottom: var(--safe-bottom);
    transform: translateY(var(--drag, 0px));
    transition: transform var(--d-state) var(--ease-out);
    animation: sheet-up var(--d-sheet) var(--ease-sheet) both;
  }
  .panel.dragging {
    transition: none;
  }
  .closing .panel {
    animation: sheet-down calc(var(--d-sheet) * 0.8) var(--ease-io) both;
  }
  /* La poignée laisse libre le coin de la croix. */
  .grip {
    position: absolute;
    inset: 0 25% auto;
    height: 28px;
    touch-action: none;
    cursor: grab;
  }
  .grip::before {
    content: "";
    position: absolute;
    top: 8px;
    left: 50%;
    width: 40px;
    height: 4px;
    margin-left: -20px;
    border-radius: 2px;
    background: var(--rule);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 22px 12px 6px var(--gutter);
    touch-action: none;
  }
  header.bare {
    justify-content: flex-end;
    padding-bottom: 0;
  }
  h2 {
    font-family: var(--f-display);
    font-size: 30px;
    font-weight: 800;
    line-height: 1;
  }
  .body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 8px var(--gutter) 24px;
  }
  footer {
    padding: 12px var(--gutter) 16px;
    border-top: var(--line) solid var(--rule);
  }

  @media (min-width: 640px) {
    dialog {
      align-items: center;
      padding: 24px;
    }
    .panel {
      width: min(520px, 100%);
      max-height: min(760px, calc(100dvh - 48px));
      border: var(--frame) solid var(--ink);
      border-radius: var(--r-box);
      padding-bottom: 0;
      transform: none;
      animation: pop-in var(--d-sheet) var(--ease-sheet) both;
    }
    .wide .panel {
      width: min(760px, 100%);
    }
    .closing .panel {
      animation: pop-out 180ms var(--ease-io) both;
    }
    .grip {
      display: none;
    }
    header {
      padding-top: 16px;
      touch-action: auto;
    }
  }

  @keyframes sheet-up {
    from {
      transform: translateY(100%);
    }
  }
  @keyframes sheet-down {
    from {
      transform: translateY(var(--drag, 0px));
    }
    to {
      transform: translateY(100%);
    }
  }
  @keyframes pop-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.98);
    }
  }
  @keyframes pop-out {
    to {
      opacity: 0;
      transform: translateY(8px) scale(0.98);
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
  @media (prefers-reduced-motion: reduce) {
    .panel,
    .closing .panel {
      animation-name: fade-in;
    }
    .closing .panel {
      animation-name: fade-out;
    }
  }
  :global(html.sheet-open) {
    overflow: hidden;
  }
</style>
