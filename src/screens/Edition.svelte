<script lang="ts">
  // Une édition passée : les mêmes quatre jeux que ce jour-là, à jouer ou à revoir. Un lien partagé
  // mène ici ; celui du jour même, ou d'un jour pas encore venu chez l'ami, à l'accueil.
  import CalendarX from "@lucide/svelte/icons/calendar-x";
  import { untrack } from "svelte";
  import BackLink from "../ui/BackLink.svelte";
  import Empty from "../ui/Empty.svelte";
  import Button from "../ui/Button.svelte";
  import EditionBoard from "../home/EditionBoard.svelte";
  import { editionNumber, hasEdition } from "../lib/edition";
  import { isDayKey } from "../lib/dates";
  import { progress } from "../lib/progress.svelte";
  import { go } from "../lib/router.svelte";
  import { t, formatDate, capitalize } from "../lib/i18n.svelte";

  let { day }: { day: string } = $props();
  const valid = $derived(isDayKey(day) && hasEdition(day));
  $effect(() => {
    if (untrack(() => valid && day >= progress.today)) go("#/", { replace: true });
  });
</script>

{#if !valid}
  <Empty icon={CalendarX} title={t("past.title")} text={t("mini.missing")}><Button variant="outline" href="#/editions">{t("past.title")}</Button></Empty>
{:else if day < progress.today}
  <div class="page">
    <BackLink fallback="#/editions" />
    <header>
      <h1 class="display">{t("edition.title", { n: editionNumber(day) })}</h1>
      <p>{capitalize(formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</p>
    </header>
    <EditionBoard {day} today={false} />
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
    min-height: 1em;
    font-size: clamp(40px, 11vw, 76px);
    line-height: 1;
  }
  header p {
    font-size: 14px;
    font-weight: 800;
  }
</style>
