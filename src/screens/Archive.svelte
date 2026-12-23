<script lang="ts">
  // Éditions précédentes : tous les numéros parus, du plus récent au plus ancien, rangés par mois.
  // Une édition commencée montre sa planche, avec les encres déjà passées.
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Marks from "../ui/Marks.svelte";
  import Poster from "../ui/Poster.svelte";
  import Empty from "../ui/Empty.svelte";
  import Button from "../ui/Button.svelte";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import { loadMeta, loadDaily, type Meta, type Daily } from "../lib/data.svelte";
  import { modeNameById } from "../lib/modes";
  import { dailyResult, archiveResult, shownMarks } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { daysBetween } from "../lib/dates";
  import { hasEdition, inkCount, inksOf, loadEdition, type Ink } from "../lib/edition";
  import { href } from "../lib/router.svelte";
  import { t, formatNumber, formatDate, capitalize, orOffline } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  let daily = $state.raw<Daily | null>(null);
  let failed = $state(false);
  let attempt = $state(0);

  $effect(() => {
    attempt;
    let alive = true;
    failed = false;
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
      // Le résultat officiel (joué le jour même) passe avant une partie rejouée ensuite.
      const official = dailyResult(day);
      const replay = day === today || official ? null : archiveResult(day);
      const own = official || replay;
      const row: Row = {
        day,
        today: day === today,
        n: daysBetween(daily.launch, day) + 1,
        mode: modeNameById(meta, game.mode),
        own,
        marks: own ? shownMarks(own) : [],
        replay: Boolean(replay),
        rounds: game.rounds.length,
        inks: hasEdition(day) ? inksOf(day) : null,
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
    marks: ReturnType<typeof shownMarks>;
    replay: boolean;
    rounds: number;
    // Édition à quatre jeux : les encres déjà passées. null : seulement le grand défi.
    inks: Record<Ink, boolean> | null;
  }

  const link = (row: Row): string => (row.today ? "#/" : href(row.inks ? "edition" : "daily", row.day));
</script>

{#if failed}
  <Empty title={t("problem.title")} text={orOffline(t("problem.network"))}>
    <Button variant="ink" icon={RotateCcw} onclick={() => (attempt += 1)}>{t("game.retry")}</Button>
  </Empty>
{:else}
  <div class="page">
    <header class="head">
      <h1 class="title">{t("past.title")}</h1>
      <p class="lede">{t("past.lede")}</p>
    </header>

    {#if !daily}
      <ol class="list ghost" aria-hidden="true">
        {#each { length: 6 } as _, i (i)}
          <li><span class="row"><span class="n bone"></span><span class="date bone"></span><span class="mode bone"></span></span></li>
        {/each}
      </ol>
    {/if}

    {#each months as month, m (month.key)}
      <section class="month" aria-labelledby="month-{month.key}" style:--m={m}>
        <h2 class="month-title" id="month-{month.key}">{month.label}</h2>
        <ol class="list">
          {#each month.rows as row (row.day)}
            <li>
              <a class="row" class:today={row.today} class:played={row.own} class:edition={row.inks} href={link(row)}>
                <span class="n display num">{formatNumber(row.n)}</span>
                <span class="date">{capitalize(formatDate(row.day, { weekday: "long", day: "numeric", month: "long" }))}</span>
                <span class="mode">{row.inks ? t("past.games") : row.mode}</span>
                {#if row.inks}
                  {@const count = inkCount(row.inks)}
                  {#if count > 0}
                    {#await loadEdition(row.day) then edition}
                      {#if edition}<span class="mini"><Poster image={edition.poster[3]} inks={row.inks} /></span>{/if}
                    {:catch}<!-- la ligne se lit sans sa planche -->{/await}
                  {/if}
                  <span class="status">
                    {#if row.today && count === 0}<span class="play">{t("past.today")}</span>
                    {:else}<span class="inks" role="img" aria-label={t("past.inks", { n: count })}>{#each ["y", "c", "m", "k"] as const as ink (ink)}<i class={ink} class:on={row.inks[ink]}></i>{/each}</span>{/if}
                  </span>
                {:else if row.own}
                  <span class="status result">
                    <Marks marks={row.marks} total={row.rounds} size="sm" />
                    <span class="score num">{formatNumber(row.own.score)} {t("common.pts")}{#if row.replay}<span class="replay"> · {t("past.replayed")}</span>{/if}</span>
                  </span>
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
    grid-template-columns: 56px minmax(0, 1fr) auto auto 20px;
    grid-template-areas:
      "n date status mini chev"
      "n mode status mini chev";
    align-items: center;
    column-gap: 14px;
    min-height: 68px;
    padding: 10px 4px;
    border-bottom: var(--line) solid var(--rule);
    color: var(--ink);
    text-decoration: none;
    transition: background-color var(--d-state) var(--ease-out);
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
  /* Ni la date ni le mode ne se coupent au milieu d'un mot ; le mode passe à la ligne s'il le faut. */
  .date {
    grid-area: date;
    align-self: end;
    min-width: 0;
    font-weight: 800;
    font-size: 16px;
    overflow-wrap: normal;
  }
  .mode {
    grid-area: mode;
    align-self: start;
    min-width: 0;
    color: var(--ink-2);
    font-size: 14px;
    overflow-wrap: normal;
  }
  .status {
    grid-area: status;
    justify-self: end;
  }
  .result {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
  }
  .score {
    font-weight: 800;
    font-size: 14px;
    white-space: nowrap;
  }
  .replay {
    color: var(--ink-3);
    font-weight: 700;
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
  .inks {
    display: flex;
    gap: 5px;
  }
  .inks i {
    width: 16px;
    height: 16px;
    border: 2px solid var(--ink-3);
    border-radius: 50%;
  }
  .inks .on {
    border-color: var(--ink);
  }
  .y.on {
    background: var(--print-y);
  }
  .c.on {
    background: var(--print-c);
  }
  .m.on {
    background: var(--print-m);
  }
  .k.on {
    background: var(--print-k);
  }
  /* La planche d'une édition commencée prend la place de droite, sur toute la hauteur. */
  .mini {
    grid-area: mini;
    align-self: center;
    width: 58px;
    aspect-ratio: 0.72;
    border: var(--line) solid var(--ink);
    border-radius: 3px;
    overflow: hidden;
  }
  .mini :global(.marks) {
    display: none;
  }
  .todo {
    color: var(--ink-3);
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
  }
  /* Téléphone : la date et le mode gardent toute la largeur ; le résultat (ou « à jouer »)
     passe sur sa propre ligne, dessous. */
  @media (max-width: 560px) {
    .row {
      grid-template-columns: 44px minmax(0, 1fr) auto;
      grid-template-areas:
        "n date mini"
        "n mode mini"
        "n status mini";
      column-gap: 12px;
      row-gap: 2px;
    }
    .status {
      justify-self: start;
      margin-top: 6px;
    }
    .result {
      flex-direction: row;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 12px;
    }
    .row > :global(svg) {
      display: none;
    }
    .n {
      align-self: start;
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
    .row {
      grid-template-columns: 56px minmax(0, 1fr) auto;
      grid-template-areas:
        "n date mini"
        "n mode mini"
        "n status mini";
      align-content: start;
      padding: 12px 8px 12px 4px;
    }
    .row > :global(svg) {
      display: none;
    }
    .status {
      justify-self: start;
      margin-top: 6px;
    }
    .result {
      flex-direction: row;
      align-items: center;
      gap: 12px;
    }
  }
  @media (min-width: 1100px) {
    .list {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .ghost .row {
    pointer-events: none;
  }
  .bone {
    display: block;
    height: 14px;
    border-radius: 4px;
    background: var(--paper-2);
    animation: breathe 1.4s var(--ease-io) infinite;
  }
  .ghost .n {
    width: 36px;
    height: 28px;
    justify-self: end;
  }
  .ghost .date {
    width: 60%;
    height: 16px;
  }
  .ghost .mode {
    width: 40%;
    margin-top: 6px;
  }
  /* Téléphone couché : un titre plus petit, sans chapeau, pour voir la liste tout de suite. */
  @media (max-height: 500px) {
    .title {
      font-size: 40px;
    }
    .head .lede {
      display: none;
    }
  }
  @keyframes breathe {
    50% {
      opacity: 0.5;
    }
  }
  @keyframes fade-up {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .month,
    .bone {
      animation: none;
    }
  }
</style>
