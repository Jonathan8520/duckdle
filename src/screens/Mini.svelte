<script lang="ts">
  // Un petit jeu : celui du jour, celui d'une édition passée, ou une partie sans fin (trois vies).
  // Cet écran tient la partie (manches, vies, enregistrement) ; chaque jeu ne montre qu'une manche.
  import { tick, untrack } from "svelte";
  import X from "@lucide/svelte/icons/x";
  import Heart from "@lucide/svelte/icons/heart";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import CalendarX from "@lucide/svelte/icons/calendar-x";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Odd from "../minis/Odd.svelte";
  import Line from "../minis/Line.svelte";
  import Title from "../minis/Title.svelte";
  import MiniEnd from "../minis/MiniEnd.svelte";
  import Marks from "../ui/Marks.svelte";
  import Button from "../ui/Button.svelte";
  import Empty from "../ui/Empty.svelte";
  import { allPeople, loadMode, loadTitles, titleMap, toItem, type ItemRow, type People } from "../lib/data.svelte";
  import { LIVES, lineCard, lineGame, makePool, oddRound, playableTitle, rightSlots, titleRound, type MiniId, type OddRound, type Pool, type TitleRound } from "../lib/minis";
  import { MINI_TOTAL, inkOf, loadEdition, miniResult, peopleOf } from "../lib/edition";
  import { getState, saveArcade, saveMini, type Mark } from "../lib/store";
  import { dayKey, isDayKey } from "../lib/dates";
  import { imageSources } from "../lib/images";
  import { pageSlide } from "../lib/slides";
  import { randomSeed, rngFrom } from "../lib/rng";
  import { goBack, setGuard, type Route } from "../lib/router.svelte";
  import { askConfirm, confirmState, haptic, openGallery, gallery, shell } from "../lib/ui.svelte";
  import { t, lang, orOffline, formatNumber } from "../lib/i18n.svelte";

  let { route }: { route: Route } = $props();
  const id = untrack(() => route.name) as MiniId;
  const endless = untrack(() => route.arg) === "sans-fin";
  const today = dayKey();
  const day = untrack(() => (isDayKey(route.arg) ? route.arg : today));
  const late = day !== today;

  type Round = { kind: "odd"; data: OddRound } | { kind: "title"; data: TitleRound } | { kind: "line"; card: ItemRow };
  let status = $state<"loading" | "playing" | "done" | "missing" | "failed">("loading");
  let people = $state.raw<People>({});
  let rounds = $state.raw<Round[]>([]);
  // Avant, après : les planches déjà rangées.
  let placed = $state.raw<ItemRow[]>([]);
  let marks = $state.raw<Mark[]>([]);
  let chosen = $state<number | null>(null);
  // Les planches de la manche sont là (ou déclarées introuvables) : on peut répondre. Avant, un
  // toucher sur un cadre encore vide compterait comme une réponse.
  let ready = $state(false);
  let broken = $state(false);
  // Change à chaque nouvel essai : les planches de la manche se redemandent.
  let attempt = $state(0);
  let record = $state(0);
  // La partie vient de se finir sous les yeux du joueur (et non : résultat qu'on revient voir).
  let fresh = $state(false);

  const total = MINI_TOTAL[id];
  const round = $derived(rounds[marks.length - (chosen === null ? 0 : 1)] ?? null);
  const lives = $derived(LIVES - marks.filter((m) => m === "ko").length);
  const over = $derived(endless ? lives <= 0 : marks.length >= total);
  const score = $derived(marks.filter((m) => m === "ok").length);

  // Parties sans fin : les manches se tirent au fur et à mesure, un peu en avance.
  let pool: Pool | null = null;
  const rnd = rngFrom(randomSeed());
  // Histoires déjà montrées : une planche dont on a dit le dessinateur ne revient pas.
  const seen = new Set<string>();
  const unseen = (from: Pool): Pool => (seen.size ? makePool(from.items, from.weights, seen) : from);
  function draw(): Round | null {
    if (!pool) return null;
    if (id === "odd") {
      // Les premières manches se voient de loin, ensuite il faut regarder le trait.
      const level = rounds.length < 3 ? 0 : 1;
      let data = oddRound(unseen(pool), rnd, level);
      if (!data) {
        // Toutes les planches possibles sont passées : elles peuvent revenir.
        seen.clear();
        data = oddRound(pool, rnd, level);
      }
      for (const row of data?.items ?? []) seen.add(row[1]);
      return data && { kind: "odd", data };
    }
    if (id === "title") {
      const code = lang();
      const map = titleMap();
      const data = titleRound(pool, rnd, (row) => playableTitle(row, code, map), new Set(), seen);
      if (data) seen.add(data.item[1]);
      return data && { kind: "title", data };
    }
    const cards = [...placed, ...rounds.slice(marks.length).flatMap((r) => (r.kind === "line" ? [r.card] : []))];
    const card = lineCard(pool, cards, rnd, Math.max(1, 14 - 2 * cards.length));
    return card && { kind: "line", card };
  }
  function ahead(): void {
    while (rounds.length < marks.length + 2) {
      const next = draw();
      if (!next) break;
      rounds = [...rounds, next];
    }
  }

  async function start(): Promise<void> {
    status = "loading";
    try {
      const [everyone] = await Promise.all([allPeople(), loadTitles()]);
      people = everyone;
      record = getState().arcade[id] ?? 0;
      if (endless) {
        const source = id === "odd" ? (rnd() < 0.5 ? "canards" : "souris") : "tous";
        const mode = await loadMode(source);
        pool = makePool(mode.items, new Map(mode.artists.map((code, i) => [code, mode.weights?.[i] ?? 1])));
        if (id === "line") placed = lineGame(pool, rnd, 1);
        ahead();
        if (!rounds.length) throw new Error("aucune manche");
      } else {
        const edition = await loadEdition(day);
        if (!edition || day > today) {
          status = "missing";
          return;
        }
        people = peopleOf(everyone, edition);
        if (id === "odd") rounds = edition.odd.map((data) => ({ kind: "odd", data }));
        else if (id === "title") rounds = (edition.title[lang()] ?? edition.title.en).map((data) => ({ kind: "title", data }));
        else rounds = edition.line.slice(1).map((card) => ({ kind: "line", card }));
        marks = again ? [] : (miniResult(day, id)?.marks ?? []);
        if (id === "line") placed = edition.line.slice(0, 1 + marks.length);
      }
      status = over ? "done" : "playing";
    } catch (error) {
      console.error(error);
      status = "failed";
    }
  }
  $effect(() => {
    untrack(() => start());
  });

  // Plein écran pendant la partie.
  $effect(() => {
    shell.immersive = status === "playing";
    return () => {
      shell.immersive = false;
    };
  });

  // Les planches de la manche suivante arrivent pendant qu'on lit la réponse.
  $effect(() => {
    const next = rounds[marks.length + (chosen === null ? 1 : 0)];
    if (!next || status !== "playing") return;
    const rows = next.kind === "odd" ? next.data.items : [next.kind === "title" ? next.data.item : next.card];
    for (const row of rows) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = imageSources(row[3])[0];
    }
  });

  function answer(choice: number, correct: boolean): void {
    if (chosen !== null || !round || !ready) return;
    chosen = choice;
    push(correct ? "ok" : "ko");
    haptic(correct ? 14 : [24, 50, 24]);
  }
  function push(mark: Mark): void {
    marks = [...marks, mark];
    if (!endless) saveMini(day, id, marks, late);
    // Le record compte dès qu'il tombe : quitter la partie ne le perd pas.
    else if (mark === "ok") saveArcade(id, score);
  }
  function next(): void {
    if (chosen === null || !round) return;
    if (round.kind === "line") placed = [...placed, round.card];
    advance();
  }
  // Planche introuvable partout : on réessaie (tout seul quand le réseau revient)…
  function retry(): void {
    if (!broken || chosen !== null) return;
    broken = false;
    ready = false;
    attempt += 1;
  }
  // … ou la manche se passe, sans compter comme une erreur.
  function skip(): void {
    push("skip");
    chosen = null;
    advance();
  }
  function advance(): void {
    chosen = null;
    broken = false;
    ready = false;
    if (over) {
      fresh = true;
      status = "done";
      window.scrollTo({ top: 0 });
    } else if (endless) ahead();
    // Le bouton « suivant » vient de disparaître : la main passe à la manche, ou au résultat.
    tick().then(() => (stage ?? document.querySelector<HTMLElement>(".end h1"))?.focus({ preventScroll: true }));
  }
  // Rejouer : une partie sans fin, ou une édition passée (son premier résultat reste affiché
  // dans la liste ; celle du jour ne se joue qu'une fois).
  let again = false;
  function replay(): void {
    again = true;
    marks = [];
    rounds = [];
    placed = [];
    chosen = null;
    ready = false;
    broken = false;
    fresh = false;
    start();
  }

  function zoom(rows: ItemRow[], index = 0): void {
    openGallery(rows.map((row) => pageSlide(toItem(row), people)), index);
  }

  // Une partie sans fin ne se reprend pas : on demande avant de la quitter (bouton retour compris).
  // Le jeu du jour, lui, garde chaque réponse et se reprend où il en était.
  $effect(() => {
    if (!endless || status !== "playing" || !score) return;
    setGuard(confirmQuit);
    return () => setGuard(null);
  });
  async function confirmQuit(): Promise<boolean> {
    if (confirmState.open) return false;
    const ok = await askConfirm({ title: t("game.quit_title"), text: t("mini.quit_text"), confirm: t("game.quit_confirm"), cancel: t("game.quit_cancel"), danger: true });
    if (ok) setGuard(null);
    return ok;
  }
  async function quit(): Promise<void> {
    if (!endless || !score || (await confirmQuit())) goBack("#/");
  }

  function onKey(event: KeyboardEvent): void {
    if (status !== "playing" || gallery.open || confirmState.open || event.metaKey || event.ctrlKey || event.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || "")?.[1];
    if (digit && chosen === null && round) {
      const i = Number(digit) - 1;
      if (round.kind === "odd" && i < 4) answer(i, i === round.data.odd);
      else if (round.kind === "title" && i < round.data.options.length) answer(i, i === round.data.answer);
      else if (round.kind === "line" && i <= placed.length) {
        const years = placed.map((row) => row[6] ?? 0).sort((a, b) => a - b);
        answer(i, rightSlots(years, round.card[6] ?? 0).includes(i));
      }
    } else if (event.key === "Escape") {
      // Sans quoi la même frappe refermerait aussitôt la demande de confirmation.
      event.preventDefault();
      quit();
    }
  }

  // Le bouton suivant prend le focus : Entrée enchaîne.
  let foot = $state<HTMLElement>();
  $effect(() => {
    if (chosen !== null) foot?.querySelector("button")?.focus({ preventScroll: true });
  });
  const correct = $derived(marks[marks.length - 1] === "ok");
  let stage = $state<HTMLElement>();
  const position = $derived(t("game.round", { i: Math.min(marks.length + (chosen === null ? 1 : 0), total), total }));
