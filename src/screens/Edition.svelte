<script lang="ts">
  // Une édition passée : les mêmes quatre jeux que ce jour-là, à jouer ou à revoir.
  import CalendarX from "@lucide/svelte/icons/calendar-x";
  import BackLink from "../ui/BackLink.svelte";
  import Empty from "../ui/Empty.svelte";
  import Button from "../ui/Button.svelte";
  import EditionBoard from "../home/EditionBoard.svelte";
  import { allPeople, loadDaily, loadMeta, type Daily, type Meta, type People } from "../lib/data.svelte";
  import { hasEdition } from "../lib/edition";
  import { modeNameById } from "../lib/modes";
  import { daysBetween, isDayKey } from "../lib/dates";
  import { progress } from "../lib/progress.svelte";
  import { href } from "../lib/router.svelte";
  import { t, formatDate, capitalize } from "../lib/i18n.svelte";

  let { day }: { day: string } = $props();
  let daily = $state.raw<Daily | null>(null);
  let meta = $state.raw<Meta | null>(null);
  let people = $state.raw<People>({});
  $effect(() => {
    loadDaily().then((d) => (daily = d)).catch(() => {});
    loadMeta().then((m) => (meta = m)).catch(() => {});
    allPeople().then((p) => (people = p)).catch(() => {});
  });
  const valid = $derived(isDayKey(day) && hasEdition(day) && day <= progress.today);
  const number = $derived(daily ? daysBetween(daily.launch, day) + 1 : null);
  const game = $derived(daily?.days?.[day] ?? null);
</script>

{#if !valid}
  <Empty icon={CalendarX} title={t("past.title")} text={t("mini.missing")}><Button variant="outline" href={href("archive")}>{t("past.title")}</Button></Empty>
{:else}
  <div class="page">
    <BackLink fallback={href("archive")} />
    <header>
      <h1 class="display">{number ? t("edition.title", { n: number }) : ""}</h1>
      <p>{capitalize(formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</p>
    </header>
    <EditionBoard {day} today={day === progress.today} {number} theme={game ? modeNameById(meta, game.mode) : ""} {people} />
  </div>
{/if}

<style>
  .page {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 2px 20px;
    margin-bottom: 14px;
    padding-bottom: 10px;
    border-bottom: 3px solid var(--ink);
  }
  h1 {
    min-height: 0.9em;
    font-size: clamp(40px, 11vw, 76px);
    line-height: 0.9;
  }
  header p {
    font-size: 14px;
    font-weight: 800;
  }
</style>
