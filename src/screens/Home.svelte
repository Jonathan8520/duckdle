<script lang="ts">
  // Accueil : l'édition du jour et ses quatre jeux, puis les parties sans fin.
  import EditionBoard from "../home/EditionBoard.svelte";
  import EndlessRow from "../home/EndlessRow.svelte";
  import LanguageSheet from "../shell/LanguageSheet.svelte";
  import Rich from "../ui/Rich.svelte";
  import { editionNumber, hasEdition } from "../lib/edition";
  import { getState } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { ibbHome } from "../lib/links";
  import { secondsUntilMidnight } from "../lib/dates";
  import { t, formatDate, capitalize, langName } from "../lib/i18n.svelte";

  const today = $derived(progress.today);
  // Tant qu'on n'a jamais joué, l'accueil dit ce qu'est Duckdle.
  const newcomer = $derived.by(() => {
    progress.version;
    const { minis, arcade } = getState();
    return !Object.keys(minis).length && !Object.keys(arcade).length;
  });

  // Compte à rebours jusqu'à la prochaine édition. Minutes arrondies au-dessus : « 0 h 00 » ne
  // s'affiche jamais, la dernière heure se dit en minutes.
  let left = $state(secondsUntilMidnight());
  $effect(() => {
    const timer = setInterval(() => (left = secondsUntilMidnight()), 20_000);
    return () => clearInterval(timer);
  });
  const countdown = $derived.by(() => {
    const minutes = Math.ceil(left / 60);
    if (minutes >= 60) return t("common.time_hm", { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, "0") });
    return t("common.time_m", { m: minutes });
  });

  let languages = $state(false);
</script>

<div class="home">
  <header class="masthead">
    <h1 class="display">{hasEdition(today) ? t("edition.title", { n: editionNumber(today) }) : "Duckdle"}</h1>
    <p class="dateline">
      <span class="date">{capitalize(formatDate(today, { weekday: "long", day: "numeric", month: "long" }))}</span>
      <span class="next"><Rich key="home.next_in">{#snippet time()}<span class="time">{countdown}</span>{/snippet}</Rich></span>
    </p>
  </header>
  {#if newcomer}<p class="intro">{t("home.lede")}</p>{/if}

  <EditionBoard day={today} today />

  <div class="block"><EndlessRow /></div>

  <footer class="foot">
    <p class="ibb"><Rich key="ibb.line">{#snippet site()}<a href={ibbHome()} target="_blank" rel="noopener">InducksButBetter</a>{/snippet}</Rich></p>
    <p>{t("home.credit")}</p>
    <p class="links">
      <a href="#/aide">{t("nav.help")}</a>
      <button type="button" onclick={() => (languages = true)}>{t("nav.language_current", { name: langName() })}</button>
    </p>
  </footer>
</div>

<LanguageSheet bind:open={languages} />

<style>
  .home {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: 4px var(--gutter) 0;
  }
  .masthead {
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
    font-size: clamp(40px, 11vw, 76px);
    line-height: 1;
  }
  .dateline {
    display: flex;
    flex-wrap: wrap;
    gap: 0 12px;
    font-size: 14px;
    line-height: 1.4;
  }
  .date {
    font-weight: 800;
  }
  .next {
    color: var(--ink-2);
  }
  .time {
    white-space: nowrap;
  }
  .intro {
    max-width: 60ch;
    margin: -2px 0 16px;
    font-size: 18px;
    line-height: 1.4;
  }
  .block {
    margin-top: 40px;
  }
  .foot {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 40px;
    padding-top: 14px;
    border-top: var(--line) solid var(--rule);
    color: var(--ink-3);
    font-size: 14px;
    line-height: 1.45;
  }
  .ibb {
    max-width: 60ch;
    color: var(--ink-2);
    font-size: 16px;
  }
  .ibb a {
    color: var(--ink);
    font-weight: 800;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 22px;
  }
  .links a,
  .links button {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  @media (min-width: 900px) {
    .home {
      padding-top: 28px;
    }
    .block {
      margin-top: 56px;
    }
    .foot {
      margin-top: 56px;
    }
  }
</style>
