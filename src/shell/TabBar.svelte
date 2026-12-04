<script lang="ts">
  // Barre d'onglets des téléphones, en bas de l'écran comme une appli.
  import { TABS, activeTab, tabHref, onTabClick } from "./nav";
  import { router } from "../lib/router.svelte";
  import { t } from "../lib/i18n.svelte";

  const active = $derived(activeTab(router.route));

  // Un libellé trop long pour sa colonne (« Udfordringer » à 320 px) rétrécit juste assez
  // pour tenir en entier, plutôt que d'être coupé.
  function fit(node: HTMLElement, _key: string) {
    const run = () => {
      node.style.fontSize = "";
      const over = node.scrollWidth - node.clientWidth;
      if (over <= 0) return;
      const base = parseFloat(getComputedStyle(node).fontSize);
      node.style.fontSize = `${Math.max(9, Math.floor(((base * node.clientWidth) / node.scrollWidth) * 4) / 4)}px`;
    };
    const observer = new ResizeObserver(run);
    observer.observe(node.parentElement || node);
    run();
    return {
      update: () => requestAnimationFrame(run),
      destroy: () => observer.disconnect(),
    };
  }
</script>

<nav class="tabbar" aria-label={t("nav.menu")}>
  {#each TABS as tab (tab.id)}
    {@const on = active === tab.id}
    <a class="tab" class:on href={tabHref(tab)} aria-current={on ? "page" : undefined} onclick={(event) => onTabClick(event, tab, router.route)}>
      <span class="pill">
        <tab.icon size={22} strokeWidth={on ? 2.4 : 2} aria-hidden="true" />
      </span>
      <span class="label" use:fit={`${t(tab.label)}|${on}`}>{t(tab.label)}</span>
    </a>
  {/each}
</nav>

<style>
  .tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    height: calc(var(--tabbar-h) + var(--safe-bottom));
    padding: 0 var(--safe-right) var(--safe-bottom) var(--safe-left);
    background: var(--paper);
    border-top: var(--line) solid var(--ink);
  }
  .tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 0;
    color: var(--ink-2);
    text-decoration: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .pill {
    display: grid;
    place-items: center;
    width: 56px;
    height: 30px;
    border-radius: var(--r-pill);
    border: var(--line) solid transparent;
    transition:
      background-color var(--d-state) var(--ease-out),
      border-color var(--d-state) var(--ease-out),
      transform var(--d-press) var(--ease-out);
  }
  .label {
    max-width: 100%;
    padding: 0 2px;
    overflow: hidden;
    font-size: 11.5px;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .on {
    color: var(--ink);
  }
  .on .pill {
    background: var(--yellow);
    border-color: var(--on-yellow);
    color: var(--on-yellow);
  }
  .on .label {
    font-weight: 800;
  }
  .tab:active .pill {
    transform: scale(0.92);
  }
  @media (min-width: 900px) {
    .tabbar {
      display: none;
    }
  }
</style>
