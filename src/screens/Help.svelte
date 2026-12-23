<script lang="ts">
  // Comment jouer : l'édition du jour et ses quatre jeux, le grand défi, les modes, d'où viennent les cases, les crédits.
  import Rich from "../ui/Rich.svelte";
  import BackLink from "../ui/BackLink.svelte";
  import { loadMeta, type Meta } from "../lib/data.svelte";
  import { href } from "../lib/router.svelte";
  import { GAMES } from "../lib/edition";
  import { groupModes, homeKiosk, modeName, modeBlurb } from "../lib/modes";
  import { t, formatDate, capitalize } from "../lib/i18n.svelte";

  let meta = $state.raw<Meta | null>(null);
  $effect(() => {
    let alive = true;
    loadMeta()
      .then((m) => alive && (meta = m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  });

  const items = $derived.by(() => {
    const g = meta ? groupModes(meta) : null;
    const kiosk = homeKiosk(meta);
    const named = g ? [...g.selection, ...g.universe, ...g.era].map((m) => ({ label: modeName(m), text: meta ? modeBlurb(m, meta) : "" })) : [];
    const other = g ? [...(kiosk ? [kiosk] : []), ...g.production].map((m) => ({ label: modeName(m), text: meta ? modeBlurb(m, meta) : "" })) : [];
    return [
      ...named,
      { label: t("home.group.countries"), text: t("about.modes_country") },
      ...other,
      { label: t("mode.practice"), text: t("about.practice") },
      { label: t("mode.review"), text: t("about.review") },
      { label: t("atelier.title"), text: t("about.atelier") },
      { label: t("about.medals_label"), text: t("about.medals") },
    ];
  });
</script>

<article class="page">
  <header class="head">
    <BackLink fallback={href("profile")} />
    <h1 class="title">{t("about.title")}</h1>
    <p class="lede">{t("home.lede")}</p>
  </header>

  <section class="block">
    <h2 class="section-title">{t("about.edition")}</h2>
    <dl class="defs">
      {#each GAMES as game (game.id)}
        <div><dt><i class="ink {game.ink}" aria-hidden="true"></i>{t(`mini.${game.id}.name`)}</dt><dd>{t(`mini.${game.id}.rule`)}{#if game.id === "daily"}{" "}{t("about.daily")}{/if}</dd></div>
      {/each}
      <div><dt>{t("endless.title")}</dt><dd>{t("endless.lede")}</dd></div>
      <div><dt>{t("past.title")}</dt><dd>{t("past.lede")}</dd></div>
      <div><dt>{t("streak.title")}</dt><dd>{capitalize(t("about.streak"))}</dd></div>
    </dl>
  </section>

  <section class="block">
    <h2 class="section-title">{t("mini.daily.name")}</h2>
    <ol class="steps">
      <li><span class="n display">1</span><p>{t("about.rules_1")}</p></li>
      <li><span class="n display">2</span><p>{t("about.rules_2")}</p></li>
      <li><span class="n display">3</span><p>{t("about.points_1")} {t("about.points_2")}</p></li>
    </ol>
    <p class="muted keys">{t("about.points_3")}</p>
  </section>

  <section class="block">
    <h2 class="section-title">{t("about.modes")}</h2>
    <dl class="defs">
      {#each items as item (item.label)}
        <div><dt>{item.label}</dt><dd>{capitalize(item.text)}</dd></div>
      {/each}
    </dl>
  </section>

  <div class="info">
    <section class="block">
      <h2 class="section-title">{t("about.source")}</h2>
      <p><Rich key="about.source_text">{#snippet inducks()}<a href="https://inducks.org" target="_blank" rel="noopener">Inducks</a>{/snippet}</Rich></p>
      {#if meta}<p class="muted">{t("about.updated", { date: formatDate(meta.generated, { day: "numeric", month: "long", year: "numeric" }).replace(/ /g, "\u00a0") })}</p>{/if}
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
      <p><a href="https://github.com/jonathan8520/duckdle" target="_blank" rel="noopener">{t("about.source_code", { author: "Jonathan8520" })}</a></p>
    </section>
  </div>
</article>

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
  /* Les rubriques de fin ont leur filet, comme les étapes et les modes au-dessus. */
  .info .section-title {
    padding-bottom: 12px;
    border-bottom: var(--line) solid var(--ink);
  }
  .steps {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 14px;
  }
  .steps li {
    display: flex;
    gap: 14px;
    align-items: flex-start;
  }
  .steps .n {
    display: grid;
    place-items: center;
    flex: none;
    width: 36px;
    height: 36px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--yellow);
    color: var(--on-yellow);
    font-size: 22px;
  }
  .steps p {
    margin-top: 4px;
    color: var(--ink);
  }
  .muted {
    color: var(--ink-3);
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
  /* Grand écran : les étapes côte à côte, les modes en colonnes, les trois rubriques de fin
     en regard. Les lignes restent courtes, c'est le nombre de colonnes qui grandit. */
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
    .steps {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0;
      border-top: var(--line) solid var(--ink);
    }
    .steps li {
      flex-direction: column;
      gap: 12px;
      padding: 16px 20px 18px;
      border-right: var(--line) solid var(--rule);
      border-bottom: var(--line) solid var(--rule);
    }
    .steps li:first-child {
      padding-left: 0;
    }
    .steps li:last-child {
      padding-right: 0;
      border-right: 0;
    }
    .steps p {
      margin-top: 0;
    }
    .keys {
      max-width: 75ch;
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
    .defs,
    .info {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .credits {
      display: block;
      grid-column: auto;
    }
  }
  /* Le raccourci clavier ne concerne que les écrans avec souris et clavier. */
  @media not ((hover: hover) and (pointer: fine)) {
    .keys {
      display: none;
    }
  }
</style>
