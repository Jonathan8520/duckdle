<script lang="ts">
  // L'écran de jeu : la case en haut, le chrono, les neuf dessinateurs en bas. Sur grand
  // écran (ou téléphone couché), la case à gauche et les dessinateurs à droite.
  import Play from "@lucide/svelte/icons/play";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import SkipForward from "@lucide/svelte/icons/skip-forward";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import Top from "./Top.svelte";
  import Frame from "./Frame.svelte";
  import Timer from "./Timer.svelte";
  import Tiles from "./Tiles.svelte";
  import Answer from "./Answer.svelte";
  import Button from "../ui/Button.svelte";
  import { ROUND_MS, type Engine } from "../lib/engine.svelte";
  import { panelShare, type PanelStat } from "../lib/online.svelte";
  import { pageSlide } from "../lib/slides";
  import type { Item } from "../lib/data.svelte";
  import { shell, askConfirm, confirmState, gallery, openGallery, haptic } from "../lib/ui.svelte";
  import { setGuard } from "../lib/router.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    engine: Engine | null;
    // Nom du mode, ou « Défi du jour n°56 ».
    title: string;
    // Ligne d'accroche de l'écran de départ.
    kicker?: string;
    crowd?: Map<string, PanelStat> | null;
    onquit: () => void;
  }
  let { engine, title, kicker = "", crowd = null, onquit }: Props = $props();

  const setup = $derived(engine?.setup ?? null);
  const phase = $derived(engine?.phase ?? "loading");
  const started = $derived(Boolean(engine && engine.index >= 0));
  const total = $derived(setup?.rounds.length ?? 8);
  const zen = $derived(Boolean(setup?.zen));
  const result = $derived(engine && phase === "answered" ? engine.results[engine.results.length - 1] : null);
  // Verdict lu par les lecteurs d'écran (zone persistante : une zone qui vient d'apparaître
  // n'est pas toujours annoncée).
  const announce = $derived.by(() => {
    if (!result || !setup) return "";
    const verdict = result.correct ? t("game.right") : result.timeout ? t("game.timeout") : t("game.wrong");
    const points = zen ? "" : t("common.points", { n: result.correct ? result.base + result.bonus : 0 });
    const name = setup.people[result.answer]?.name || result.answer;
    const text = result.correct ? t("game.live_right", { verdict, points }) : t("game.live_wrong", { verdict, name, points });
    return text.replace(/\s*\.\s*\.$/, ".");
  });
  const showKeys = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
  let pressed = $state<string | null>(null);
  // La carte réponse arrive juste après la couleur des tuiles.
  let answerShown = $state(false);

  // Plein écran, sans « tirer pour actualiser » qui relancerait la page en pleine case.
  $effect(() => {
    shell.immersive = true;
    const root = document.documentElement;
    root.style.overscrollBehaviorY = "none";
    return () => {
      shell.immersive = false;
      root.style.overscrollBehaviorY = "";
    };
  });

  // Images bloquées (réseau coupé) : on réessaie dès que la connexion revient.
  $effect(() => {
    if (phase !== "stalled" && phase !== "failed") return;
    const again = () => (phase === "stalled" ? engine?.retryRound() : engine?.retry());
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  });

  $effect(() => {
    if (result) {
      const timer = setTimeout(() => (answerShown = true), 380);
      return () => clearTimeout(timer);
    }
    answerShown = false;
  });

  // Une partie commencée ne se quitte pas sans le demander (bouton retour compris).
  $effect(() => {
    if (!engine || !started || phase === "done" || phase === "gone" || phase === "failed") {
      setGuard(null);
      return;
    }
    setGuard(() => confirmQuit());
    return () => setGuard(null);
  });

  // Onglet caché ou fenêtre ouverte : le chrono s'arrête.
  $effect(() => {
    if (!engine || phase !== "playing") return;
    if (document.hidden || confirmState.open || gallery.open) engine.pause();
  });
  $effect(() => {
    const onVisibility = () => {
      if (document.hidden) engine?.pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  });

  async function confirmQuit(): Promise<boolean> {
    if (!engine || !engine.inProgress()) return true;
    if (confirmState.open) return false;
    const wasPlaying = engine.phase === "playing";
    engine.pause();
    const ok = await askConfirm({
      title: t("game.quit_title"),
      // Le défi du jour compte dès la première case : le quitter, c'est perdre sa tentative.
      text: engine.setup.kind === "daily" ? t("game.quit_text_daily") : zen ? t("game.quit_text_zen") : t("game.quit_text"),
      confirm: t("game.quit_confirm"),
      cancel: t("game.quit_cancel"),
      danger: true,
    });
    if (ok) {
      engine.destroy();
      setGuard(null);
    } else if (wasPlaying) {
      engine.resume();
    }
    return ok;
  }

  async function quit(): Promise<void> {
    if (await confirmQuit()) onquit();
  }

  function begin(): void {
    engine?.begin();
  }
  // Partie reprise (défi du jour interrompu) : les cases déjà jouées sont là.
  const resuming = $derived(Boolean(engine && !started && engine.results.length > 0));

  function guess(code: string): void {
    if (!engine || engine.phase !== "playing") return;
    const r = engine.guess(code);
    if (r) haptic(r.correct ? 14 : [24, 50, 24]);
  }

  function next(): void {
    engine?.next();
  }

  function expand(): void {
    if (!engine?.current || !setup) return;
    openGallery([pageSlide(engine.current.item, setup.people)]);
  }

  function onKey(event: KeyboardEvent): void {
    if (!engine || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (confirmState.open || gallery.open) return;
    // event.code : les chiffres marchent aussi en AZERTY, sans Maj.
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || "")?.[1] || (/^[1-9]$/.test(event.key) ? event.key : null);
    if (engine.phase === "playing" && digit) {
      const code = engine.setup.artists[Number(digit) - 1];
      if (code && !engine.used[code]) {
        event.preventDefault();
        pressed = code;
        setTimeout(() => (pressed = null), 140);
        guess(code);
      }
    } else if (engine.phase === "paused" && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      engine.resume();
    } else if (engine.phase === "ready" && !started && (event.key === "Enter" || event.key === " ") && !onControl()) {
      event.preventDefault();
      begin();
    } else if (engine.phase === "answered" && event.key === "Enter" && !onControl()) {
      event.preventDefault();
      next();
    } else if (event.key === "Escape" && (engine.phase === "playing" || engine.phase === "answered")) {
      event.preventDefault();
      quit();
    }
  }

  // Le clavier est sur un bouton ou un lien : Entrée lui revient.
  function onControl(): boolean {
    return Boolean((document.activeElement as Element | null)?.closest?.("button, a, input, select, textarea"));
  }

  // Après une erreur, une autre planche de chacun des deux dessinateurs, de la même époque.
  const compare = $derived.by((): Item[] => {
    if (!result || result.correct || !result.guess || !setup) return [];
    const near = (code: string) =>
      (setup.spares.get(code) ?? [])
        .filter((item) => item.story !== result.item.story)
        .sort((a, b) => Math.abs((a.year ?? 0) - (result.item.year ?? 0)) - Math.abs((b.year ?? 0) - (result.item.year ?? 0)))[0];
    const pair = [near(result.answer), near(result.guess)];
    return pair.every(Boolean) ? pair : [];
  });
  const share = $derived(result && crowd ? panelShare(crowd.get(result.item.id)) : null);
  // Dessinateurs déjà réponse d'une case, avec le verdict de cette case (sauf la case en cours).
  const usedMarks = $derived.by(() => {
    const marks: Record<string, { n: number; correct: boolean }> = {};
    if (!engine) return marks;
    for (const [code, n] of Object.entries(engine.used)) marks[code] = { n, correct: Boolean(engine.results[n - 1]?.correct) };
    return marks;
  });
</script>

<svelte:window onkeydown={onKey} />

<div class="game" class:zen>
  <div class="top">
    <Top {title} index={engine ? (engine.index >= 0 ? engine.index : engine.results.length ? engine.first : -1) : -1} {total} results={engine?.results ?? []} score={engine?.score ?? 0} {zen} onquit={quit} />
  </div>

  <div class="stage">
    <div class="frame-wrap">
      <Frame
        img={started ? (engine?.current?.img ?? null) : null}
        running={phase === "playing"}
        revealed={phase === "answered"}
        loading={started && phase === "loading"}
        slow={Boolean(engine?.loadingSlow)}
        onexpand={expand}
      />

      {#if !started}
        <div class="cover intro" class:trouble={phase === "failed"}>
          {#if phase === "failed"}
            <span class="badge" aria-hidden="true"><ImageOff size={24} strokeWidth={2.2} /></span>
            <h1 class="display">{t("game.images_fail")}</h1>
            <p class="hint">{t("game.images_fail_hint")}</p>
            <Button variant="ink" size="lg" icon={RotateCcw} onclick={() => engine?.retry()}>{t("game.retry")}</Button>
          {:else}
            {#if kicker}<p class="kicker">{kicker}</p>{/if}
            {#if setup?.target !== undefined && setup?.kind === "challenge"}
              <p class="target display num">{formatNumber(setup.target)}<small>{t("common.pts")}</small></p>
              <p class="goal">{t("game.goal")}</p>
              <p class="hint">{t("challenge.text", { n: total })} {t("game.intro", { rounds: total, seconds: ROUND_MS / 1000 })}.</p>
            {:else if resuming}
              <h1 class="display">{t("game.resume_title")}</h1>
              <p class="rules">{t("game.round", { i: (engine?.first ?? 0) + 1, total })}</p>
              <p class="hint">{t("game.resume_hint")}</p>
            {:else}
              <h1 class="display">{t("game.ready")}</h1>
              <p class="goal">{t("game.goal")}</p>
              <p class="rules">{zen ? t("game.intro_zen", { rounds: total }) : t("game.intro", { rounds: total, seconds: ROUND_MS / 1000 })}</p>
              <p class="hint">{zen ? t("game.zen_hint") : t("game.intro_bonus")}</p>
            {/if}
            <div class="go">
              <Button variant="primary" size="lg" icon={Play} busy={phase !== "ready"} disabled={phase !== "ready"} onclick={begin}>
                {setup?.kind === "challenge" ? t("challenge.start") : resuming ? t("game.resume") : t("game.go")}
              </Button>
            </div>
          {/if}
        </div>
      {:else if phase === "stalled"}
        <div class="cover trouble">
          <span class="badge" aria-hidden="true"><ImageOff size={24} strokeWidth={2.2} /></span>
          <h2 class="display">{t("game.images_fail")}</h2>
          <p class="hint">{t("game.images_fail_hint")}</p>
          <div class="trouble-actions">
            <Button variant="ink" size="lg" icon={RotateCcw} onclick={() => engine?.retryRound()}>{t("game.retry")}</Button>
            <Button variant="outline" size="lg" icon={SkipForward} onclick={() => engine?.skipRound()}>{t("game.skip")}</Button>
          </div>
        </div>
      {:else if phase === "paused"}
        <div class="cover paused">
          <h2 class="display">{t("game.paused")}</h2>
          <Button variant="primary" size="lg" icon={Play} onclick={() => engine?.resume()}>{t("game.resume")}</Button>
        </div>
      {/if}
    </div>

    {#if !zen}
      <Timer elapsed={() => engine?.elapsed() ?? 0} running={phase === "playing"} stopped={phase === "answered" || phase === "paused"} out={Boolean(result?.timeout)} />
    {/if}
  </div>

  <div class="side">
    <p class="question">{t("game.question")}</p>
    <div class="controls">
      {#if setup}
        <Tiles
          artists={setup.artists}
          people={setup.people}
          used={usedMarks}
          answer={result ? result.answer : null}
          guess={result ? result.guess : null}
          disabled={phase !== "playing"}
          idle={!started}
          {showKeys}
          {pressed}
          onguess={guess}
        />
      {:else}
        <div class="placeholder" aria-hidden="true">
          {#each Array.from({ length: 9 }) as _, i (i)}<span></span>{/each}
        </div>
      {/if}
      <p class="visually-hidden" aria-live="assertive">{announce}</p>
      {#if result && answerShown && setup}
        <div class="answer-slot">
          <Answer {result} people={setup.people} last={engine?.last ?? false} {zen} {share} {compare} onnext={next} onexpand={expand} oncompare={(i) => setup && openGallery(compare.map((item) => pageSlide(item, setup.people)), i)} />
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .game {
    --tile-h: clamp(58px, 10.6dvh, 92px);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: "top" "stage" "side";
    --row-gap: 10px;
    /* Téléphone debout : la réponse recouvre aussi le minuteur, jamais une partie de lui. */
    --cover-timer: calc(var(--row-gap) + 22px);
    gap: var(--row-gap);
    width: 100%;
    max-width: 640px;
    height: 100dvh;
    margin: 0 auto;
    padding: calc(var(--safe-top) + 8px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);
  }
  .top {
    grid-area: top;
  }
  .stage {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
  }
  .frame-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .side {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
  }
  .question {
    display: none;
    font-weight: 800;
    font-size: 17px;
  }
  .controls {
    position: relative;
  }
  .answer-slot {
    position: absolute;
    left: -2px;
    right: -2px;
    bottom: -2px;
    min-height: calc(100% + 4px + var(--cover-timer));
    display: flex;
    flex-direction: column;
    z-index: 2;
  }
  .placeholder {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .placeholder span {
    height: var(--tile-h);
    border: var(--line) dashed var(--rule);
    border-radius: var(--r-ctl);
    animation: breathe 1.4s var(--ease-io) infinite alternate;
  }
  .cover {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 20px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--paper-2);
    background-image: radial-gradient(var(--dot) 1px, transparent 1.4px);
    background-size: 7px 7px;
    text-align: center;
    animation: cover-in var(--d-page) var(--ease-out) both;
  }
  .cover h1,
  .cover h2 {
    font-size: clamp(44px, 9dvh, 72px);
    line-height: 0.9;
  }
  .goal {
    max-width: 30ch;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.3;
  }
  /* Images bloquées : un titre court, l'explication toujours visible, tout dans le cadre. */
  .trouble {
    justify-content: safe center;
    overflow-y: auto;
    gap: 10px;
  }
  .trouble h1,
  .trouble h2 {
    font-size: clamp(26px, 5dvh, 38px);
    line-height: 1;
  }
  .trouble .hint {
    display: block;
  }
  .trouble .badge {
    width: 44px;
    height: 44px;
    margin: 0;
  }
  .trouble-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .kicker {
    color: var(--ink-2);
    font-size: 15px;
    font-weight: 800;
  }
  .rules {
    margin-top: 4px;
    font-size: 17px;
    font-weight: 800;
  }
  .hint {
    max-width: 30ch;
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.35;
  }
  .target {
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: clamp(56px, 12dvh, 96px);
    line-height: 0.9;
  }
  .target small {
    font-size: 0.32em;
  }
  .go {
    margin-top: 12px;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    margin-bottom: 4px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
  }
  .paused {
    background-color: var(--paper);
  }
  /* Sans chrono, rien à recouvrir au-dessus des dessinateurs. */
  .zen {
    --cover-timer: 0px;
  }

  /* Tablette debout : colonne plus étroite (les planches d'Inducks sont petites, une case
     trop grande flouterait) et réponse sous les dessinateurs. */
  @media (min-width: 600px) and (max-width: 899px) and (min-height: 960px) {
    .game {
      max-width: 580px;
      gap: 12px;
      padding-top: calc(var(--safe-top) + 16px);
      padding-bottom: calc(var(--safe-bottom) + 20px);
    }
    .answer-slot {
      position: static;
      min-height: 0;
      margin-top: 10px;
    }
  }

  /* Téléphone bas (petits écrans, barre du navigateur) : on gagne de la place partout. */
  @media (max-height: 640px) {
    .game {
      --row-gap: 8px;
      padding-top: calc(var(--safe-top) + 6px);
      padding-bottom: calc(var(--safe-bottom) + 8px);
    }
    .hint {
      display: none;
    }
  }

  /* Grand écran, ou téléphone couché : la case à gauche, les dessinateurs à droite. */
  @media (min-width: 900px), (orientation: landscape) and (max-height: 560px) {
    .game {
      grid-template-columns: minmax(0, 1fr) clamp(280px, 36vw, 420px);
      grid-template-rows: auto minmax(0, 1fr);
      grid-template-areas: "top top" "stage side";
      column-gap: 16px;
      max-width: none;
      --cover-timer: 0px;
    }
    .side {
      justify-content: center;
    }
  }
  @media (orientation: landscape) and (max-height: 560px) {
    .game {
      --tile-h: clamp(50px, calc((100dvh - 96px) / 3), 84px);
      row-gap: 6px;
    }
  }
  /* Ordinateur, tablette couchée : un bloc centré, la case pas plus grande qu'il ne faut
     (les planches d'Inducks font 400 pixels de haut). */
  @media (min-width: 900px) and (min-height: 561px) {
    .game {
      --tile-h: clamp(64px, 10.5dvh, 100px);
      grid-template-columns: minmax(0, 620px) minmax(340px, 500px);
      grid-template-rows: auto minmax(0, 780px);
      justify-content: center;
      align-content: center;
      column-gap: clamp(24px, 4vw, 64px);
      row-gap: 18px;
      padding-top: 16px;
      padding-bottom: 24px;
    }
    .question {
      display: block;
    }
    .side {
      justify-content: flex-start;
    }
  }
  /* Le titre de la partie est déjà dans la barre du haut. */
  @media (min-width: 900px) and (min-height: 561px) {
    .intro .kicker {
      display: none;
    }
  }
  /* Assez de hauteur : la réponse s'affiche sous les dessinateurs plutôt que par-dessus. */
  @media (min-width: 900px) and (min-height: 700px) {
    .answer-slot {
      position: static;
      min-height: 0;
      margin-top: 12px;
    }
  }

  @keyframes cover-in {
    from {
      opacity: 0;
    }
  }
  @keyframes breathe {
    to {
      opacity: 0.4;
    }
  }
</style>
