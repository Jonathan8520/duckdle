<script lang="ts" module>
  import type { Item } from "../lib/data.svelte";
  import type { Mark } from "../lib/store";

  // Une case de la partie, telle que la fin la raconte.
  export interface Row {
    item: Item;
    guess: string | null;
    correct: boolean;
    timeout: boolean;
    skipped: boolean;
    // Points de la case (null : inconnus, défi joué sur une ancienne version).
    points: number | null;
    mark: Mark;
  }
</script>

<script lang="ts">
  // Fin de partie (ou défi du jour déjà joué) : le score, les cases une à une, et la suite.
  import Share2 from "@lucide/svelte/icons/share-2";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Swords from "@lucide/svelte/icons/swords";
  import Play from "@lucide/svelte/icons/play";
  import Timer from "@lucide/svelte/icons/timer";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Trophy from "@lucide/svelte/icons/trophy";
  import Button from "../ui/Button.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import Marks from "../ui/Marks.svelte";
  import PrintStrip from "../ui/PrintStrip.svelte";
  import Histogram from "../ui/Histogram.svelte";
  import type { GameSetup } from "../lib/setup";
  import type { People } from "../lib/data.svelte";
  import { storyTitle } from "../lib/data.svelte";
  import { dailyStats, panelShare, type PanelStat, type DailyStats } from "../lib/online.svelte";
  import { challengeLink, siteBase } from "../lib/challenge";
  import { pageSlide } from "../lib/slides";
  import { openGallery, shareOrCopy, toast, reducedMotion } from "../lib/ui.svelte";
  import { secondsUntilMidnight } from "../lib/dates";
  import { t, formatNumber, formatDate, quote } from "../lib/i18n.svelte";
  import { href } from "../lib/router.svelte";
  import { progress } from "../lib/progress.svelte";
  import { hasEdition, nextGame, shareText } from "../lib/edition";

  interface Props {
    setup: Pick<GameSetup, "kind" | "modeId" | "day" | "number" | "target" | "zen" | "artists" | "rounds">;
    people: People;
    // Nom du mode, dans la langue du moment.
    mode: string;
    score: number;
    rows: Row[];
    total: number;
    // Défi du jour déjà joué (on y revient) ; partial : interrompu.
    already?: boolean;
    partial?: boolean;
    // Meilleur score précédent dans ce mode (0 : première partie).
    best?: number;
    // La partie a été envoyée (les statistiques du jour l'incluent ensuite).
    sent?: Promise<unknown> | null;
    crowd?: Promise<Map<string, PanelStat>> | null;
    // Partie de révision (points faibles du joueur).
    review?: boolean;
  }
  let { setup, people, mode, score, rows, total, already = false, partial = false, best = 0, sent = null, crowd = null, review = false }: Props = $props();

  const correct = $derived(rows.filter((r) => r.correct).length);
  const daily = $derived(setup.kind === "daily" || setup.kind === "archive");
  // Partie classique d'un mode (ni entraînement, ni révision) : record et défi à un ami.
  const plain = $derived(setup.kind === "mode" && !setup.zen && !review);
  const record = $derived(plain && !already && best > 0 && score > best);

  // Le grand défi fait partie d'une édition à quatre jeux : il a son encre, et une suite.
  const edition = $derived(daily && !partial && setup.day && hasEdition(setup.day) ? setup.day : null);
  const following = $derived(edition ? nextGame(edition) : null);

  const kicker = $derived.by(() => {
    if (setup.zen) return t("end.kicker.practice", { mode });
    if (review) return t("game.kicker.review", { mode });
    if (setup.kind === "daily") return t("end.kicker.daily", { n: setup.number ?? "", mode });
    if (setup.kind === "archive") return t("end.kicker.archive", { n: setup.number ?? "", date: formatDate(setup.day || "", { day: "numeric", month: "long" }), mode });
    if (setup.kind === "challenge") return t("end.kicker.challenge", { mode });
    return mode;
  });
  // Le mode entre parenthèses passe à la ligne d'un bloc plutôt que coupé en deux.
  const kickerParts = $derived(kicker.match(/^(.+?)\s+(\(.+)$/)?.slice(1) ?? [kicker]);

  const verdict = $derived.by(() => {
    if (already) return partial ? t("daily.interrupted_long") : t("daily.already");
    if (correct === total) return t("end.verdict.perfect");
    if (correct >= total - 2) return t("end.verdict.great");
    if (correct >= total / 2) return t("end.verdict.good");
    if (correct >= 2) return t("end.verdict.ok");
    // Déjà en Débutant : le conseil mène à l'atelier plutôt qu'au mode où l'on est.
    return setup.modeId === "debutant" ? t("end.verdict.hard_beginner") : t("end.verdict.hard");
  });

  const challengeNote = $derived.by(() => {
    if (setup.kind !== "challenge" || setup.target === undefined) return "";
    const diff = score - setup.target;
    const target = t("common.points", { n: setup.target });
    if (diff > 0) return t("end.challenge.won", { diff: t("common.points", { n: diff }), target });
    if (diff === 0) return t("end.challenge.tie", { target });
    return t("end.challenge.lost", { target, diff: t("common.points", { n: -diff }) });
  });

  // Le score monte jusqu'à sa valeur.
  let shown = $state(0);
  $effect(() => {
    const target = setup.zen ? correct : score;
    if (already || reducedMotion() || target === 0) {
      shown = target;
      return;
    }
    const start = performance.now();
    const duration = setup.zen ? 500 : 1100;
    let frame = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - start) / duration);
      shown = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  });

  // Prochain défi : compte à rebours (défi du jour, juste fini ou déjà joué).
  const nextDaily = $derived(setup.kind === "daily");
  let left = $state(secondsUntilMidnight());
  $effect(() => {
    if (!nextDaily) return;
    const timer = setInterval(() => (left = secondsUntilMidnight()), 15_000);
    return () => clearInterval(timer);
  });
  const countdown = $derived(t("common.time_hm", { h: Math.floor(left / 3600), m: String(Math.floor((left % 3600) / 60)).padStart(2, "0") }));

  // Part des joueurs qui ont trouvé chaque case, et résultats du jour.
  let shares = $state.raw<Map<string, number>>(new Map());
  let stats = $state.raw<DailyStats | null>(null);
  $effect(() => {
    let alive = true;
    Promise.resolve(crowd).then((map) => {
      if (!alive || !map) return;
      const next = new Map<string, number>();
      for (const row of rows) {
        const value = row.skipped ? null : panelShare(map.get(row.item.id));
        if (value !== null) next.set(row.item.id, value);
      }
      shares = next;
    });
    if (daily && setup.day && !partial) {
      Promise.resolve(sent)
        .then(() => dailyStats(setup.day!, score))
        .then((value) => {
          if (alive && value?.players) stats = value;
        });
    }
    return () => {
      alive = false;
    };
  });

  function answerLine(row: Row): string {
    if (row.skipped) return t("end.skipped");
    if (row.correct) return "";
    if (row.timeout) return t("end.timeout");
    const name = row.guess ? people[row.guess]?.name || row.guess : null;
    // « Ta réponse : X » (et non « tu as répondu X », qu'on lit comme répondre à quelqu'un).
    return name ? t("end.answered", { name }) : t("game.wrong");
  }

  function open(index: number): void {
    const slides = rows.map((row) => {
      const note = row.correct ? (row.points && !setup.zen ? `${t("game.right")}, +${formatNumber(row.points)}` : t("game.right")) : answerLine(row);
      return pageSlide(row.item, people, { note, tone: row.correct ? "good" : "bad" });
    });
    openGallery(slides, index);
  }

  async function report(outcome: "shared" | "copied" | "failed" | "cancelled"): Promise<void> {
    if (outcome === "copied") toast(t("common.copied"), { tone: "good" });
    else if (outcome === "failed") toast(t("common.share_failed"), { tone: "bad" });
  }

  // Défi du jour : lien vers le défi du jour ; défi passé : lien vers ce jour-là.
  function shareDaily(): void {
    if (edition) {
      shareOrCopy(shareText(edition, setup.number ?? 0), siteBase()).then(report);
      return;
    }
    const archive = setup.kind === "archive" && setup.day;
    const head = !setup.number
      ? "Duckdle"
      : archive
        ? t("share.archive_head", { n: setup.number, date: formatDate(setup.day || "", { day: "numeric", month: "long" }) })
        : t("share.daily_head", { n: setup.number });
    const marks = rows.map((r) => (r.correct ? "■" : r.skipped ? "▫" : "□")).join("");
    const text = `${head}\n${t("share.line", { mode, points: t("common.points", { n: score }) })}\n${marks}`;
    shareOrCopy(text, `${siteBase()}${archive ? href("daily", setup.day || "") : "#/jour"}`).then(report);
  }

  // Après le défi d'un ami : lui dire son score (ses cases, il les connaît déjà).
  function sendScore(): void {
    shareOrCopy(t("share.challenge_reply", { points: t("common.points", { n: score }), mode }), siteBase()).then(report);
  }

  function challengeFriend(): void {
    const text = t("share.challenge", { points: t("common.points", { n: score }), mode });
    shareOrCopy(text, challengeLink({ modeId: setup.modeId, artists: setup.artists, rounds: setup.rounds, day: setup.day }, score)).then(report);
  }

  const replayHref = $derived(setup.kind === "mode" ? href(setup.zen ? "practice" : review ? "review" : "play", setup.modeId) : null);
