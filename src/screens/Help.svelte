<script lang="ts">
  // Comment jouer : une phrase par jeu, la planche, la série, d'où viennent les images, la vie
  // privée, les crédits, et où écrire.
  import Rich from "../ui/Rich.svelte";
  import BackLink from "../ui/BackLink.svelte";
  import ReportSheet from "../shell/ReportSheet.svelte";
  import { loadMeta } from "../lib/data.svelte";
  import { GAMES } from "../lib/edition";
  import { t, formatDate } from "../lib/i18n.svelte";

  let updated = $state("");
  let writing = $state(false);
  $effect(() => {
    loadMeta()
      .then((m) => (updated = m.generated))
      .catch(() => {});
  });
</script>

<article class="page">
  <header class="head">
    <BackLink fallback="#/moi" />
    <h1 class="title">{t("about.title")}</h1>
    <p class="lede">{t("home.lede")}</p>
    <p class="contact">{t("about.contact")} <button type="button" onclick={() => (writing = true)}>{t("report.title")}</button></p>
  </header>

  <section class="block">
    <h2 class="section-title">{t("about.edition")}</h2>
    <dl class="defs">
      {#each GAMES as game (game.id)}
        <div><dt><i class="ink {game.ink}" aria-hidden="true"></i>{t(`mini.${game.id}.name`)}</dt><dd>{t(`mini.${game.id}.rule`)}</dd></div>
      {/each}
      <div><dt>{t("edition.poster")}</dt><dd>{t("edition.pitch")}</dd></div>
      <div><dt>{t("streak.title")}</dt><dd>{t("about.streak")}</dd></div>
      <div><dt>{t("endless.title")}</dt><dd>{t("endless.lede")}</dd></div>
      <div><dt>{t("past.title")}</dt><dd>{t("past.lede")}</dd></div>
    </dl>
  </section>

  <div class="info">
    <section class="block">
      <h2 class="section-title">{t("about.source")}</h2>
      <p><Rich key="about.source_text">{#snippet inducks()}<a href="https://inducks.org" target="_blank" rel="noopener">Inducks</a>{/snippet}</Rich></p>
      {#if updated}<p>{t("about.updated", { date: formatDate(updated, { day: "numeric", month: "long", year: "numeric" }).replace(/ /g, "\u00a0") })}</p>{/if}
    </section>

    <section class="block">
      <h2 class="section-title">{t("about.privacy")}</h2>
      <p>{t("about.privacy_text")}</p>
    </section>

    <section class="block credits">
      <h2 class="section-title">{t("about.credits")}</h2>
      <p><Rich key="about.credits_1">{#snippet licence()}<a href="https://inducks.org/inducks/COPYING" target="_blank" rel="noopener">{t("about.licence_link")}</a>{/snippet}</Rich></p>
      <p><Rich key="about.credits_2">{#snippet dm()}<a href="https://github.com/bperel/DucksManager" target="_blank" rel="noopener">DucksManager</a>{/snippet}</Rich></p>
      <p>{t("about.credits_3").replace("© ", "©\u00a0")}</p>
    </section>
  </div>
</article>

<ReportSheet bind:open={writing} />

<style>
  .page {
    width: 100%;
    max-width: 720px;
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    padding-bottom: 14px;
    border-bottom: 3px solid var(--ink);
  }
  .title {
    font-family: var(--f-display);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: 800;
    line-height: 0.95;
  }
  .ink {
    display: inline-block;
    width: 14px;
    height: 14px;
    margin-right: 8px;
    border: 2px solid var(--ink);
    border-radius: 50%;
    vertical-align: -1px;
  }
  .y {
    background: var(--print-y);
  }
  .c {
    background: var(--print-c);
  }
  .m {
    background: var(--print-m);
  }
  .k {
    background: var(--print-k);
  }
  .lede {
    margin-top: 8px;
    font-size: 18px;
    line-height: 1.4;
  }
  .contact {
    margin-top: 10px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.45;
  }
  .contact button {
    min-height: 32px;
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .block {
    margin-top: 32px;
  }
  .block p {
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.5;
  }
  .block a {
    color: var(--ink);
    font-weight: 700;
  }
  .section-title {
    font-family: var(--f-display);
    font-size: 28px;
    font-weight: 800;
    line-height: 1;
  }
  /* Les rubriques de fin ont leur filet, comme la liste au-dessus. */
  .info .section-title {
    padding-bottom: 12px;
    border-bottom: var(--line) solid var(--ink);
  }
  .defs {
    margin-top: 12px;
    border-top: var(--line) solid var(--ink);
  }
  .defs > div {
    padding: 10px 0;
    border-bottom: var(--line) solid var(--rule);
  }
  dt {
    font-weight: 800;
  }
  dd {
    margin-top: 2px;
    color: var(--ink-2);
    line-height: 1.4;
  }
  /* Grand écran : la liste en colonnes, les trois rubriques de fin en regard. Les lignes restent
     courtes, c'est le nombre de colonnes qui grandit. */
  @media (min-width: 760px) {
    .page {
      max-width: calc(var(--page-max) + 2 * var(--gutter));
    }
    .lede {
      max-width: 56ch;
    }
    .block {
      margin-top: 40px;
    }
    .defs {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 48px;
    }
    .info {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 36px 48px;
      margin-top: 40px;
    }
    .info > .block {
      margin-top: 0;
    }
    /* Sur deux colonnes, les crédits passent dessous sur toute la largeur : leurs
       paragraphes se répartissent en deux colonnes, lues de haut en bas. */
    .credits {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(3, auto);
      grid-auto-flow: column;
      align-content: start;
      column-gap: 48px;
      grid-column: 1 / -1;
    }
    .credits h2 {
      grid-row: 1;
      grid-column: 1 / -1;
    }
  }
  @media (min-width: 1100px) {
    .info {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .credits {
      display: block;
      grid-column: auto;
    }
  }
</style>