</script>

<svelte:window onkeydown={onKey} ononline={retry} />

{#if status === "loading"}
  <Empty busy />
{:else if status === "missing"}
  <Empty icon={CalendarX} title={t(`mini.${id}.name`)} text={t("mini.missing")}><Button variant="outline" href="#/">{t("common.back_home")}</Button></Empty>
{:else if status === "failed"}
  <Empty icon={CloudOff} title={t("problem.title")} text={orOffline(t("problem.network"))}><Button variant="ink" icon={RotateCcw} onclick={start}>{t("game.retry")}</Button></Empty>
{:else if status === "done"}
  <MiniEnd {id} {day} {late} {endless} {marks} {score} {record} {fresh} onreplay={replay} />
{:else if round}
  <div class="mini {inkOf(id)}">
    <header>
      <button class="quit" type="button" onclick={quit} aria-label={t("game.quit_confirm")}><X size={22} strokeWidth={2.6} aria-hidden="true" /></button>
      <div class="what">
        <h1 class="display">{t(`mini.${id}.name`)}</h1>
        {#if endless}<span class="count num">{formatNumber(score)}</span>{:else}<Marks {marks} {total} label={position} />{/if}
      </div>
      {#if endless}
        <span class="lives" role="img" aria-label={t("mini.lives", { n: lives })}>
          {#each { length: LIVES } as _, i (i)}<Heart size={20} strokeWidth={2.6} class={i < lives ? "full" : "lost"} aria-hidden="true" />{/each}
        </span>
      {/if}
    </header>
    {#if marks.length - (chosen === null ? 0 : 1) === 0}<p class="rule" class:after={chosen !== null}>{t(`mini.${id}.rule`)}</p>{/if}

    <div class="stage" bind:this={stage} tabindex="-1" role="group" aria-label={endless ? t(`mini.${id}.name`) : position}>
      {#key round}{#key attempt}
        {#if round.kind === "odd"}
          <Odd round={round.data} {people} {chosen} {ready} onready={() => (ready = true)} onanswer={answer} onfail={() => (broken = true)} onzoom={(i) => round.kind === "odd" && zoom(round.data.items, i)} />
        {:else if round.kind === "title"}
          <Title round={round.data} {people} {chosen} {ready} onready={() => (ready = true)} onanswer={answer} onfail={() => (broken = true)} onzoom={() => round.kind === "title" && zoom([round.data.item])} />
        {:else}
          <Line {placed} card={round.card} {people} {chosen} {ready} onready={() => (ready = true)} onanswer={answer} onfail={() => (broken = true)} onzoom={(row) => zoom([row])} />
        {/if}
      {/key}{/key}
    </div>

    <footer bind:this={foot} class:stuck={broken && chosen === null} aria-live="polite">
      {#if chosen !== null}
        <Button variant="primary" size="lg" block iconAfter={ArrowRight} onclick={next}>{over ? t("game.see_score") : t("mini.next")}</Button>
        <span class="visually-hidden">{correct ? t("game.right") : t("game.wrong")}</span>
      {:else if broken}
        <div class="again">
          <Button variant="ink" size="lg" block icon={RotateCcw} onclick={retry}>{t("game.retry")}</Button>
          <Button variant="outline" size="lg" block onclick={skip}>{t("game.skip")}</Button>
        </div>
      {/if}
    </footer>
  </div>
{/if}

<style>
  .mini {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    /* Jamais plus large que l'écran : c'est la frise qui défile, pas la page. */
    grid-template-columns: minmax(0, 1fr);
    overflow-x: clip;
    gap: 12px;
    width: 100%;
    max-width: calc(1100px + 2 * var(--gutter));
    height: 100dvh;
    margin: 0 auto;
    padding: calc(var(--safe-top) + 10px) var(--gutter) calc(var(--safe-bottom) + 12px);
  }
  .stage {
    grid-row: 3;
    min-height: 0;
    outline: none;
  }
  footer {
    grid-row: 4;
    display: grid;
    justify-items: center;
    min-height: 56px;
  }
  footer > :global(.btn) {
    max-width: 460px;
  }
  .again {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    width: 100%;
    max-width: 460px;
  }
  header {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
  }
  .quit {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: var(--line) solid var(--ink);
    border-radius: 50%;
    background: var(--surface);
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    min-width: 0;
  }
  h1 {
    padding: 5px 12px 6px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--print);
    color: var(--on-print);
    font-size: 24px;
    line-height: 1;
  }
  .y {
    --print: var(--print-y);
  }
  .c {
    --print: var(--print-c);
  }
  .m {
    --print: var(--print-m);
  }
  .count {
    font-family: var(--f-display);
    font-size: 34px;
    font-weight: 800;
    line-height: 1;
  }
  .lives {
    display: flex;
    gap: 3px;
  }
  .lives :global(.full) {
    fill: var(--red);
    color: var(--red);
  }
  .lives :global(.lost) {
    color: var(--ink-3);
    opacity: 0.5;
  }
  .rule {
    grid-row: 2;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.35;
  }
  @media (min-width: 900px) {
    .mini {
      gap: 18px;
      padding-top: 24px;
      padding-bottom: 24px;
    }
    h1 {
      font-size: 32px;
    }
    .rule {
      font-size: 18px;
    }
  }
  /* Petit téléphone : la place va aux planches dès la première réponse. */
  @media (max-height: 600px) {
    .mini {
      gap: 8px;
    }
    .rule.after {
      display: none;
    }
  }
  /* Téléphone couché : le bouton suivant monte à côté du titre, rien ne bouge à la réponse. */
  @media (max-height: 520px) and (min-width: 560px) {
    header {
      padding-right: 236px;
    }
    footer:not(.stuck) {
      position: absolute;
      top: calc(var(--safe-top) + 8px);
      right: var(--gutter);
      width: 220px;
      min-height: 0;
    }
    .rule {
      font-size: 14px;
    }
  }
</style>
