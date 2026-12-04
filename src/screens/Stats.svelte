<script lang="ts">
  // Mes statistiques : les chiffres clés, les défis du jour, chaque mode et son prochain
  // palier, les dessinateurs que l'on reconnaît le mieux et ceux qui piègent.
  import Award from "@lucide/svelte/icons/award";
  import CircleUser from "@lucide/svelte/icons/circle-user-round";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Histogram from "../ui/Histogram.svelte";
  import Avatar from "../ui/Avatar.svelte";
  import Button from "../ui/Button.svelte";
  import { loadMeta, allPeople, type Meta, type People } from "../lib/data.svelte";
  import { currentMode, modeNameById } from "../lib/modes";
  import { getState, medalFor, nextMedal, bestStreak, type ModeStats } from "../lib/store";
  import { progress, streak } from "../lib/progress.svelte";
  import { session, accountsOpen } from "../lib/online.svelte";
  import { previousDay } from "../lib/dates";
  import { href } from "../lib/router.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  let people = $state.raw<People>({});
  // L'invitation à créer un compte n'a de sens que si les comptes sont ouverts.
  let open = $state(false);
  $effect(() => {
    let alive = true;
    loadMeta()
      .then((m) => alive && (meta = m))
      .catch(() => {});
    allPeople()
      .then((p) => alive && (people = p))
      .catch(() => {});
    accountsOpen().then((value) => alive && (open = value));
    return () => {
      alive = false;
    };
  });

  const saved = $derived.by(() => {
    progress.version;
    return getState();
  });
  const totals = $derived(
    Object.values(saved.modes).reduce(
      (acc, m) => ({ played: acc.played + m.played, correct: acc.correct + m.correct, rounds: acc.rounds + m.rounds }),
      { played: 0, correct: 0, rounds: 0 },
    ),
  );
  const current = $derived(streak());
  const best = $derived.by(() => {
    progress.version;
    return Math.max(current, bestStreak(previousDay));
  });

  const daily = $derived.by(() => {
    const days = Object.keys(saved.daily).filter((day) => Array.isArray(saved.daily[day]?.marks));
    if (!days.length) return null;
    const found = (day: string) => saved.daily[day].marks.filter((m) => m === "ok" || m === "fast").length;
    const spread = Array.from({ length: 9 }, (_, k) => days.filter((day) => found(day) === k).length);
    const average = Math.round(days.reduce((sum, day) => sum + (saved.daily[day].score || 0), 0) / days.length);
    const today = saved.daily[progress.today] ? found(progress.today) : null;
    return { played: days.length, spread, average, today };
  });

  // Tous les modes joués, y compris ceux qui ne sont plus proposés : leurs parties comptent
  // dans les totaux du haut, elles doivent aussi apparaître ici.
  const modes = $derived.by(() => {
    if (!meta) return [];
    // Un mode renommé depuis (ancien identifiant) rejoint le mode qui l'a remplacé.
    const merged = new Map<string, { retired: boolean; st: ModeStats }>();
    for (const [id, st] of Object.entries(saved.modes)) {
      if (!st.played) continue;
      const now = currentMode(meta, id);
      const key = now?.id ?? id;
      const row = merged.get(key);
      if (row) {
        const a = row.st;
        row.st = { played: a.played + st.played, best: Math.max(a.best, st.best), total: a.total + st.total, correct: a.correct + st.correct, rounds: a.rounds + st.rounds, fast: a.fast + st.fast };
      } else merged.set(key, { retired: !now, st: { ...st } });
    }
    return [...merged]
      .map(([id, { retired, st }]) => {
        const medal = medalFor(st.correct);
        const next = nextMedal(st.correct);
        return { id, name: modeNameById(meta, id) || id, retired, st, medal, next, progress: next ? Math.min(1, st.correct / next.need) : 1 };
      })
      .sort((a, b) => Number(a.retired) - Number(b.retired) || b.st.played - a.st.played);
  });

  const eye = $derived.by(() => {
    // Un dessinateur sorti du jeu depuis (plus de nom connu) n'apparaît plus dans les listes.
    const known = (code: string) => Object.keys(people).length === 0 || Boolean(people[code]);
    // Classement prudent : 4 sur 4 ne passe pas devant 29 sur 30.
    const ranked = Object.entries(saved.artists)
      .filter(([code, a]) => a.seen >= 3 && known(code))
      .map(([code, a]) => ({ code, rate: a.right / a.seen, score: (a.right + 1) / (a.seen + 2), seen: a.seen }))
      .sort((a, b) => b.score - a.score || b.seen - a.seen);
    if (ranked.length < 3) return null;
    // Seuils fixes : on ne « piège » pas à 75 %, on n'est pas « reconnu » à 40 %.
    const top = ranked.filter((e) => e.rate >= 0.6).slice(0, 5);
    const worst = ranked
      .filter((e) => e.rate < 0.5)
      .reverse()
      .slice(0, 5);
    if (!top.length && !worst.length) return null;
    return { top, worst };
  });

  const percent = (n: number) => t("stats.percent", { n: Math.round(n) });
  const pitch = $derived(!session.user && open && totals.played > 0);
