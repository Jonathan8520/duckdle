<script lang="ts">
  // Accueil : la date, le défi du jour, une partie libre, la série, puis tous les modes.
  import DailyCard from "../home/DailyCard.svelte";
  import FreePlay from "../home/FreePlay.svelte";
  import StreakCard from "../home/StreakCard.svelte";
  import ModeTile from "../home/ModeTile.svelte";
  import ModeSheet from "../home/ModeSheet.svelte";
  import Empty from "../ui/Empty.svelte";
  import { loadMeta, loadDaily, allPeople, type Meta, type Daily, type ModeInfo, type People } from "../lib/data.svelte";
  import { groupModes, findMode, modeName } from "../lib/modes";
  import { dailyResult } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { liveStats, live, watchOnline } from "../lib/online.svelte";
  import { savedMode } from "../lib/prefs";
  import { hashString } from "../lib/rng";
  import { daysBetween, secondsUntilMidnight } from "../lib/dates";
  import { t, formatNumber, formatDate, capitalize } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  let daily = $state.raw<Daily | null>(null);
  let people = $state.raw<People>({});
  let failed = $state(false);
  let games = $state<number | null>(null);

  $effect(() => {
    let alive = true;
    Promise.all([loadMeta(), loadDaily().catch(() => null)])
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
  const countdown = $derived(t("common.time_hm", { h: Math.floor(left / 3600), m: String(Math.floor((left % 3600) / 60)).padStart(2, "0") }));

  const groups = $derived.by(() => {
    if (!meta) return [];
    const g = groupModes(meta);
    return [
      { key: "start", label: t("home.group.start"), modes: [...g.selection.slice(0, 1), ...g.universe, ...g.selection.slice(1)] },
      { key: "era", label: t("home.group.era"), modes: g.era },
      { key: "country", label: t("home.group.countries"), modes: g.country },
      { key: "kiosk", label: t("home.group.kiosks"), modes: g.kiosk },
      { key: "other", label: t("home.group.other"), modes: g.production },
    ].filter((group) => group.modes.length);
  });
  let shelf = $state("start");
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
  <Empty title={t("problem.title")} text={t("home.empty")} />
{:else}
  <div class="home">
    <p class="dateline">
      <span class="date">{dateLabel}</span>
      <span class="next">{t("home.next_in", { time: countdown })}</span>
    </p>

    <div class="hero">
      <div class="main">
        <DailyCard {number} mode={dailyMode ? modeName(dailyMode) : ""} {art} rounds={game?.rounds.length || 8} {done} missing={Boolean(daily) && !game} />
      </div>
      <div class="aside">
        {#if free}
          <FreePlay mode={free} {groups} onpick={(m) => (freeId = m.id)} />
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
            <button class="chip" class:on={shelf === group.key} type="button" role="tab" aria-selected={shelf === group.key} onclick={() => (shelf = group.key)}>
              {group.label}
            </button>
          {/each}
        </div>
      </div>
      {#key shelf}
        <div role="tabpanel">
          <ul class="shelf">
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
      <p>{t("home.credit")} <a href="#/aide">{t("nav.help")}</a></p>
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
  .next {
    color: var(--ink-2);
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
    height: 36px;
    padding: 0 14px;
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
  @media (min-width: 640px) {
    .shelf {
      grid-auto-columns: minmax(180px, 30%);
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
