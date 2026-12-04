<script lang="ts">
  // En-tête : sur grand écran, le logo, les onglets et le compte ; sur téléphone, le logo,
  // la série en cours et la langue (les onglets sont en bas).
  import Flame from "@lucide/svelte/icons/flame";
  import Globe from "@lucide/svelte/icons/globe";
  import CircleUser from "@lucide/svelte/icons/circle-user-round";
  import Logo from "../ui/Logo.svelte";
  import { TABS, activeTab, tabHref, onTabClick } from "./nav";
  import { router } from "../lib/router.svelte";
  import { t, lang, langName, formatNumber } from "../lib/i18n.svelte";
  import { streak } from "../lib/progress.svelte";
  import { session, pseudoOf } from "../lib/online.svelte";
  import LanguageSheet from "./LanguageSheet.svelte";

  const active = $derived(activeTab(router.route));
  const days = $derived(streak());
  const who = $derived(session.user ? pseudoOf(session.user) : null);
  let languages = $state(false);
</script>

<header class="masthead">
  <div class="inner">
    <a class="brand" href="#/" aria-label={t("nav.home")}>
      <Logo size={34} />
    </a>

    <nav class="links" aria-label={t("nav.menu")}>
      {#each TABS.slice(0, 4) as tab (tab.id)}
        {@const on = active === tab.id}
        <a class="link" class:on href={tabHref(tab)} aria-current={on ? "page" : undefined} onclick={(event) => onTabClick(event, tab, router.route)}>
          <tab.icon size={18} strokeWidth={2.25} aria-hidden="true" />
          <span>{t(tab.label)}</span>
        </a>
      {/each}
    </nav>

    <div class="actions">
      {#if days > 0}
        <a class="streak" href="#/stats" title="{formatNumber(days)} {t('stats.streak', { n: days })}" aria-label="{formatNumber(days)} {t('stats.streak', { n: days })}">
          <Flame size={17} strokeWidth={2.4} aria-hidden="true" />
          <span class="num">{days}</span>
        </a>
      {/if}
      <button class="lang" type="button" onclick={() => (languages = true)} title={t("nav.language")}>
        <Globe size={19} strokeWidth={2.25} aria-hidden="true" />
        <span class="visually-hidden">{t("nav.language_current", { name: langName() })}</span>
        <span class="code" aria-hidden="true">{lang().toUpperCase()}</span>
      </button>
      <a class="account" class:on={active === "profile"} href="#/profil" aria-current={active === "profile" ? "page" : undefined}>
        <CircleUser size={19} strokeWidth={2.25} aria-hidden="true" />
        <span class="who">{who || t("tab.profile")}</span>
      </a>
    </div>
  </div>
</header>

<LanguageSheet bind:open={languages} />

<style>
  .masthead {
    padding-top: var(--safe-top);
    background: var(--paper);
  }
  .inner {
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    height: 60px;
    margin: 0 auto;
    padding: 0 calc(var(--gutter) + var(--safe-right)) 0 calc(var(--gutter) + var(--safe-left));
  }
  .brand {
    display: inline-flex;
    margin-right: auto;
    border-radius: var(--r-ctl);
    text-decoration: none;
  }
  .links {
    display: none;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .streak,
  .lang,
  .account {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 44px;
    padding: 0 12px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
    color: var(--ink);
    font-weight: 800;
    font-size: 15px;
    text-decoration: none;
    transition: background-color var(--d-state) var(--ease-out);
  }
  .streak {
    padding: 0 12px 0 10px;
    font-family: var(--f-display);
    font-size: 20px;
  }
  .streak :global(svg) {
    color: var(--red);
  }
  .lang {
    width: 44px;
    padding: 0;
    justify-content: center;
  }
  .code {
    display: none;
    font-size: 14px;
  }
  .account {
    display: none;
  }
  .who {
    max-width: 14ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (hover: hover) {
    .streak:hover,
    .lang:hover,
    .account:hover {
      background: var(--paper-2);
    }
  }

  @media (min-width: 900px) {
    .masthead {
      border-bottom: var(--line) solid var(--ink);
    }
    .inner {
      height: var(--header-h);
      gap: 24px;
    }
    .brand {
      margin-right: 8px;
    }
    .links {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-right: auto;
    }
    .link {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 40px;
      padding: 0 16px;
      border: var(--line) solid transparent;
      border-radius: var(--r-pill);
      color: var(--ink-2);
      font-weight: 700;
      font-size: 15px;
      text-decoration: none;
      transition:
        background-color var(--d-state) var(--ease-out),
        color var(--d-state) var(--ease-out);
    }
    .link:hover {
      color: var(--ink);
      background: var(--paper-2);
    }
    .link.on {
      color: var(--on-yellow);
      background: var(--yellow);
      border-color: var(--on-yellow);
      font-weight: 800;
    }
    .lang {
      width: auto;
      padding: 0 12px;
    }
    .code {
      display: inline;
    }
    .account {
      display: inline-flex;
    }
    .account.on {
      background: var(--yellow);
      border-color: var(--on-yellow);
      color: var(--on-yellow);
    }
  }
</style>
