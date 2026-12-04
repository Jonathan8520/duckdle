<script lang="ts">
  // Retour d'une page secondaire (Comment jouer) : à l'écran d'avant s'il y en a un dans
  // l'appli, sinon à la page d'où elle dépend.
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import { router, go } from "../lib/router.svelte";
  import { t } from "../lib/i18n.svelte";

  let { fallback }: { fallback: string } = $props();

  function back(event: MouseEvent): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (router.previous) history.back();
    else go(fallback);
  }
</script>

<a class="back" href={fallback} onclick={back}>
  <ChevronLeft size={22} strokeWidth={2.4} aria-hidden="true" />
  <span>{t("nav.back")}</span>
</a>

<style>
  .back {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    margin: -8px 0 4px -8px;
    padding: 0 12px 0 4px;
    border-radius: var(--r-ctl);
    color: var(--ink-2);
    font-weight: 700;
    font-size: 16px;
    text-decoration: none;
    transition:
      background-color var(--d-state) var(--ease-out),
      color var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .back:hover {
      background: var(--paper-2);
      color: var(--ink);
    }
  }
  .back:active {
    background: var(--paper-2);
  }
</style>
