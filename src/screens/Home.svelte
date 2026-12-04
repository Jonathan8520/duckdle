<script lang="ts" module>
  // Rayon de modes choisi et où il était défilé : retrouvés en revenant à l'accueil.
  let lastShelf = "start";
  let lastLeft = 0;
</script>

<script lang="ts">
  // Accueil : la date, le défi du jour, une partie libre, la série, puis tous les modes.
  import DailyCard from "../home/DailyCard.svelte";
  import FreePlay from "../home/FreePlay.svelte";
  import StreakCard from "../home/StreakCard.svelte";
  import ModeTile from "../home/ModeTile.svelte";
  import ModeSheet from "../home/ModeSheet.svelte";
  import Empty from "../ui/Empty.svelte";
  import Button from "../ui/Button.svelte";
  import Rich from "../ui/Rich.svelte";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import { loadMeta, loadDaily, allPeople, type Meta, type Daily, type ModeInfo, type People } from "../lib/data.svelte";
  import { modeShelves, findMode, modeName } from "../lib/modes";
  import { dailyResult, getState } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { liveStats, live, watchOnline } from "../lib/online.svelte";
  import { savedMode } from "../lib/prefs";
  import { hashString } from "../lib/rng";
  import { daysBetween, secondsUntilMidnight } from "../lib/dates";
  import { t, formatNumber, formatDate, capitalize, orOffline } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  let daily = $state.raw<Daily | null>(null);
  let people = $state.raw<People>({});
  let failed = $state(false);
  let dailyFailed = $state(false);
  let games = $state<number | null>(null);
  // Nouvel essai après un échec : les fichiers en erreur ne restent pas en cache.
  let attempt = $state(0);

  $effect(() => {
    attempt;
    let alive = true;
    failed = false;
    dailyFailed = false;
    Promise.all([
      loadMeta(),
      loadDaily().catch(() => {
        if (alive) dailyFailed = true;
        return null;
      }),
    ])
      .then(([m, d]) => {
        if (!alive) return;
        meta = m;
        daily = d;
      })
      .catch(() => alive && (failed = true));
    allPeople()
      .then((p) => alive && (people = p))
      .catch(() => {});
    liveStats(progress.today).then((stats) => {
      if (alive && stats) games = stats.games_24h;
    });
    watchOnline();
    return () => {
      alive = false;
    };
  });

  const today = $derived(progress.today);
  const game = $derived(daily?.days?.[today] ?? null);
  const number = $derived(daily && game ? daysBetween(daily.launch, today) + 1 : null);
  const dailyMode = $derived(game ? findMode(meta, game.mode) : null);
  const done = $derived.by(() => {
    progress.version;
    return dailyResult(today);
  });
  // L'affiche du jour : la planche d'un des modes, choisie selon la date (jamais une case du défi).
  const art = $derived.by(() => {
    const covers = (meta?.modes || []).map((m) => m.cover).filter((c): c is string => Boolean(c));
    return covers.length ? covers[hashString(`affiche/${today}`) % covers.length] : null;
  });

  // Compte à rebours jusqu'au prochain défi.
  let left = $state(secondsUntilMidnight());
  $effect(() => {
    const timer = setInterval(() => (left = secondsUntilMidnight()), 20_000);
    return () => clearInterval(timer);
  });
  // Minutes arrondies au-dessus : « 0 h 00 » ne s'affiche jamais, la dernière heure se dit en minutes.
  const countdown = $derived.by(() => {
    const minutes = Math.ceil(left / 60);
    if (minutes >= 60) return t("common.time_hm", { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, "0") });
    return t("common.time_m", { m: minutes });
  });
  // Tant qu'aucune partie n'est jouée, l'accueil dit en une phrase de quoi il s'agit.
  const newcomer = $derived.by(() => {
    progress.version;
    const state = getState();
    return Object.keys(state.daily).length === 0 && Object.values(state.modes).every((m) => !m.played);
  });
  const dailyStatus = $derived(!meta ? "loading" : game ? "ready" : dailyFailed ? "error" : "missing");

  const groups = $derived(modeShelves(meta));
  let shelf = $state(lastShelf);
  function chooseShelf(key: string): void {
    if (key === shelf) return;
    shelf = lastShelf = key;
    lastLeft = 0;
  }
  // Le rayon se rouvre à la même hauteur de défilement horizontal.
  function keepLeft(node: HTMLElement) {
    if (lastLeft) requestAnimationFrame(() => (node.scrollLeft = lastLeft));
    const save = () => (lastLeft = node.scrollLeft);
    node.addEventListener("scroll", save, { passive: true });
    return { destroy: () => node.removeEventListener("scroll", save) };
  }
  const shown = $derived(groups.find((g) => g.key === shelf)?.modes ?? groups[0]?.modes ?? []);

  let freeId = $state(savedMode());
  const free = $derived(findMode(meta, freeId) ?? findMode(meta, "debutant") ?? (meta ? meta.modes[0] : null));

  let sheetOpen = $state(false);
  let sheetMode = $state.raw<ModeInfo | null>(null);
  function openMode(mode: ModeInfo): void {
    sheetMode = mode;
    sheetOpen = true;
  }

  const dateLabel = $derived(capitalize(formatDate(today, { weekday: "long", day: "numeric", month: "long" })));
