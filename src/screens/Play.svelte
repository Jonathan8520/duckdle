<script lang="ts">
  // Les parties : un mode (#/jouer/…), l'entraînement, la révision, le défi du jour ou d'un
  // jour passé (#/jour/…), le défi d'un ami (#/defi/…). Puis la fin de partie.
  import CalendarX from "@lucide/svelte/icons/calendar-x";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import Link2Off from "@lucide/svelte/icons/link-horizontal-off";
  import GraduationCap from "@lucide/svelte/icons/graduation-cap";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import SearchX from "@lucide/svelte/icons/search-x";
  import { untrack } from "svelte";
  import Game from "../game/Game.svelte";
  import End, { type Row } from "../game/End.svelte";
  import Empty from "../ui/Empty.svelte";
  import Button from "../ui/Button.svelte";
  import { Engine, type Result } from "../lib/engine.svelte";
  import type { Item } from "../lib/data.svelte";
  import { modeGame, weakArtists, findDaily, dailySetup, challengeSetup, type GameSetup } from "../lib/setup";
  import { loadMeta, allPeople, loadTitles, type ModeInfo, type People } from "../lib/data.svelte";
  import { findMode, modeName, modeNameById } from "../lib/modes";
  import { recordGame, markSeen, saveDailyProgress, dailyResult, getState, markOf, type DayResult } from "../lib/store";
  import { submitGame, panelStats, type PanelStat } from "../lib/online.svelte";
  import { go, goBack, href, silentReplace, type Route } from "../lib/router.svelte";
  import { dayKey } from "../lib/dates";
  import { t, formatDate, orOffline } from "../lib/i18n.svelte";

  let { route }: { route: Route } = $props();

  type Problem = { icon: typeof CloudOff; title: string; text: string; retry?: boolean; link?: { label: string; href: string } };
  type View =
    | { kind: "loading" }
    | { kind: "game"; engine: Engine | null }
    | { kind: "end"; setup: Pick<GameSetup, "kind" | "modeId" | "day" | "number" | "target" | "zen" | "artists" | "rounds">; people: People; score: number; rows: Row[]; total: number; already?: boolean; partial?: boolean; best?: number; sent?: Promise<unknown> | null; crowdPromise?: Promise<Map<string, PanelStat>> | null; review?: boolean }
    | { kind: "problem"; problem: Problem };

  // Le jeu s'affiche tout de suite (squelette) sauf pour le défi du jour, qui peut aussi
  // mener au résultat déjà obtenu.
  let view = $state.raw<View>(untrack(() => route.name) === "daily" ? { kind: "loading" } : { kind: "game", engine: null });
  let info = $state.raw<ModeInfo | null>(null);
  // Nom d'un mode retiré depuis, pour un défi passé qui en venait.
  let retired = $state("");
  let crowd = $state.raw<Map<string, PanelStat> | null>(null);
  let alive = true;
  let current: Engine | null = null;

  const mode = $derived(info ? modeName(info) : retired || t("challenge.shared_game"));
  const setup = $derived(view.kind === "game" ? view.engine?.setup : view.kind === "end" ? view.setup : null);
  const kicker = $derived.by(() => {
    const s = setup;
    if (!s) return info ? mode : "";
    if (s.zen) return t("end.kicker.practice", { mode });
    if (route.name === "review") return t("game.kicker.review", { mode });
    if (s.kind === "daily") return t("end.kicker.daily", { n: s.number ?? "", mode });
    if (s.kind === "archive") return t("end.kicker.archive", { n: s.number ?? "", date: formatDate(s.day || "", { day: "numeric", month: "long" }), mode });
    if (s.kind === "challenge") return t("challenge.kicker", { mode });
    return mode;
  });

  $effect(() => {
    untrack(() => start());
    return () => {
      alive = false;
      current?.destroy();
    };
  });

  const problems = {
    unavailable: (): Problem => ({ icon: CloudOff, title: t("problem.title"), text: orOffline(t("game.mode_unavailable")), retry: true }),
    daily: (text: string): Problem => ({ icon: CalendarX, title: t("daily.title"), text, link: { label: t("home.archives.title"), href: href("archive") } }),
    link: (text: string): Problem => ({ icon: Link2Off, title: t("challenge.title"), text, link: { label: t("common.back_home"), href: "#/" } }),
    gone: (): Problem => ({ icon: SearchX, title: t("game.mode_gone_title"), text: t("game.mode_gone"), link: { label: t("common.back_home"), href: "#/" } }),
  };

  async function modeInfo(id: string): Promise<ModeInfo | null> {
    const meta = await loadMeta().catch(() => null);
    return findMode(meta, id);
  }

  async function start(): Promise<void> {
    loadTitles();
    try {
      if (route.name === "daily") return await startDaily();
      if (route.name === "challenge") return await startChallenge();
      const id = route.arg;
      if (!id) return go("#/", { replace: true });
      const meta = await loadMeta().catch(() => null);
      info = findMode(meta, id);
      if (!alive) return;
      if (!info) {
        // Données lues mais mode absent : il n'est plus proposé (ou l'adresse est fausse).
        view = { kind: "problem", problem: meta ? problems.gone() : problems.unavailable() };
        return;
      }
      let focus: string[] | null = null;
      if (route.name === "review") {
        focus = await weakArtists(id);
        if (!alive) return;
        if (!focus) {
          view = { kind: "problem", problem: { icon: GraduationCap, title: t("review.title"), text: t("review.not_enough"), link: { label: t("review.play_first"), href: href("play", id) } } };
          return;
        }
      }
      const built = await modeGame(id, { zen: route.name === "practice", focus });
      if (alive) run(built);
    } catch (error) {
      console.error(error);
      if (alive) view = { kind: "problem", problem: problems.unavailable() };
    }
  }

  async function startDaily(): Promise<void> {
    const today = dayKey();
    const found = await findDaily(route.arg || null, today);
    if (!alive) return;
    if (found.status !== "ready") {
      const text = { "not-out": t("daily.not_out"), missing: t("daily.missing"), "not-ready": t("daily.not_ready"), unavailable: orOffline(t("daily.not_found")) }[found.status];
      view = { kind: "problem", problem: problems.daily(text) };
      return;
    }
    info = await modeInfo(found.mode);
    if (!info) retired = modeNameById(null, found.mode);
    const done = found.today ? dailyResult(found.day) : null;
    const built = await dailySetup(found.day, today).catch(() => null);
    if (!alive) return;
    // Défi du jour interrompu (page rechargée, appli fermée) : il reprend où il en était.
    if (done?.partial && built && (done.marks?.length || 0) < built.rounds.length) {
      run(built, done);
      return;
    }
    if (done) {
      showDone(found, done, built);
      return;
    }
    if (!built) {
      view = { kind: "problem", problem: problems.daily(orOffline(t("daily.not_found"))) };
      return;
    }
    run(built);
  }

  // Défi du jour déjà joué : le résultat, et les cases jouées à revoir.
  async function showDone(found: { day: string; number: number; mode: string }, done: DayResult, built: GameSetup | null): Promise<void> {
    const people = built?.people || (await allPeople().catch(() => ({}) as People));
    if (!alive) return;
    const rounds = built?.rounds || [];
    const rows: Row[] = done.marks
      .map((mark, i) => ({
        item: rounds[i],
        guess: done.picks?.[i] ?? null,
        correct: mark === "ok" || mark === "fast",
        timeout: mark === "time",
        skipped: mark === "skip",
        points: done.points?.[i] ?? null,
        mark,
      }))
      .filter((row) => row.item);
    view = {
      kind: "end",
      setup: { kind: "daily", modeId: found.mode, day: found.day, number: found.number, artists: built?.artists || [], rounds },
      people,
      score: done.score,
      rows,
      total: rounds.length || 8,
      already: true,
      partial: Boolean(done.partial),
      crowdPromise: rows.length ? panelStats(rows.map((r) => r.item.id)) : null,
    };
  }

  async function startChallenge(): Promise<void> {
    const built = await challengeSetup(route.arg);
    if (!alive) return;
    if (built === "broken" || built === "gone") {
      view = { kind: "problem", problem: problems.link(built === "broken" ? t("challenge.broken") : t("challenge.gone")) };
      return;
    }
    info = await modeInfo(built.modeId);
    if (alive) run(built);
  }

  // Une case déjà jouée d'un défi interrompu, telle que le moteur la compte.
  function replayed(item: Item, mark: DayResult["marks"][number] | undefined, pick: string | null | undefined, points: number | undefined): Result {
    const correct = mark === "ok" || mark === "fast";
    const total = correct ? points || 100 : 0;
    return {
      itemId: item.id,
      answer: item.artist,
      guess: pick ?? null,
      correct,
      timeout: mark === "time",
      skipped: mark === "skip",
      base: correct ? 100 : 0,
      bonus: correct ? Math.max(0, total - 100) : 0,
      elapsed: 0,
      item,
    };
  }

  function run(built: GameSetup, resumed: DayResult | null = null): void {
    // Meilleur score avant cette partie, pour annoncer un record.
    const best = getState().modes[built.modeId]?.best || 0;
    const crowdPromise = built.zen ? null : panelStats(built.rounds.map((item) => item.id));
    crowdPromise?.then((map) => {
      if (alive) crowd = map;
    });
    // La partie est enregistrée dès la dernière réponse, sans attendre « Voir mon score » :
    // fermer l'onglet à ce moment-là ne doit pas la perdre.
    let sent: Promise<unknown> | null = null;
    const save = (score: number, results: Result[]): Promise<unknown> => {
      if (sent) return sent;
      if (built.zen) {
        markSeen(results.filter((r) => !r.skipped).map((r) => r.itemId));
        sent = Promise.resolve(null);
      } else {
        recordGame({ kind: built.kind, mode: built.modeId, day: built.day, score, results });
        sent = submitGame({ kind: built.kind, modeId: built.modeId, day: built.day, score, results });
      }
      return sent;
    };
    // Une seule tentative au défi du jour : chaque case compte dès qu'elle s'affiche. Une case
    // affichée puis quittée (page rechargée) compte comme ratée à la reprise.
    const progress = (results: Result[], started: number) => {
      if (built.kind === "daily" && built.day) saveDailyProgress(built.day, { mode: built.modeId, results, started });
    };
    let first = true;
    const engine: Engine = new Engine(built, {
      onRound: () => {
        if (first && built.kind === "daily" && built.day) {
          first = false;
          // Le compte a pu apprendre entre-temps que ce défi a été fini sur un autre appareil.
          const known = dailyResult(built.day);
          if (known && !known.partial) {
            engine.destroy();
            view = { kind: "loading" };
            startDaily();
            return;
          }
        }
      },
      // La case compte dès que son image s'affiche (pas pendant un chargement qui échoue).
      onShow: (index) => progress(engine.results, index),
      onRoundEnd: (results) => {
        progress(results, results.length - 1);
        if (results.length === built.rounds.length) save(engine.score, results);
      },
      onFinish: (score, results) => {
        save(score, results);
        if (!alive) return;
        silentReplace("#/fin");
        view = {
          kind: "end",
          setup: built,
          people: built.people,
          score,
          rows: results.map((r) => ({ item: r.item, guess: r.guess, correct: r.correct, timeout: Boolean(r.timeout), skipped: Boolean(r.skipped), points: r.correct ? r.base + r.bonus : 0, mark: markOf(r) })),
          total: built.rounds.length,
          best,
          sent,
          crowdPromise,
          review: route.name === "review",
        };
      },
    });
    if (resumed) {
      const done = resumed.marks.map((mark, i) => replayed(built.rounds[i], mark, resumed.picks?.[i], resumed.points?.[i]));
      const next = done.length;
      // La case affichée au moment de l'interruption n'a pas eu de réponse : temps écoulé.
      if ((resumed.started ?? next) >= next && next < built.rounds.length) {
        done.push(replayed(built.rounds[next], "time", null, 0));
        progress(done, next);
      }
      engine.restore(done);
    }
    current = engine;
    view = { kind: "game", engine };
    if (resumed && engine.results.length >= built.rounds.length) engine.finish();
    else engine.start();
  }

  function leave(): void {
    // Revenir d'où l'on vient, si c'était dans l'appli ; sinon l'accueil.
    goBack("#/");
  }
</script>

{#if view.kind === "game"}
  <Game engine={view.engine} title={kicker} {kicker} {crowd} onquit={leave} />
{:else if view.kind === "end"}
  <End
    setup={view.setup}
    people={view.people}
    {mode}
    score={view.score}
    rows={view.rows}
    total={view.total}
    already={view.already}
    partial={view.partial}
    best={view.best}
    sent={view.sent}
    crowd={view.crowdPromise}
    review={view.review}
  />
{:else if view.kind === "problem"}
  <Empty icon={view.problem.icon} title={view.problem.title} text={view.problem.text}>
    {#if view.problem.retry}
      <Button variant="ink" icon={RotateCcw} onclick={() => location.reload()}>{t("game.retry")}</Button>
    {/if}
    {#if view.problem.link}
      <Button variant="outline" href={view.problem.link.href}>{view.problem.link.label}</Button>
    {/if}
  </Empty>
{:else}
  <Empty busy />
{/if}
