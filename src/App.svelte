<script lang="ts">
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

  // Écran affiché : il ne change qu'à une vraie navigation (pas quand la fin de partie
  // remplace l'adresse par #/fin sans changer d'écran).
  let view = $state.raw({ ...router.route });
  $effect.pre(() => {
    const route = router.route;
    if (route.id !== view.id) view = { ...route };
  });

  $effect(() => {
    view.id;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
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