</script>

<div class="page">
  <header class="head">
    <div>
      <h1 class="title">{t("stats.title")}</h1>
      {#if !pitch}<p class="lede">{t("stats.private")}</p>{/if}
    </div>
    {#if pitch}
      <a class="account" href={href("profile")}>
        <CircleUser size={22} strokeWidth={2.2} aria-hidden="true" />
        <span>{t("account.pitch_short")}</span>
        <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
      </a>
    {/if}
  </header>

  {#if totals.played === 0 && !daily}
    <div class="empty">
      <p>{t("stats.empty")}</p>
      <Button variant="primary" href="#/">{t("common.play")}</Button>
    </div>
  {:else}
    <dl class="figures">
      <div><dt>{t("stats.games", { n: totals.played })}</dt><dd class="display num">{formatNumber(totals.played)}</dd></div>
      <div><dt>{t("stats.found_rate")}</dt><dd class="display num">{percent((100 * totals.correct) / Math.max(1, totals.rounds))}</dd></div>
      <div><dt>{t("stats.streak", { n: current })}</dt><dd class="display num">{formatNumber(current)}</dd></div>
      <div><dt>{t("stats.best_streak")}</dt><dd class="display num">{formatNumber(best)}</dd></div>
    </dl>

    <div class="board" class:three={Boolean(daily) && modes.length > 0}>
      {#if daily}
        <section class="block" aria-labelledby="daily-stats">
          <h2 id="daily-stats" class="section-title">{t("stats.daily_title")}</h2>
          <dl class="figures small">
            <div><dt>{t("stats.daily_played", { n: daily.played })}</dt><dd class="display num">{formatNumber(daily.played)}</dd></div>
            <div><dt>{t("stats.daily_average")}</dt><dd class="display num">{formatNumber(daily.average)}</dd></div>
          </dl>
          {#if daily.played >= 3}
            <Histogram values={daily.spread} mine={daily.today} caption={t("stats.daily_chart")} describe={(k, n) => t("stats.hist_item", { k, n })} mineNote={t("stats.hist_today")} />
          {/if}
        </section>
      {/if}

      {#if modes.length}
        <section class="block" aria-labelledby="mode-stats">
          <h2 id="mode-stats" class="section-title">{t("stats.by_mode")}</h2>
          <ul class="modes">
            {#each modes as row (row.id)}
              <li class="mode" class:retired={row.retired}>
                <div class="mode-head">
                  <span class="mode-name">
                    {#if row.medal}<span class="medal {row.medal.id}" role="img" aria-label={t(`medal.${row.medal.id}`)} title={t(`medal.${row.medal.id}`)}><Award size={16} strokeWidth={2.4} aria-hidden="true" /></span>{:else}<span class="medal none" aria-hidden="true"></span>{/if}
                    {row.name}
                  </span>
                  <span class="record num">{t("stats.record", { n: formatNumber(row.st.best) })}</span>
                </div>
                <!-- La barre et la phrase au-dessus disent la même chose : où en est la prochaine médaille. -->
                <p class="goal num">{row.next ? t("stats.goal", { medal: t(`medal.${row.next.id}`), n: formatNumber(row.st.correct), need: formatNumber(row.next.need) }) : t("stats.all_medals")}</p>
                <span class="meter" aria-hidden="true"><span style:--p={row.progress}></span></span>
                <p class="note">
                  {t("stats.found", { n: row.st.correct, total: row.st.rounds })}{#if row.retired}{" · "}{t("stats.retired")}{/if}
                </p>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if eye}
        <section class="block eye" aria-label={t(eye.top.length ? "stats.best" : "stats.worst")}>
          <div class="lists">
            {#if eye.top.length}
              <div>
                <h2 class="section-title">{t("stats.best")}</h2>
                <ul class="people">
                  {#each eye.top as e (e.code)}
                    <li><Avatar artist={people[e.code]} size={34} /><span class="who">{people[e.code]?.name || e.code}</span><b class="num good">{percent(e.rate * 100)}</b></li>
                  {/each}
                </ul>
              </div>
            {/if}
            {#if eye.worst.length}
              <div>
                <h2 class="section-title">{t("stats.worst")}</h2>
                <ul class="people">
                  {#each eye.worst as e (e.code)}
                    <li><Avatar artist={people[e.code]} size={34} /><span class="who">{people[e.code]?.name || e.code}</span><b class="num">{percent(e.rate * 100)}</b></li>
                  {/each}
                </ul>
              </div>
            {/if}
          </div>
        </section>
      {:else}
        <p class="block hint">{t("stats.eye_hint")}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .page {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px 40px;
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
    max-width: 56ch;
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.4;
  }
  .account {
    display: flex;
    flex: 1 1 100%;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    color: var(--ink);
    font-weight: 700;
    font-size: 15px;
    text-decoration: none;
    transition: background-color var(--d-state) var(--ease-out);
  }
  .account > :global(svg) {
    flex: none;
  }
  .account > span {
    flex: 1;
  }
  @media (hover: hover) {
    .account:hover {
      background: var(--paper-2);
    }
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
    margin-top: 24px;
    color: var(--ink-2);
    font-size: 17px;
  }
  .figures {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 20px;
    border-top: var(--line) solid var(--ink);
  }
  .figures > div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: 2px;
    padding: 12px 0;
    border-bottom: var(--line) solid var(--rule);
  }
  .figures > div:nth-child(odd) {
    padding-right: 12px;
    border-right: var(--line) solid var(--rule);
  }
  .figures > div:nth-child(even) {
    padding-left: 16px;
  }
  dd {
    font-size: 48px;
    line-height: 0.95;
  }
  dt {
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 700;
  }
  .small dd {
    font-size: 36px;
  }
  @media (min-width: 720px) {
    .figures:not(.small) {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .figures:not(.small) > div {
      padding: 14px 16px;
      border-right: var(--line) solid var(--rule);
    }
    .figures:not(.small) > div:first-child {
      padding-left: 0;
    }
    .figures:not(.small) > div:last-child {
      border-right: 0;
    }
  }
  /* Grand écran : les blocs côte à côte plutôt qu'à la suite. */
  .board {
    display: grid;
    gap: 36px 48px;
    margin-top: 36px;
  }
  .block {
    min-width: 0;
  }
  @media (min-width: 760px) {
    .head {
      flex-wrap: nowrap;
    }
    .account {
      flex: 0 1 380px;
    }
    .board {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .board.three > :last-child {
      grid-column: 1 / -1;
    }
  }
  @media (min-width: 1100px) {
    .board.three {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .board.three > :last-child {
      grid-column: auto;
    }
  }
  .section-title {
    font-family: var(--f-display);
    font-size: 30px;
    font-weight: 800;
    line-height: 1;
  }
  .block > :global(figure) {
    margin-top: 20px;
  }
  .modes {
    display: flex;
    flex-direction: column;
    margin-top: 12px;
    border-top: var(--line) solid var(--ink);
  }
  .mode {
    padding: 14px 0;
    border-bottom: var(--line) solid var(--rule);
  }
  .mode-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .mode-name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 800;
    font-size: 16px;
  }
  .record {
    color: var(--ink-2);
    font-weight: 700;
    font-size: 14px;
    white-space: nowrap;
  }
  .medal {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: var(--line) solid var(--ink);
    border-radius: 50%;
  }
  .medal.none {
    border: var(--line) dashed var(--ink-3);
  }
  .medal.or {
    background: #e8b923;
    color: #16130e;
  }
  .medal.argent {
    background: #c9c9c4;
    color: #16130e;
  }
  .medal.bronze {
    background: #c98a4b;
    color: #16130e;
  }
  .goal {
    margin-top: 8px;
    font-size: 14px;
    font-weight: 700;
  }
  .retired .mode-name {
    color: var(--ink-2);
  }
  .meter {
    display: block;
    height: 8px;
    margin-top: 6px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--paper-2);
    overflow: hidden;
  }
  .meter span {
    display: block;
    height: 100%;
    background: var(--blue);
    transform: scaleX(var(--p));
    transform-origin: left;
    animation: fill 700ms var(--ease-out) both;
  }
  .note {
    margin-top: 6px;
    color: var(--ink-2);
    font-size: 14px;
  }
  /* Les deux listes de dessinateurs côte à côte dès que leur bloc est assez large. */
  .eye {
    container-type: inline-size;
  }
  .lists {
    display: grid;
    gap: 28px;
  }
  /* Même écart que les colonnes du dessus, pour que les bords s'alignent. */
  @container (min-width: 560px) {
    .lists {
      grid-template-columns: 1fr 1fr;
      gap: 28px 48px;
    }
  }
  .people {
    margin-top: 12px;
    border-top: var(--line) solid var(--ink);
  }
  .people li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    border-bottom: var(--line) solid var(--rule);
  }
  .who {
    flex: 1;
    min-width: 0;
    font-weight: 700;
  }
  .people b {
    font-family: var(--f-display);
    font-size: 22px;
    font-weight: 800;
  }
  .people b.good {
    color: var(--blue);
  }
  .hint {
    color: var(--ink-2);
  }
  @keyframes fill {
    from {
      transform: scaleX(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .meter span {
      animation: none;
    }
  }
</style>
