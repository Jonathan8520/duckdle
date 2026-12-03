<script lang="ts">
  // Comment jouer : le principe, les points, les modes, d'où viennent les cases, les crédits.
  import Rich from "../ui/Rich.svelte";
  import { loadMeta, type Meta } from "../lib/data.svelte";
  import { groupModes, modeName, modeBlurb } from "../lib/modes";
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
    const named = g ? [...g.selection, ...g.universe, ...g.era, ...g.production].map((m) => ({ label: modeName(m), text: meta ? modeBlurb(m, meta) : "" })) : [];
    return [
      { label: t("daily.title"), text: t("about.daily") },
      { label: t("home.archives.title"), text: t("about.archives") },
      ...named,
      { label: t("home.group.countries"), text: t("about.modes_country") },
      { label: t("home.group.kiosks"), text: t("about.modes_kiosk") },
      { label: t("mode.practice"), text: t("about.practice") },
      { label: t("mode.review"), text: t("about.review") },
      { label: t("atelier.title"), text: t("about.atelier") },
    ];
  });
</script>

<article class="page">
  <header class="head">
    <h1 class="title">{t("about.title")}</h1>
    <p class="lede">{t("home.lede")}</p>
  </header>

  <section class="block">
    <h2 class="section-title">{t("about.rules")}</h2>
    <ol class="steps">
      <li><span class="n display">1</span><p>{t("about.rules_1")}</p></li>
      <li><span class="n display">2</span><p>{t("about.rules_2")}</p></li>
      <li><span class="n display">3</span><p>{t("about.points_1")} {t("about.points_2")}</p></li>
    </ol>
    <p class="muted">{t("about.points_3")}</p>
  </section>

  <section class="block">
    <h2 class="section-title">{t("about.modes")}</h2>
    <dl class="defs">
      {#each items as item (item.label)}
        <div><dt>{item.label}</dt><dd>{capitalize(item.text)}</dd></div>
      {/each}
    </dl>
  </section>

  <section class="block">
    <h2 class="section-title">{t("about.source")}</h2>
    <p><Rich key="about.source_text">{#snippet inducks()}<a href="https://inducks.org" target="_blank" rel="noopener">Inducks</a>{/snippet}</Rich></p>
    {#if meta}<p class="muted">{t("about.updated", { date: formatDate(meta.generated, { day: "numeric", month: "long", year: "numeric" }) })}</p>{/if}
  </section>

  <section class="block">
    <h2 class="section-title">{t("about.privacy")}</h2>
    <p>{t("about.privacy_text")}</p>
  </section>

  <section class="block">
    <h2 class="section-title">{t("about.credits")}</h2>
    <p><Rich key="about.credits_1">{#snippet licence()}<a href="https://inducks.org/inducks/COPYING" target="_blank" rel="noopener">{t("about.licence_link")}</a>{/snippet}</Rich></p>
    <p><Rich key="about.credits_2">{#snippet dm()}<a href="https://github.com/bperel/DucksManager" target="_blank" rel="noopener">DucksManager</a>{/snippet}</Rich></p>
    <p>{t("about.credits_3")}</p>
    <p><a href="https://github.com/jonathan8520/duckdle" target="_blank" rel="noopener">{t("about.source_code", { author: "Jonathan8520" })}</a></p>
  </section>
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
</style>
