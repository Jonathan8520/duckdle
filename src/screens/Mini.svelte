<script lang="ts">
  // Un jeu : celui du jour, celui d'une édition passée, ou une partie sans fin (trois vies).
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
  import Artist from "../minis/Artist.svelte";
  import MiniEnd from "../minis/MiniEnd.svelte";
  import Marks from "../ui/Marks.svelte";
  import Button from "../ui/Button.svelte";
  import Empty from "../ui/Empty.svelte";
  import { loadArtists, loadTitles, titleOf } from "../lib/data.svelte";
  import { endlessDraw, type Draw } from "../lib/endless";
  import { LIVES, ROUNDS, rightSlots, type GameId, type Row } from "../lib/minis";
  import { gameResult, hasEdition, inkOf, loadEdition, tally } from "../lib/edition";
  import { getState, recordAnswer, saveArcade, saveMini, type Mark } from "../lib/store";
  import { countPlay } from "../lib/online.svelte";
  import { playDay, isDayKey } from "../lib/dates";
  import { imageSources } from "../lib/images";
  import { answerOf, pagesOf, type Round } from "../lib/rounds";
  import { captions, pageSlide, type Caption } from "../lib/slides";
  import { go, goBack, setGuard, type Route } from "../lib/router.svelte";
  import { askConfirm, confirmState, haptic, openGallery, gallery, shell } from "../lib/ui.svelte";
  import { t, lang, orOffline, formatNumber } from "../lib/i18n.svelte";

  let { route }: { route: Route } = $props();
  const id = untrack(() => route.name) as GameId;
  const endless = untrack(() => route.arg) === "sans-fin";
  const today = playDay();
  const day = untrack(() => (isDayKey(route.arg) ? route.arg : today));
  const late = day !== today;
  const total = ROUNDS[id];

  let status = $state<"loading" | "playing" | "done" | "missing" | "failed">("loading");
  let rounds = $state.raw<Round[]>([]);
  // Avant, après : les planches déjà rangées.
  let placed = $state.raw<Row[]>([]);
  let marks = $state.raw<Mark[]>([]);
  // Réponse donnée à chaque manche. null : planche passée.
  let picks = $state.raw<(number | null)[]>([]);
  let chosen = $state<number | null>(null);
  // Une partie rejouée, après « Rejouer ».
  let again = $state(false);
  // Les planches de la manche sont là (ou déclarées introuvables) : on peut répondre. Avant, un
  // toucher sur un cadre encore vide compterait comme une réponse.
  let ready = $state(false);
  let broken = $state(false);
  // Change à chaque nouvel essai : les planches de la manche se redemandent.
  let attempt = $state(0);
  let record = $state(0);
  // La partie vient de se finir sous les yeux du joueur (et non : résultat qu'on revient voir).
  let fresh = $state(false);
  // Manche où l'écran s'est ouvert : la règle s'affiche sur celle-là, même en reprenant une partie.
  let opened = $state(0);
  // Le bon titre se joue dans la langue où il a été commencé, même si le joueur en change.
  let played = $state(lang() as string);
  let nameOf = $state.raw<(code: string) => string>((code) => code);
  let caption = $state.raw<Caption>(captions(titleOf, (code) => code));

  const at = $derived(marks.length - (chosen === null ? 0 : 1));
  const round = $derived(rounds[at] ?? null);
  const lives = $derived(LIVES - marks.filter((m) => m === "ko").length);
  const over = $derived(endless ? lives <= 0 : marks.length >= total);
  const score = $derived(tally(marks).n);

  // Parties sans fin : les manches se tirent au fur et à mesure, un peu en avance.
  let draw: Draw | null = null;
  function ahead(): void {
    while (draw && rounds.length < marks.length + 2) {
      const cards = [...placed, ...rounds.slice(marks.length).flatMap((r) => (r.kind === "line" ? [r.card] : []))];
      const next = draw(rounds.length, cards);
      if (!next) break;
      rounds = [...rounds, next];
    }
  }

  async function start(): Promise<void> {
    // Lien vers un jour sans édition, ou pas encore venu : l'édition du jour.
    if (!endless && (!hasEdition(day) || day > today)) return go("#/", { replace: true });
    status = "loading";
    try {
      if (endless) {
        const [people, tool] = await Promise.all([loadArtists(), endlessDraw(id, lang())]);
        void loadTitles();
        nameOf = (code) => people[code]?.name ?? code;
        caption = captions(titleOf, nameOf);
        draw = tool.draw;
        placed = tool.first ? [tool.first] : [];
        record = getState().arcade[id] ?? 0;
        ahead();
        if (!rounds.length) throw new Error("aucune manche");
      } else {
        const edition = await loadEdition(day);
        if (!edition) {
          status = "missing";
          return;
        }
        nameOf = (code) => edition.names[code] ?? code;
        caption = captions((story) => (edition.titles[lang()] ?? edition.titles.en)[story] ?? "", nameOf);
        const known = again ? null : gameResult(day, id);
        played = known?.lang && edition.title[known.lang] ? known.lang : edition.title[lang()] ? lang() : "en";
        if (id === "odd") rounds = edition.odd.map((data) => ({ kind: "odd", data }));
        else if (id === "title") rounds = edition.title[played].map((data) => ({ kind: "title", data }));
        else if (id === "artist") rounds = edition.artist.map((data) => ({ kind: "artist", data }));
        else rounds = edition.line.slice(1).map((card) => ({ kind: "line", card }));
        marks = known?.marks ?? [];
        picks = known?.picks ?? [];
        opened = marks.length;
        // Une planche passée (introuvable) n'est jamais entrée dans la frise.
        if (id === "line") placed = edition.line.slice(0, 1 + marks.length).filter((_, i) => i === 0 || marks[i - 1] !== "skip");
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
    const next = rounds[at + 1];
    if (!next || status !== "playing") return;
    for (const row of pagesOf(next)) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = imageSources(row[2])[0];
    }
  });

  function answer(choice: number, correct: boolean): void {
    if (chosen !== null || !round || !ready || broken) return;
    // Une édition rejouée ne compte pas : on connaît déjà les réponses.
    if (round.kind === "artist" && (endless || !again)) recordAnswer(round.data.options[round.data.answer], correct);
    // Les deux ensemble : la manche affichée se compte sur les réponses et sur le choix en cours.
    push(correct ? "ok" : "ko", choice);
    chosen = choice;
    haptic(correct ? 14 : [24, 50, 24]);
  }
  function push(mark: Mark, pick: number | null): void {
    marks = [...marks, mark];
    picks = [...picks, pick];
    if (!endless) saveMini(day, id, { marks, late, ...(picks.length === marks.length ? { picks } : {}), ...(id === "title" ? { lang: played } : {}) });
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
    push("skip", null);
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
      countPlay(id, endless ? "endless" : late ? "past" : "today", score);
    } else if (endless) ahead();
    // Le bouton « suivant » vient de disparaître : la main passe à la manche, ou au résultat.
    tick().then(() => (stage ?? document.querySelector<HTMLElement>(".end h1"))?.focus({ preventScroll: true }));
  }
  // Rejouer : une partie sans fin, ou une édition passée (celle du jour ne se joue qu'une fois).
  function replay(): void {
    again = true;
    marks = [];
    picks = [];
    rounds = [];
    placed = [];
    opened = 0;
    fresh = false;
    start();
  }

  function zoom(rows: Row[], index = 0, title?: string): void {
    openGallery(rows.map((row) => pageSlide(caption(row, title))), index);
  }

  // Une partie sans fin et une édition rejouée ne se reprennent pas : on demande avant de les quitter
  // (bouton retour compris). Le jeu du jour, lui, garde chaque réponse et se reprend où il en était.
  const unsaved = $derived(status === "playing" && (endless ? score > 0 : again && marks.length > 0));
  $effect(() => {
    if (!unsaved) return;
    setGuard(confirmQuit);
    return () => setGuard(null);
  });
  async function confirmQuit(): Promise<boolean> {
    if (confirmState.open) return false;
    const ok = await askConfirm({ title: t("game.quit_title"), text: t(endless ? "mini.quit_text" : "mini.quit_replay"), confirm: t("game.quit_confirm"), cancel: t("game.quit_cancel"), danger: true });
    if (ok) setGuard(null);
    return ok;
  }
  async function quit(): Promise<void> {
    if (!unsaved || (await confirmQuit())) goBack("#/");
  }

  function onKey(event: KeyboardEvent): void {
    if (status !== "playing" || gallery.open || confirmState.open || event.metaKey || event.ctrlKey || event.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || "")?.[1];
    if (digit && chosen === null && round) {
      const i = Number(digit) - 1;
      if (round.kind === "line") {
        if (i <= placed.length) answer(i, rightSlots(placed.map((row) => row[3]).sort((a, b) => a - b), round.card[3]).includes(i));
      } else if (i < 4) answer(i, i === answerOf(round));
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
  const position = $derived(t("game.round", { i: Math.min(at + 1, total), total }));
  const common = $derived({ caption, chosen, ready: ready && !broken, onready: () => (ready = true), onanswer: answer, onfail: () => (broken = true) });
</script>

<svelte:window onkeydown={onKey} ononline={retry} />

{#if status === "loading"}
  <Empty busy />
{:else if status === "missing"}
  <Empty icon={CalendarX} title={t(`mini.${id}.name`)} text={t("mini.missing")}><Button variant="outline" href="#/">{t("common.back_home")}</Button></Empty>
{:else if status === "failed"}
  <Empty icon={CloudOff} title={t("problem.title")} text={orOffline(t("problem.network"))}><Button variant="ink" icon={RotateCcw} onclick={start}>{t("game.retry")}</Button></Empty>
{:else if status === "done"}
  <MiniEnd {id} {day} {late} {endless} {marks} {picks} {rounds} first={placed[0]} {caption} {nameOf} {record} {fresh} onreplay={replay} />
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
    {#if at === opened}<p class="rule" class:after={chosen !== null}>{t(`mini.${id}.rule`)}</p>{/if}

    <div class="stage" bind:this={stage} tabindex="-1" role="group" aria-label={endless ? t(`mini.${id}.name`) : position}>
      {#key round}{#key attempt}
        {#if round.kind === "odd"}
          <Odd {...common} round={round.data} onzoom={(i) => zoom(pagesOf(round), i)} />
        {:else if round.kind === "title"}
          {@const data = round.data}
          <Title {...common} round={data} onzoom={() => zoom([data.item], 0, data.options[data.answer][1])} />
        {:else if round.kind === "artist"}
          {@const data = round.data}
          <Artist {...common} {nameOf} round={data} onzoom={() => zoom([data.item])} oncompare={(i) => chosen !== null && zoom([data.faces[data.answer], data.faces[chosen]], i)} />
        {:else}
          <Line {...common} {placed} card={round.card} onzoom={(row) => zoom([row])} />
        {/if}
      {/key}{/key}
    </div>

    <footer bind:this={foot} class:stuck={broken && chosen === null} aria-live="polite">
      {#if chosen !== null}
        <Button variant="primary" size="lg" block iconAfter={ArrowRight} onclick={next}>{over ? t("game.see_score") : t("mini.next")}</Button>
        <span class="visually-hidden">{correct ? t("game.right") : t("game.wrong")}</span>
      {:else if broken}
        <p class="broken">{t("game.broken")}</p>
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
  .broken {
    margin-bottom: 8px;
    font-weight: 700;
    text-align: center;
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
  .k {
    --print: var(--print-k);
    --on-print: var(--on-print-k);
  }
  .c {
    --print: var(--print-c);
  }
  .m {
    --print: var(--print-m);
  }
  .y {
    --print: var(--print-y);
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
  /* Téléphone : la règle, lue, laisse sa place à l'explication dès la première réponse. */
  @media (max-width: 899px) {
    .rule.after {
      display: none;
    }
  }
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
