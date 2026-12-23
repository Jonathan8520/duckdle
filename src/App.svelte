<script lang="ts">
  import { untrack } from "svelte";
  import { router, go } from "./lib/router.svelte";
  import { shell } from "./lib/ui.svelte";
  import { t } from "./lib/i18n.svelte";
  import Header from "./shell/Header.svelte";
  import TabBar from "./shell/TabBar.svelte";
  import Toasts from "./ui/Toasts.svelte";
  import ConfirmHost from "./ui/ConfirmHost.svelte";
  import Lightbox from "./ui/Lightbox.svelte";
  import Home from "./screens/Home.svelte";
  import Play from "./screens/Play.svelte";
  import Archive from "./screens/Archive.svelte";
  import Atelier from "./screens/Atelier.svelte";
  import Stats from "./screens/Stats.svelte";
  import Profile from "./screens/Profile.svelte";
  import Help from "./screens/Help.svelte";
  import Mini from "./screens/Mini.svelte";
  import Edition from "./screens/Edition.svelte";

  // Écran affiché : il ne change qu'à une vraie navigation (pas quand la fin de partie
  // remplace l'adresse par #/fin sans changer d'écran).
  let view = $state.raw({ ...router.route });
  $effect.pre(() => {
    const route = router.route;
    if (route.id !== view.id) view = { ...route };
  });

  // Nouvel écran : en haut, ou là où on l'avait laissé (retour, onglet déjà visité). Les
  // données arrivent parfois après l'écran : on attend que la page soit assez longue.
  $effect(() => {
    view.id;
    const y = untrack(() => router.scroll);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    if (!y) return;
    let frames = 0;
    let stopped = false;
    const stop = () => (stopped = true);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const name of events) window.addEventListener(name, stop, { passive: true, once: true });
    const tick = () => {
      if (stopped) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= y || frames++ > 90) window.scrollTo({ top: Math.min(y, max), behavior: "instant" as ScrollBehavior });
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => {
      stopped = true;
      for (const name of events) window.removeEventListener(name, stop);
    };
  });

  // Titre de l'onglet : celui de l'écran (historique du navigateur, lecteurs d'écran).
  const TITLES: Partial<Record<string, string>> = { archive: "past.title", atelier: "atelier.title", stats: "stats.title", profile: "tab.profile", help: "about.title", odd: "mini.odd.name", line: "mini.line.name", title: "mini.title.name", edition: "past.title" };
  $effect(() => {
    const key = view.name === "daily" ? (view.arg ? "past.title" : "daily.title") : TITLES[view.name];
    document.title = key ? `${t(key)} · Duckdle` : t("app.title");
  });

  // Après une navigation (pas au premier affichage), le focus passe au contenu : le clavier et
  // les lecteurs d'écran repartent du nouvel écran. La partie gère son propre focus.
  let first = true;
  $effect(() => {
    view.id;
    if (first) {
      first = false;
      return;
    }
    if (["play", "practice", "review", "daily", "challenge"].includes(untrack(() => view.name))) return;
    document.getElementById("main")?.focus({ preventScroll: true });
  });

  // Arrivée directe sur #/fin (page rechargée après une partie) : retour à l'accueil.
  $effect(() => {
    if (view.name === "end") go("#/", { replace: true });
  });
</script>

<a class="skip" href="#main" onclick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>
  {t("nav.skip")}
</a>

{#if !shell.immersive}
  <Header />
{/if}

<main id="main" tabindex="-1" class:immersive={shell.immersive}>
  {#key view.id}
    <div class="screen">
      {#if view.name === "home"}
        <Home />
      {:else if view.name === "play" || view.name === "practice" || view.name === "review" || view.name === "daily" || view.name === "challenge"}
        <Play route={view} />
      {:else if view.name === "odd" || view.name === "line" || view.name === "title"}
        <Mini route={view} />
      {:else if view.name === "edition"}
        <Edition day={view.arg} />
      {:else if view.name === "archive"}
        <Archive />
      {:else if view.name === "atelier"}
        <Atelier modeId={view.arg} />
      {:else if view.name === "stats"}
        <Stats />
      {:else if view.name === "profile"}
        <Profile />
      {:else if view.name === "help"}
        <Help />
      {/if}
    </div>
  {/key}
</main>

{#if !shell.immersive}
  <TabBar />
{/if}
<Toasts />
<ConfirmHost />
<Lightbox />

<style>
  .skip {
    position: fixed;
    top: 8px;
    left: 8px;
    z-index: 100;
    padding: 8px 12px;
    border-radius: var(--r-ctl);
    background: var(--ink);
    color: var(--paper);
    font-weight: 800;
    transform: translateY(-200%);
  }
  .skip:focus-visible {
    transform: none;
  }
  /* Le contenu reçoit le focus après une navigation : pas de cadre autour de toute la page. */
  main:focus {
    outline: none;
  }
  main {
    display: block;
    padding-bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 32px);
  }
  main.immersive {
    padding-bottom: 0;
  }
  @media (min-width: 900px) {
    main {
      padding-bottom: 64px;
    }
  }
  .screen {
    animation: screen-in var(--d-page) var(--ease-out) both;
  }
  @keyframes screen-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    @keyframes screen-in {
      from {
        opacity: 0;
      }
    }
  }
</style>
