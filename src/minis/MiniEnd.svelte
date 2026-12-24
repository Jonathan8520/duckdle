<script lang="ts">
  // Fin d'un petit jeu : le résultat, puis l'encre gagnée qui s'imprime sur la planche du jour.
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Share2 from "@lucide/svelte/icons/share-2";
  import House from "@lucide/svelte/icons/house";
  import InfinityIcon from "@lucide/svelte/icons/infinity";
  import Marks from "../ui/Marks.svelte";
  import PrintStrip from "../ui/PrintStrip.svelte";
  import Button from "../ui/Button.svelte";
  import type { MiniId } from "../lib/minis";
  import type { Mark } from "../lib/store";
  import { MINI_TOTAL, inkOf, nextGame, shareText } from "../lib/edition";
  import { loadDaily } from "../lib/data.svelte";
  import { daysBetween } from "../lib/dates";
  import { siteBase } from "../lib/challenge";
  import { href } from "../lib/router.svelte";
  import { progress } from "../lib/progress.svelte";
  import { shareOrCopy, toast } from "../lib/ui.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    id: MiniId;
    day: string;
    late: boolean;
    endless: boolean;
    marks: Mark[];
    score: number;
    // Record d'avant cette partie (parties sans fin).
    record: number;
    fresh: boolean;
    onreplay: () => void;
  }
  let { id, day, late, endless, marks, score, record, fresh, onreplay }: Props = $props();

  let number = $state(0);
  $effect(() => {
    if (endless) return;
    loadDaily().then((d) => (number = daysBetween(d.launch, day) + 1)).catch(() => {});
  });

  // Minuit a pu passer pendant la partie : la suite reste dans la même édition.
  const current = $derived(day === progress.today);
  const total = $derived(MINI_TOTAL[id]);
  const ink = $derived(inkOf(id));
  const next = $derived(nextGame(day));
  const verdict = $derived(score === total ? "perfect" : score >= total - 1 ? "great" : score >= total / 2 ? "good" : "hard");

  async function share(): Promise<void> {
    const text = endless ? t("share.endless", { game: t(`mini.${id}.name`), n: score }) : shareText(day, number);
    const outcome = await shareOrCopy(text, siteBase());
    if (outcome === "copied") toast(t("common.copied"), { tone: "good" });
    else if (outcome === "failed") toast(t("common.share_failed"), { tone: "bad" });
  }
</script>

<div class="end">
  <section class="score {ink}">
    <h1 class="display" tabindex="-1">{t(`mini.${id}.name`)}</h1>
    {#if endless}
      <p class="big display num">{formatNumber(score)}</p>
      <p class="say">{fresh && score > record && score > 0 ? t("end.record") : t("home.record", { n: Math.max(record, score) })}</p>
    {:else}
      <p class="big display num">{t("mini.score", { n: score, total })}</p>
      <Marks {marks} {total} size="lg" stamp={fresh} label={t("mini.score", { n: score, total })} />
      <p class="say">{t(`mini.verdict.${verdict}`)}</p>
    {/if}
  </section>

  {#if endless}
    <div class="acts">
      <Button variant="primary" size="lg" block icon={RotateCcw} onclick={onreplay}>{t("end.replay")}</Button>
      <Button variant="outline" size="lg" block icon={Share2} onclick={share}>{t("end.share")}</Button>
      <Button variant="quiet" block icon={House} href="#/">{t("common.back_home")}</Button>
    </div>
  {:else}
    <div class="strip"><PrintStrip {day} {ink} {fresh} /></div>
    <div class="acts">
      {#if next}
        <Button variant="primary" size="lg" block iconAfter={ArrowRight} href={href(next, current ? "" : day)}>{t(`mini.${next}.name`)}</Button>
        <Button variant="outline" size="lg" block icon={Share2} onclick={share}>{t("edition.share")}</Button>
      {:else}
        <Button variant="primary" size="lg" block icon={Share2} onclick={share}>{t("edition.share")}</Button>
      {/if}
      {#if late}<Button variant="outline" size="lg" block icon={RotateCcw} onclick={onreplay}>{t("end.replay")}</Button>{/if}
      <Button variant="outline" size="lg" block icon={InfinityIcon} href={href(id, "sans-fin")}>{t("endless.play")}</Button>
      <Button variant="quiet" block icon={House} href={current ? "#/" : href("edition", day)}>{!current ? t("nav.back") : t("common.back_home")}</Button>
    </div>
  {/if}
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
    gap: 10px;
  }
  /* Grand écran : le résultat et la planche côte à côte. */
  @media (min-width: 900px) {
    .end:has(.strip) {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      align-items: start;
      gap: 20px 32px;
      max-width: calc(940px + 2 * var(--gutter));
    }
    .strip {
      grid-row: 1 / 3;
      grid-column: 2;
    }
  }
</style>
