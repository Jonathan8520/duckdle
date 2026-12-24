<script lang="ts">
  // Fin d'un jeu : le résultat, l'encre gagnée qui s'imprime sur la planche du jour, un seul gros
  // bouton pour la suite, et les planches à revoir.
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Share2 from "@lucide/svelte/icons/share-2";
  import Marks from "../ui/Marks.svelte";
  import PrintStrip from "../ui/PrintStrip.svelte";
  import Button from "../ui/Button.svelte";
  import Recap from "./Recap.svelte";
  import type { GameId, Row } from "../lib/minis";
  import type { Mark } from "../lib/store";
  import type { Round } from "../lib/rounds";
  import type { Caption } from "../lib/slides";
  import { inkOf, nextGame, tally } from "../lib/edition";
  import { shareEdition, shareEndless } from "../lib/share";
  import { go, href } from "../lib/router.svelte";
  import { progress, streak } from "../lib/progress.svelte";
  import { accountsOpen, session } from "../lib/online.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    id: GameId;
    day: string;
    late: boolean;
    endless: boolean;
    marks: Mark[];
    picks: (number | null)[];
    rounds: Round[];
    first?: Row;
    caption: Caption;
    nameOf: (code: string) => string;
    // Record d'avant cette partie (parties sans fin).
    record: number;
    fresh: boolean;
    onreplay: () => void;
  }
  let { id, day, late, endless, marks, picks, rounds, first, caption, nameOf, record, fresh, onreplay }: Props = $props();

  // Minuit a pu passer pendant la partie : la suite reste dans la même édition.
  const current = $derived(day === progress.today);
  const ink = $derived(inkOf(id));
  const next = $derived.by(() => {
    progress.version;
    return nextGame(day);
  });
  const result = $derived(tally(marks));
  const verdict = $derived(!result.total ? "" : result.n === result.total ? "perfect" : result.n >= result.total - 1 ? "great" : result.n >= result.total / 2 ? "good" : "hard");

  // Le jeu suivant prend la place de celui-ci dans l'historique : un seul retour ramène à l'accueil,
  // et non à travers les quatre écrans de fin.
  function follow(event: MouseEvent): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !next) return;
    event.preventDefault();
    go(href(next, current ? "" : day), { replace: true });
  }

  // Trois jours de suite sans compte : le moment de dire que la série ne tient qu'à cet appareil.
  let open = $state(false);
  const atRisk = $derived(fresh && !endless && !late && !session.user && streak() >= 3);
  $effect(() => {
    if (atRisk) accountsOpen().then((value) => (open = value));
  });
</script>

<div class="end">
  <section class="score {ink}">
    <h1 class="display" tabindex="-1">{t(`mini.${id}.name`)}</h1>
    {#if endless}
      <p class="big display num">{formatNumber(result.n)}</p>
      <p class="say">{fresh && result.n > record ? t("end.record") : t("home.record", { n: Math.max(record, result.n) })}</p>
    {:else}
      <p class="big display num">{t("mini.score", { n: result.n, total: result.total })}</p>
      <Marks {marks} total={marks.length} size="lg" stamp={fresh} label={t("mini.score", { n: result.n, total: result.total })} />
      {#if verdict}<p class="say">{t(`mini.verdict.${verdict}`)}</p>{/if}
    {/if}
  </section>

  {#if !endless && fresh}<div class="strip"><PrintStrip {day} {ink} {fresh} /></div>{/if}

  <div class="acts">
    {#if endless}
      <Button variant="primary" size="lg" block icon={RotateCcw} onclick={onreplay}>{t("end.replay")}</Button>
    {:else if next}
      <Button variant="primary" size="lg" block iconAfter={ArrowRight} href={href(next, current ? "" : day)} onclick={follow}>{t(`mini.${next}.name`)}</Button>
    {:else}
      <Button variant="primary" size="lg" block icon={Share2} onclick={() => shareEdition(day)}>{t("edition.share")}</Button>
    {/if}
    {#if atRisk && open}<p class="risk">{t("streak.at_risk")} <a href="#/moi">{t("streak.save")}</a></p>{/if}
    <p class="links">
      {#if endless}
        {#if result.n}<button type="button" onclick={() => shareEndless(id, result.n)}>{t("end.share")}</button>{/if}
      {:else}
        {#if late}<button type="button" onclick={onreplay}>{t("end.replay")}</button>{/if}
        <a href={href(id, "sans-fin")}>{t("endless.play")}</a>
      {/if}
      {#if id === "artist"}<a href="#/atelier">{t("atelier.title")}</a>{/if}
      <a href={endless || current ? "#/" : href("edition", day)}>{endless || current ? t("common.back_home") : t("nav.back")}</a>
    </p>
  </div>

  {#if picks.length === marks.length && marks.length}<div class="pages"><Recap {rounds} {marks} {picks} {first} {caption} {nameOf} /></div>{/if}
</div>

<style>
  .end {
    display: grid;
    gap: 16px;
    width: 100%;
    max-width: calc(560px + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .score {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 20px 16px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--print);
    color: var(--on-print);
    text-align: center;
  }
  .k {
    --print: var(--print-k);
    --on-print: var(--on-print-k);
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
  h1 {
    font-size: 28px;
  }
  .big {
    font-size: clamp(56px, 17vw, 88px);
    line-height: 0.9;
  }
  .say {
    max-width: 36ch;
    font-size: 17px;
    font-weight: 700;
    line-height: 1.3;
  }
  .score :global(.marks) {
    padding: 6px;
    border-radius: 9px;
    background: #fbf8f1;
    --ink: #16130e;
    --ink-3: #6b6457;
    --blue: #1f4e8c;
    --on-blue: #fff;
    --red: #b3372b;
    --red-wash: #f4dcd6;
  }
  .acts {
    display: grid;
    gap: 8px;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 22px;
  }
  .links a,
  .links button,
  .risk a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--ink);
    font-size: 16px;
    font-weight: 700;
    text-decoration: underline;
    text-decoration-thickness: 1.5px;
    text-underline-offset: 4px;
  }
  .risk {
    color: var(--ink-2);
    font-size: 15px;
    text-align: center;
  }
  .risk a {
    min-height: 0;
    font-size: inherit;
  }
  .pages {
    margin-top: 14px;
  }
  /* Grand écran : le résultat et la planche côte à côte. */
  @media (min-width: 900px) {
    .end:has(.strip) {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      grid-template-rows: auto auto 1fr;
      align-items: start;
      gap: 20px 40px;
      max-width: calc(980px + 2 * var(--gutter));
    }
    .strip {
      grid-row: 1 / 4;
      grid-column: 2;
    }
    .pages {
      grid-column: 1;
    }
  }
</style>