</script>

{#if failed}
  <Empty title={t("problem.title")} text={orOffline(t("problem.network"))}>
    <Button variant="ink" icon={RotateCcw} onclick={() => (attempt += 1)}>{t("game.retry")}</Button>
  </Empty>
{:else}
  <div class="home">
    <h1 class="visually-hidden">Duckdle</h1>
    <p class="dateline">
      <span class="date">{dateLabel}</span>
      <span class="next">
        {#if left < 60}{t("home.next_soon")}{:else}<Rich key="home.next_in">{#snippet time()}<span class="time">{countdown}</span>{/snippet}</Rich>{/if}
      </span>
    </p>
    {#if newcomer}
      <p class="intro">{t("home.lede")} <a href="#/aide">{t("nav.help")}</a></p>
    {/if}

    <div class="hero">
      <div class="main">
        <DailyCard {number} mode={dailyMode ? modeName(dailyMode) : ""} {art} rounds={game?.rounds.length || 8} {done} status={dailyStatus} />
      </div>
      <div class="aside">
        {#if free}
          <FreePlay mode={free} {groups} onpick={(m) => (freeId = m.id)} />
        {:else if !meta}
          <div class="free-ghost" aria-hidden="true"></div>
        {/if}
        <div class="streak-box">
          <StreakCard />
        </div>
      </div>
    </div>

    <section class="modes" aria-labelledby="modes-title">
      <div class="modes-head">
        <h2 id="modes-title" class="section-title">{t("modes.title")}</h2>
        <div class="chips" role="tablist" aria-label={t("modes.title")}>
          {#each groups as group (group.key)}
            <button class="chip" class:on={shelf === group.key} type="button" role="tab" aria-selected={shelf === group.key} onclick={() => chooseShelf(group.key)}>
              {group.label}
            </button>
          {/each}
        </div>
      </div>
      {#key shelf}
        <div role="tabpanel">
          <ul class="shelf" use:keepLeft>
            {#each shown as mode, i (mode.id)}
              <li style:--i={i}><ModeTile {mode} onopen={openMode} /></li>
            {/each}
          </ul>
        </div>
      {/key}
    </section>

    <footer class="foot">
      {#if (live.online || 0) > 1 || games}
        <p class="live">
          {#if (live.online || 0) > 1}<span class="dot" aria-hidden="true"></span>{t("live.online", { n: live.online })}{/if}
          {#if (live.online || 0) > 1 && games}<span aria-hidden="true"> · </span>{/if}
          {#if games}{t("live.games_24h", { n: games })}{/if}
        </p>
      {/if}
      {#if meta}<p>{t("home.data_date", { date: formatDate(meta.generated, { day: "numeric", month: "long", year: "numeric" }) })}</p>{/if}
      <p>{t("home.credit")}</p>
      <p><a class="help" href="#/aide">{t("nav.help")}</a></p>
    </footer>
  </div>
{/if}

<ModeSheet bind:open={sheetOpen} mode={sheetMode} {meta} {people} />

<style>
  .home {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: 4px var(--gutter) 0;
  }
  .dateline {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 2px 12px;
    padding-bottom: 8px;
    margin-bottom: 14px;
    border-bottom: 3px solid var(--ink);
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  /* Le compte à rebours garde ses minuscules (« 14 h 20 ») et ne se coupe pas au milieu. */
  .next {
    color: var(--ink-2);
    font-weight: 700;
    letter-spacing: 0;
    text-transform: none;
  }
  .time {
    white-space: nowrap;
  }
  .intro {
    max-width: 62ch;
    margin: -4px 0 14px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .intro a {
    color: var(--ink);
    font-weight: 800;
    white-space: nowrap;
  }
  .free-ghost {
    height: 88px;
    border: var(--frame) solid var(--paper-2);
    border-radius: var(--r-box);
  }
  .hero {
    display: grid;
    gap: 14px;
  }
  .aside {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .streak-box {
    padding: 14px 16px 16px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
  }
  .section-title {
    font-family: var(--f-display);
    font-size: 36px;
    font-weight: 800;
    line-height: 1;
  }
  .modes {
    margin-top: 32px;
  }
  .modes-head {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .chips {
    display: flex;
    gap: 8px;
    margin: 0 calc(-1 * var(--gutter));
    padding: 2px var(--gutter);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .chips::-webkit-scrollbar {
    display: none;
  }
  .chip {
    flex: none;
    height: 40px;
    padding: 0 16px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
    font-weight: 800;
    font-size: 14px;
    white-space: nowrap;
    transition:
      background-color var(--d-state) var(--ease-out),
      color var(--d-state) var(--ease-out);
  }
  .chip.on {
    background: var(--ink);
    color: var(--paper);
  }
  @media (hover: hover) {
    .chip:not(.on):hover {
      background: var(--paper-2);
    }
  }
  .shelf {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(150px, 46%);
    gap: 14px;
    margin: 14px calc(-1 * var(--gutter)) 0;
    padding: 0 var(--gutter) 4px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding: 0 var(--gutter);
    scrollbar-width: none;
  }
  .shelf::-webkit-scrollbar {
    display: none;
  }
  .shelf li {
    scroll-snap-align: start;
    animation: tile-in 360ms calc(var(--i) * 40ms) var(--ease-out) both;
  }
  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 40px;
    padding-top: 14px;
    border-top: var(--line) solid var(--rule);
    color: var(--ink-3);
    font-size: 13px;
    line-height: 1.45;
  }
  .foot a {
    color: var(--ink-2);
    font-weight: 700;
  }
  .help {
    display: inline-block;
    padding: 12px 0;
    margin: -8px 0;
  }
  .live {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 4px;
    color: var(--ink-2);
    font-weight: 700;
  }
  .dot {
    width: 8px;
    height: 8px;
    margin-right: 4px;
    border-radius: 50%;
    background: var(--blue);
    animation: pulse 2s var(--ease-io) infinite;
  }
  /* Très petit téléphone : deux tuiles entières, et la troisième qui dépasse pour inviter à glisser. */
  @media (max-width: 359px) {
    .shelf {
      grid-auto-columns: minmax(124px, 40%);
    }
  }
  @media (min-width: 640px) {
    .shelf {
      grid-auto-columns: minmax(180px, 30%);
    }
    /* Tablette : partie libre et série côte à côte plutôt qu'étirées sur toute la largeur. */
    .aside {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: stretch;
    }
    .aside > :global(*) {
      min-width: 0;
    }
  }
  /* À la souris, une étagère qui défile de côté est difficile à parcourir : la grille, comme sur grand écran. */
  @media (min-width: 640px) and (hover: hover) and (pointer: fine) {
    .shelf {
      grid-auto-flow: row;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      overflow: visible;
      margin-right: 0;
      margin-left: 0;
      padding: 0 0 4px;
    }
  }
  @media (min-width: 900px) {
    .home {
      padding-top: 18px;
    }
    .hero {
      grid-template-columns: minmax(0, 1fr) 360px;
      gap: 24px;
      align-items: stretch;
    }
    .main {
      display: flex;
    }
    .main > :global(*) {
      flex: 1;
    }
    .aside {
      display: flex;
      gap: 24px;
    }
    .streak-box {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .modes {
      margin-top: 48px;
    }
    .modes-head {
      flex-direction: row;
      align-items: center;
      gap: 20px;
    }
    .chips {
      margin: 0;
      padding: 2px;
      flex-wrap: wrap;
    }
    .shelf {
      grid-auto-flow: row;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      margin: 18px 0 0;
      padding: 0;
      overflow: visible;
      gap: 24px 20px;
    }
  }
  @keyframes tile-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .shelf li,
    .dot {
      animation: none;
    }
  }
</style>