</script>

<article class="end">
  <div class="sheet">
    <header class="head">
      <p class="kicker">{kickerParts[0]}{#if kickerParts[1]}{" "}<span class="unit">{kickerParts[1]}</span>{/if}</p>
      <p class="score display num" aria-label={setup.zen ? t("end.count", { correct, total }) : t("common.points", { n: score })}>
        {#if setup.zen}
          {shown}<small>/{total}</small>
        {:else}
          {formatNumber(shown)}<small>{t("common.pts")}</small>
        {/if}
      </p>
      <div class="marks"><Marks marks={rows.map((r) => (r.skipped ? "skip" : r.mark))} {total} size="lg" stamp={!already} /></div>
      <p class="verdict">
        {#if !setup.zen && !already}<strong>{t("end.count", { correct, total })}</strong>{/if}
        {verdict}
      </p>
      {#if record}
        <p class="record"><Trophy size={16} strokeWidth={2.4} aria-hidden="true" />{t("end.record")}</p>
      {:else if plain && best > 0}
        <p class="best">{t("home.record", { n: formatNumber(Math.max(best, score)) })}</p>
      {/if}
      {#if challengeNote}<p class="challenge">{challengeNote}</p>{/if}
      {#if nextDaily}
        <p class="next-daily"><Timer size={16} strokeWidth={2.4} aria-hidden="true" />{t("home.next_in", { time: countdown })}</p>
      {/if}
    </header>

    {#if edition}<div class="print"><PrintStrip day={edition} ink="k" fresh={!already} /></div>{/if}

    <div class="actions">
      {#if edition}
        {#if following}<Button variant="primary" size="lg" iconAfter={ArrowRight} href={href(following, edition === progress.today ? "" : edition)}>{t(`mini.${following}.name`)}</Button>{/if}
        <Button variant={following ? "outline" : "primary"} size="lg" icon={Share2} onclick={shareDaily}>{t("edition.share")}</Button>
      {:else if daily}
        <Button variant="primary" size="lg" icon={Share2} onclick={shareDaily}>{t("end.share")}</Button>
        <Button variant="outline" size="lg" icon={CalendarDays} href={href("archive")}>{t("past.title")}</Button>
      {:else if setup.zen || review}
        <Button variant="primary" size="lg" icon={RotateCcw} href={replayHref || "#/"}>{t("end.replay")}</Button>
        <Button variant="outline" size="lg" icon={Timer} href={href("play", setup.modeId)}>{review ? t("end.play_normal") : t("end.play_for_real")}</Button>
      {:else if setup.kind === "challenge"}
        <Button variant="primary" size="lg" icon={Play} href={href("play", setup.modeId)}>{t("end.play_mode")}</Button>
        <Button variant="outline" size="lg" icon={Share2} onclick={sendScore}>{t("end.send_score")}</Button>
      {:else}
        <Button variant="primary" size="lg" icon={RotateCcw} href={replayHref || "#/"}>{t("end.replay")}</Button>
        <Button variant="outline" size="lg" icon={Swords} onclick={challengeFriend}>{t("end.challenge_friend")}</Button>
      {/if}
    </div>

    {#if stats}
      <section class="crowd" aria-labelledby="crowd-title">
        <h2 id="crowd-title" class="section-title">{t("end.crowd.title")}</h2>
        <p class="crowd-line">
          {#if setup.kind === "daily" && stats.players === 1}
            {t("end.crowd.first")}
          {:else}
            {t(setup.kind === "archive" ? "end.crowd.better_archive" : "end.crowd.better", { percent: t("stats.percent", { n: Math.round(stats.better_than ?? 0) }) })}
          {/if}
        </p>
        <p class="crowd-sub">{t("end.crowd.summary", { n: stats.players, average: t("common.points", { n: Math.round(stats.average) }) })}</p>
        <div class="chart"><Histogram values={stats.correct} mine={correct} caption={t("end.crowd.chart")} describe={(k, n) => t("end.crowd.hist_item", { k, n })} mineNote={t("end.crowd.mine")} /></div>
      </section>
    {/if}
  </div>

  {#if rows.length}
    <section class="recap" aria-labelledby="recap-title">
      <h2 id="recap-title" class="section-title">{t("end.recap")}</h2>
      <ol class="list" style:--half={Math.ceil(rows.length / 2)}>
        {#each rows as row, i (row.item.id + i)}
          {@const answer = answerLine(row)}
          {@const share = shares.get(row.item.id)}
          <li class="row" class:good={row.correct} style:--i={i}>
            <button type="button" class="open" onclick={() => open(i)} aria-label={t("atelier.view_page", { title: quote(storyTitle(row.item) || t("common.untitled")) })}>
              <span class="thumb"><ComicImage image={row.item.image} position="50% 62%" zoom={1.8} /></span>
              <span class="index num">{i + 1}</span>
            </button>
            <div class="about">
              <p class="who">{people[row.item.artist]?.name || row.item.artist}{#if row.item.year}<span class="year"> · {row.item.year}</span>{/if}</p>
              <p class="story serif">{storyTitle(row.item) || t("common.untitled")}</p>
              {#if answer}<p class="answer">{answer}</p>{/if}
              {#if share !== undefined}<p class="share">{t("end.crowd.panel", { percent: t("stats.percent", { n: share }) })}</p>{/if}
            </div>
            {#if !setup.zen}
              <span class="points num" class:zero={!row.correct}>
                {row.correct ? (row.points ? `+${formatNumber(row.points)}` : t("game.right")) : "0"}
              </span>
            {/if}
          </li>
        {/each}
      </ol>
    </section>
  {/if}
</article>

<style>
  .end {
    width: 100%;
    max-width: 720px;
    margin: 0 auto;
    padding: 20px var(--gutter) 0;
  }
  .head {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding: 18px 0 8px;
  }
  .kicker {
    color: var(--ink-2);
    font-weight: 800;
    font-size: 15px;
  }
  .unit {
    display: inline-block;
  }
  .score {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-top: 4px;
    font-size: clamp(84px, 24vw, 132px);
    line-height: 0.85;
    letter-spacing: -0.01em;
  }
  .score small {
    font-size: 0.26em;
    letter-spacing: 0.02em;
  }
  .marks {
    margin-top: 18px;
  }
  .print {
    margin-top: 20px;
  }
  .verdict {
    max-width: 34ch;
    margin-top: 16px;
    color: var(--ink-2);
    font-size: 17px;
    line-height: 1.35;
  }
  .verdict strong {
    color: var(--ink);
    font-weight: 800;
  }
  .record,
  .best,
  .challenge,
  .next-daily {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    font-weight: 800;
    font-size: 15px;
  }
  .record {
    padding: 6px 12px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--yellow);
    color: var(--on-yellow);
    animation: mark-in 360ms 1100ms var(--ease-pop) both;
  }
  .best {
    color: var(--ink-3);
  }
  .challenge {
    max-width: 36ch;
    color: var(--ink);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
    margin: 20px auto 0;
    max-width: 480px;
  }
  @media (min-width: 480px) {
    .actions {
      grid-template-columns: 1fr 1fr;
    }
  }
  .section-title {
    font-family: var(--f-display);
    font-size: 28px;
    font-weight: 800;
    line-height: 1;
    text-transform: uppercase;
    letter-spacing: 0.01em;
  }
  .crowd {
    margin-top: 40px;
    padding: 18px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
    animation: fade-up var(--d-page) var(--ease-out) both;
  }
  .crowd-line {
    margin-top: 10px;
    font-weight: 800;
    font-size: 17px;
  }
  .crowd-sub {
    margin-top: 2px;
    color: var(--ink-2);
  }
  .chart {
    margin-top: 16px;
  }
  .recap {
    margin-top: 40px;
  }
  .list {
    margin-top: 12px;
    border-top: var(--frame) solid var(--ink);
  }
  .row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    padding: 12px 0;
    border-bottom: var(--line) solid var(--rule);
    animation: fade-up 320ms calc(var(--i) * 40ms) var(--ease-out) both;
  }
  .open {
    position: relative;
    display: block;
    border-radius: var(--r-frame);
  }
  .thumb {
    display: block;
    width: 68px;
    height: 68px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
    transition: transform var(--d-press) var(--ease-out);
  }
  @media (hover: hover) {
    .open:hover .thumb {
      transform: scale(1.04);
    }
  }
  .index {
    position: absolute;
    left: -6px;
    top: -6px;
    display: grid;
    place-items: center;
    min-width: 24px;
    height: 24px;
    padding: 0 5px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
    font-family: var(--f-display);
    font-size: 14px;
    font-weight: 800;
  }
  .good .index {
    background: var(--blue);
    border-color: var(--blue);
    color: var(--on-blue);
  }
  .about {
    min-width: 0;
  }
  .who {
    font-weight: 800;
    font-size: 16px;
    line-height: 1.2;
  }
  /* Le titre tient sur deux lignes au plus ; l'année est à côté du dessinateur, jamais coupée. */
  .story {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    margin-top: 1px;
    overflow: hidden;
    font-size: 16px;
    line-height: 1.25;
    text-wrap: balance;
  }
  .year {
    color: var(--ink-3);
    font-weight: 600;
    font-size: 14px;
  }
  .answer {
    margin-top: 2px;
    color: var(--red);
    font-size: 14px;
    font-weight: 700;
  }
  .share {
    margin-top: 2px;
    color: var(--ink-3);
    font-size: 13px;
  }
  .points {
    font-family: var(--f-display);
    font-size: 24px;
    font-weight: 800;
    color: var(--blue);
  }
  .points.zero {
    color: var(--ink-3);
  }
  /* Grand écran : le score et la suite à gauche, les cases en regard, sur deux colonnes
     dès que la place le permet. Tout tient sur un écran d'ordinateur. */
  @media (min-width: 760px) {
    .end {
      display: grid;
      grid-template-columns: minmax(0, 320px) minmax(0, 1fr);
      gap: 40px;
      align-items: start;
      max-width: calc(var(--page-max) + 2 * var(--gutter));
      padding-top: var(--page-top);
    }
    .head {
      align-items: flex-start;
      padding: 0;
      text-align: left;
    }
    .actions {
      grid-template-columns: 1fr;
      max-width: none;
      margin: 24px 0 0;
    }
    /* Les autres joueurs : une rubrique comme le détail des cases, sans encadré. */
    .crowd {
      margin-top: 36px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: none;
    }
    .crowd-line {
      margin-top: 12px;
      padding-top: 10px;
      border-top: var(--frame) solid var(--ink);
    }
    .recap {
      margin-top: 0;
      container-type: inline-size;
    }
  }
  @media (min-width: 760px) and (min-height: 640px) {
    .sheet {
      position: sticky;
      top: calc(var(--safe-top) + 24px);
    }
  }
  @media (min-width: 1100px) {
    .end {
      grid-template-columns: 360px minmax(0, 1fr);
      gap: 56px;
    }
  }
  @container (min-width: 680px) {
    .list {
      display: grid;
      grid-template-rows: repeat(var(--half), auto);
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      column-gap: 40px;
    }

  }
  @keyframes mark-in {
    from {
      transform: scale(0.3);
      opacity: 0;
    }
  }
  @keyframes fade-up {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .row,
    .record,
    .crowd {
      animation: none;
    }
  }
</style>
