<script lang="ts">
  // Défis précédents : tous les numéros parus, du plus récent au plus ancien, rangés par mois.
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Marks from "../ui/Marks.svelte";
  import Empty from "../ui/Empty.svelte";
  import { loadMeta, loadDaily, type Meta, type Daily } from "../lib/data.svelte";
  import { findMode, modeTitle } from "../lib/modes";
  import { dailyResult, archiveResult } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { daysBetween } from "../lib/dates";
  import { href } from "../lib/router.svelte";
  import { t, formatNumber, formatDate, capitalize, orOffline } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  let daily = $state.raw<Daily | null>(null);
  let failed = $state(false);

  $effect(() => {
    let alive = true;
    Promise.all([loadMeta(), loadDaily()])
      .then(([m, d]) => {
        if (!alive) return;
        meta = m;
        daily = d;
      })
      .catch(() => alive && (failed = true));
    return () => {
      alive = false;
    };
  });

  const months = $derived.by(() => {
    progress.version;
    if (!daily) return [];
    const today = progress.today;
    const days = Object.keys(daily.days)
      .filter((day) => day <= today)
      .sort()
      .reverse();
    const groups: { key: string; label: string; rows: Row[] }[] = [];
    for (const day of days) {
      const game = daily.days[day];
      const mode = findMode(meta, game.mode);
      const own = day === today ? dailyResult(day) : archiveResult(day) || dailyResult(day);
      const row: Row = {
        day,
        today: day === today,
        n: daysBetween(daily.launch, day) + 1,
        mode: mode ? modeTitle(mode) : "",
        own,
        rounds: game.rounds.length,
      };
      const key = day.slice(0, 7);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, label: capitalize(formatDate(`${key}-01`, { month: "long", year: "numeric" })), rows: [] };
        groups.push(group);
      }
      group.rows.push(row);
    }
    return groups;
  });

  interface Row {
    day: string;
    today: boolean;
    n: number;
    mode: string;
    own: ReturnType<typeof dailyResult>;
    rounds: number;
  }
</script>

{#if failed}
  <Empty title={t("problem.title")} text={orOffline(t("daily.not_found"))} />
{:else}
  <div class="page">
    <header class="head">
      <h1 class="title">{t("past.title")}</h1>
      <p class="lede">{t("past.lede")}</p>
    </header>

    {#if daily && months.length === 0}
      <p class="lede">{t("past.first")}</p>
    {/if}

    {#each months as month, m (month.key)}
      <section class="month" aria-labelledby="month-{month.key}" style:--m={m}>
        <h2 class="month-title" id="month-{month.key}">{month.label}</h2>
        <ol class="list">
          {#each month.rows as row (row.day)}
            <li>
              <a class="row" class:today={row.today} class:played={row.own} href={row.today ? href("daily") : href("daily", row.day)}>
                <span class="n display num">{formatNumber(row.n)}</span>
                <span class="date">{capitalize(formatDate(row.day, { weekday: "long", day: "numeric", month: "long" }))}</span>
                <span class="mode">{row.mode}</span>
                {#if row.own}
                  <span class="marks"><Marks marks={row.own.marks} total={row.rounds} size="sm" /></span>
                  <span class="status score num">{formatNumber(row.own.score)} {t("common.pts")}</span>
                {:else if row.today}
                  <span class="status"><span class="play">{t("past.today")}</span></span>
                {:else}
                  <span class="status todo">{t("past.not_played")}</span>
                {/if}
                <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
              </a>
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  </div>
{/if}

<style>
  .page {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    padding-bottom: 14px;
    border-bottom: 3px solid var(--ink);
  }
  .title {
    font-family: var(--f-display);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: 800;
    line-height: 0.95;
  }
  .lede {
    max-width: 52ch;
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .month {
    margin-top: 24px;
    animation: fade-up 360ms calc(min(var(--m), 4) * 50ms) var(--ease-out) both;
  }
  .month-title {
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .list {
    margin-top: 6px;
    border-top: var(--line) solid var(--ink);
  }
  .row {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr) auto 20px;
    grid-template-areas:
      "n date status chev"
      "n mode status chev";
    align-items: center;
    column-gap: 14px;
    min-height: 68px;
    padding: 10px 4px;
    border-bottom: var(--line) solid var(--rule);
    color: var(--ink);
    text-decoration: none;
    transition: background-color var(--d-state) var(--ease-out);
  }
  .row.played {
    grid-template-areas:
      "n date marks chev"
      "n mode status chev";
  }
  @media (hover: hover) {
    .row:hover {
      background: var(--paper-2);
    }
  }
  .row > :global(svg) {
    grid-area: chev;
    color: var(--ink-3);
  }
  .n {
    grid-area: n;
    font-size: 34px;
    line-height: 1;
    text-align: right;
  }
  .today .n {
    color: var(--ink);
    text-decoration: underline 4px var(--yellow);
    text-underline-offset: 4px;
  }
  .date {
    grid-area: date;
    align-self: end;
    min-width: 0;
    font-weight: 800;
    font-size: 16px;
  }
  .mode {
    grid-area: mode;
    align-self: start;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ink-2);
    font-size: 14px;
  }
  .marks {
    grid-area: marks;
    justify-self: end;
    align-self: end;
  }
  .status {
    grid-area: status;
    justify-self: end;
  }
  .played .status {
    align-self: start;
  }
  .score {
    font-weight: 800;
    font-size: 14px;
  }
  .play {
    display: inline-block;
    padding: 5px 10px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--yellow);
    color: var(--on-yellow);
    font-weight: 800;
    font-size: 13px;
    white-space: nowrap;
  }
  .todo {
    color: var(--ink-3);
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
  }
  /* Téléphone : la date garde toute la largeur, les cases passent sous le mode. */
  @media (max-width: 520px) {
    .row,
    .row.played {
      grid-template-columns: 44px minmax(0, 1fr) auto;
      grid-template-areas:
        "n date status"
        "n mode status";
      column-gap: 12px;
    }
    .row.played {
      grid-template-areas:
        "n date status"
        "n mode status"
        "n marks marks";
    }
    .played .status {
      align-self: center;
    }
    .marks {
      justify-self: start;
      margin-top: 6px;
    }
    .row > :global(svg) {
      display: none;
    }
    .n {
      font-size: 28px;
    }
  }
  /* Grand écran : chaque mois en grille de cases, lues ligne à ligne du plus récent au plus
     ancien. Dans chaque case : la date, le mode, puis le résultat. */
  @media (min-width: 760px) {
    .month {
      margin-top: 32px;
    }
    .list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 32px;
    }
    .list > li {
      display: grid;
    }
    .row,
    .row.played {
      grid-template-columns: 56px minmax(0, 1fr) auto;
      grid-template-areas:
        "n date date"
        "n mode mode"
        "n status status";
      align-content: start;
      padding: 12px 8px 12px 4px;
    }
    .row.played {
      grid-template-areas:
        "n date date"
        "n mode mode"
        "n marks status";
    }
    .row > :global(svg) {
      display: none;
    }
    .marks,
    .status,
    .played .status {
      align-self: center;
      margin-top: 6px;
    }
    .marks,
    .status:not(.score) {
      justify-self: start;
    }
  }
  @media (min-width: 1100px) {
    .list {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @keyframes fade-up {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .month {
      animation: none;
    }
  }
</style>
