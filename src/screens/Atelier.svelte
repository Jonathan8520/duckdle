<script lang="ts" module>
  // Dernière recherche, et longueur de liste déjà montrée : gardées quand on change de mode ou
  // qu'on revient à l'atelier (la page se rouvre là où on l'avait laissée).
  let lastQuery = "";
  let lastLimit = 0;
</script>

<script lang="ts">
  // L'atelier : les dessinateurs d'un mode, chacun avec quelques planches à regarder en grand,
  // pour apprendre leur trait avant de jouer.
  import Search from "@lucide/svelte/icons/search";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import Play from "@lucide/svelte/icons/play";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import X from "@lucide/svelte/icons/x";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Button from "../ui/Button.svelte";
  import Avatar from "../ui/Avatar.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import ModePicker from "../ui/ModePicker.svelte";
  import Empty from "../ui/Empty.svelte";
  import { loadMeta, loadMode, allPeople, loadTitles, lifeSpan, artistUrl, type Meta, type ModeData, type People, type Item } from "../lib/data.svelte";
  import { findMode, modeShelves, modeName } from "../lib/modes";
  import { artistStats, MIN_ARTIST_ATTEMPTS } from "../lib/online.svelte";
  import { pageSlide } from "../lib/slides";
  import { openGallery, recall } from "../lib/ui.svelte";
  import { savedMode } from "../lib/prefs";
  import { href, silentReplace } from "../lib/router.svelte";
  import { t, countryName, orOffline } from "../lib/i18n.svelte";
  import { untrack } from "svelte";

  let { modeId = "" }: { modeId?: string } = $props();

  const SAMPLES = 8;
  const STEP = 24;

  let meta = $state.raw<Meta | null>(null);
  let people = $state.raw<People>({});
  let data = $state.raw<ModeData | null>(null);
  let crowd = $state.raw(new Map<string, { attempts: number; found: number }>());
  let failed = $state(false);
  // Les planches du mode n'arrivent pas : l'en-tête et le choix du mode restent là.
  let modeFailed = $state(false);
  let attempt = $state(0);
  let modeAttempt = $state(0);
  // Le mode de l'adresse, sinon celui qu'on regardait dans l'atelier, sinon celui de la partie libre.
  let current = $state(untrack(() => modeId) || recall.atelier || savedMode());
  let query = $state(lastQuery);
  let limit = $state(untrack(() => current) === recall.atelier ? Math.max(STEP, lastLimit) : STEP);
  let picking = $state(false);

  $effect(() => {
    attempt;
    let alive = true;
    failed = false;
    Promise.all([loadMeta(), allPeople(), loadTitles()])
      .then(([m, p]) => {
        if (!alive) return;
        meta = m;
        people = p;
        if (!findMode(m, current)) {
          // Mode inconnu ou retiré : Débutant, et l'adresse le dit.
          current = findMode(m, "debutant") ? "debutant" : m.modes[0].id;
          if (modeId) silentReplace(href("atelier", current));
        }
      })
      .catch(() => alive && (failed = true));
    artistStats().then((stats) => alive && (crowd = stats));
    return () => {
      alive = false;
    };
  });

  // Le mode choisi : ses dessinateurs et leurs planches.
  $effect(() => {
    const id = current;
    modeAttempt;
    if (!meta) return;
    let alive = true;
    data = null;
    modeFailed = false;
    loadMode(id)
      .then((d) => alive && (data = d))
      .catch(() => alive && (modeFailed = true));
    return () => {
      alive = false;
    };
  });

  // Le réseau revient : on recharge ce qui avait échoué, sans attendre un geste.
  $effect(() => {
    const again = () => {
      if (failed) attempt += 1;
      else if (modeFailed) modeAttempt += 1;
    };
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  });

  $effect(() => {
    lastQuery = query;
  });
  $effect(() => {
    lastLimit = limit;
    if (meta) recall.atelier = current;
  });

  const mode = $derived(findMode(meta, current));
  const shelves = $derived(modeShelves(meta));

  const fold = (text: string) =>
    text
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();

  // Des planches d'histoires différentes, prises sur toute la liste plutôt que les premières.
  function samples(items: Item[]): Item[] {
    const seen = new Set<string>();
    const distinct = items.filter((item) => !seen.has(item.story) && seen.add(item.story));
    if (distinct.length <= SAMPLES) return distinct;
    return Array.from({ length: SAMPLES }, (_, k) => distinct[Math.floor((k * distinct.length) / SAMPLES)]);
  }

  const artists = $derived.by(() => {
    if (!data) return [];
    return data.artists.map((code, i) => {
      const artist = people[code];
      const items = data!.byArtist.get(code) || [];
      return {
        code,
        artist,
        name: artist?.name || code,
        count: data!.counts?.[i] || items.length,
        pages: samples(items),
        search: fold([artist?.name || "", code, ...(artist?.aka || [])].join(" ")),
      };
    });
  });

  const matches = $derived.by(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return words.length ? artists.filter((a) => words.every((w) => a.search.includes(w))) : artists;
  });
  const shown = $derived(matches.slice(0, limit));

  function pick(next: { id: string }): void {
    current = next.id;
    limit = STEP;
    silentReplace(href("atelier", next.id));
    window.scrollTo({ top: 0 });
  }

  // La suite de la liste arrive quand on approche du bas.
  function more(node: HTMLElement) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) limit += STEP;
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  function details(a: (typeof artists)[number]): string {
    return [countryName(a.artist?.country), lifeSpan(a.artist), t("atelier.stories", { n: a.count })].filter(Boolean).join(" · ");
  }

  function recognized(code: string): string {
    const stat = crowd.get(code);
    if (!stat || stat.attempts < MIN_ARTIST_ATTEMPTS) return "";
    return t("atelier.recognized", { percent: t("stats.percent", { n: Math.round((100 * stat.found) / stat.attempts) }) });
  }

  function open(a: (typeof artists)[number], index: number): void {
    openGallery(
      a.pages.map((item) => pageSlide(item, people)),
      index,
    );
  }

  const elsewhere = $derived(current !== "tous" && findMode(meta, "tous") ? findMode(meta, "tous") : null);
</script>

{#if failed}
  <Empty icon={CloudOff} title={t("problem.title")} text={orOffline(t("problem.network"))}>
    <Button variant="ink" icon={RotateCcw} onclick={() => (attempt += 1)}>{t("game.retry")}</Button>
  </Empty>
{:else}
  <div class="page">
    <header class="head">
      <h1 class="title">{t("atelier.title")}</h1>
      <p class="lede">{t("atelier.lede")}</p>
    </header>

    <div class="tools">
      <button class="picker" type="button" onclick={() => (picking = true)} aria-haspopup="dialog" aria-label={mode ? `${t("free.change", { mode: modeName(mode) })}, ${t("common.artists", { n: mode.artists })}` : t("free.pick")}>
        <span class="thumb" aria-hidden="true">{#if mode?.cover}<ComicImage image={mode.cover} position="50% 58%" zoom={1.5} />{/if}</span>
        <span class="picked">
          <span class="picked-name">{mode ? modeName(mode) : ""}</span>
          <span class="picked-count">{mode ? t("common.artists", { n: mode.artists }) : ""}</span>
        </span>
        <ChevronDown size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <label class="search">
        <Search size={20} strokeWidth={2.4} aria-hidden="true" />
        <input type="search" bind:value={query} placeholder={t("atelier.search")} aria-label={t("atelier.search")} autocomplete="off" spellcheck="false" enterkeyhint="search" />
        {#if query}
          <button class="clear" type="button" onclick={() => (query = "")} aria-label={t("common.clear")}><X size={18} strokeWidth={2.6} aria-hidden="true" /></button>
        {/if}
      </label>
      {#if mode}
        <a class="go" href={href("play", mode.id)}>
          <Play size={18} strokeWidth={2.4} aria-hidden="true" />
          <span>{t("atelier.play", { mode: modeName(mode) })}</span>
        </a>
      {/if}
    </div>

    {#if data && !matches.length}
      <p class="none" role="status">
        {t("atelier.no_match")}
        {#if elsewhere}<button class="link" type="button" onclick={() => pick(elsewhere)}>{t("atelier.search_all")}</button>{/if}
      </p>
    {/if}

    {#if modeFailed}
      <div class="trouble" role="alert">
        <CloudOff size={24} strokeWidth={2.2} aria-hidden="true" />
        <p>{orOffline(t("problem.network"))}</p>
        <Button variant="ink" icon={RotateCcw} onclick={() => (modeAttempt += 1)}>{t("game.retry")}</Button>
      </div>
    {:else}
    <ol class="artists" aria-busy={!data}>
      {#if !data}
        {#each { length: 4 } as _, i (i)}
          <li class="artist ghost" aria-hidden="true">
            <div class="who"><span class="ghost-face"></span><span class="ghost-line"></span></div>
            <div class="pages">{#each { length: 5 } as _, k (k)}<span class="page-thumb"></span>{/each}</div>
          </li>
        {/each}
      {:else}
        {#each shown as a, i (a.code)}
          <li class="artist" style:--i={Math.min(i, 8)}>
            <div class="who">
              <Avatar artist={a.artist} size={48} />
              <div class="id">
                <h2 class="name">{a.name}</h2>
                <p class="meta">{details(a)}</p>
                {#if recognized(a.code)}<p class="crowd">{recognized(a.code)}</p>{/if}
              </div>
              <a class="more" href={artistUrl(a.code)} target="_blank" rel="noopener" aria-label={t("atelier.more", { name: a.name })} title={t("atelier.more", { name: a.name })}>
                <ExternalLink size={18} strokeWidth={2.4} aria-hidden="true" />
              </a>
            </div>
            {#if a.pages.length}
              <ul class="pages">
                {#each a.pages.slice(0, 5) as item, k (item.id)}
                  <li>
                    <button class="page-thumb" type="button" onclick={() => open(a, k)} aria-label={t("atelier.page_n", { k: k + 1, total: a.pages.length, name: a.name })}>
                      <ComicImage image={item.image} position="50% 45%" zoom={1.15} />
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      {/if}
    </ol>
    {/if}
    {#if data && shown.length < matches.length}
      <div class="sentinel" use:more aria-hidden="true"></div>
    {/if}
    {#if data && matches.length}
      <p class="count">{t("atelier.in_mode", { count: `${t("common.artists", { n: matches.length })} · ${t("atelier.stories", { n: matches.reduce((sum, a) => sum + a.count, 0) })}` })}</p>
    {/if}
  </div>
{/if}

<ModePicker bind:open={picking} title={t("free.pick")} {shelves} {current} onpick={pick} />

<style>
  .page {
    width: 100%;
    max-width: calc(var(--page-max) + 2 * var(--gutter));
    margin: 0 auto;
    padding: var(--page-top) var(--gutter) 0;
  }
  .head {
    padding-bottom: 14px;
  }
  .title {
    font-family: var(--f-display);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: 800;
    line-height: 0.95;
  }
  .lede {
    max-width: 52ch;
    margin-top: 8px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .tools {
    position: sticky;
    top: 0;
    z-index: 5;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    margin: 0 calc(-1 * var(--gutter));
    padding: calc(10px + var(--safe-top)) var(--gutter) 12px;
    border-top: 3px solid var(--ink);
    border-bottom: var(--line) solid var(--ink);
    background: var(--paper);
  }
  .picker {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    height: 52px;
    padding: 0 12px 0 6px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    text-align: left;
    transition: background-color var(--d-state) var(--ease-out);
  }
  .thumb {
    flex: none;
    width: 38px;
    height: 38px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
  }
  .picked {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    line-height: 1.2;
  }
  .picked-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 800;
    font-size: 16px;
  }
  .picked-count {
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
  }
  .search {
    grid-column: 1 / -1;
    position: relative;
    display: flex;
    align-items: center;
    height: 48px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
  }
  .search > :global(svg) {
    position: absolute;
    left: 14px;
    color: var(--ink-3);
    pointer-events: none;
  }
  .search input {
    width: 100%;
    height: 100%;
    padding: 0 44px;
    border: 0;
    border-radius: inherit;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: 16px;
    outline: none;
  }
  .search input::-webkit-search-cancel-button {
    display: none;
  }
  .search input::placeholder {
    color: var(--ink-3);
  }
  .search:has(input:focus-visible) {
    outline: 2.5px solid var(--blue);
    outline-offset: 2px;
  }
  .clear {
    position: absolute;
    right: 6px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: var(--ink-2);
  }
  .go {
    grid-row: 1;
    grid-column: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 52px;
    height: 52px;
    border-radius: var(--r-ctl);
    background: var(--ink);
    color: var(--paper);
    font-weight: 800;
    font-size: 15px;
    text-decoration: none;
    box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.35);
    transition: transform var(--d-press) var(--ease-out);
  }
  .go :global(svg) {
    flex: none;
    fill: currentColor;
  }
  .go span {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .go:active {
    transform: translateY(1px);
  }
  @media (hover: hover) {
    .picker:hover {
      background: var(--paper-2);
    }
  }
  .none {
    margin-top: 20px;
    color: var(--ink-2);
  }
  .link {
    color: var(--ink);
    font-weight: 800;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .artists {
    display: grid;
    gap: 0;
  }
  .artist {
    padding: 16px 0 18px;
    border-bottom: var(--line) solid var(--rule);
    animation: rise 320ms calc(var(--i) * 30ms) var(--ease-out) both;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .id {
    flex: 1;
    min-width: 0;
  }
  .name {
    font-size: 18px;
    font-weight: 800;
    line-height: 1.2;
  }
  .meta {
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.35;
  }
  .crowd {
    color: var(--blue);
    font-size: 13px;
    font-weight: 800;
  }
  .more {
    display: grid;
    place-items: center;
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    color: var(--ink-2);
    transition: background-color var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .more:hover {
      background: var(--paper-2);
      color: var(--ink);
    }
  }
  .pages {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin-top: 12px;
  }
  /* La cinquième planche ne sort que sur une fiche assez large (grand écran). */
  .pages > :nth-child(n + 5) {
    display: none;
  }
  .page-thumb {
    display: block;
    width: 100%;
    aspect-ratio: 3 / 4;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
    cursor: zoom-in;
    transition: transform var(--d-press) var(--ease-out);
  }
  .page-thumb:active {
    transform: scale(0.98);
  }
  @media (hover: hover) {
    .page-thumb:hover {
      outline: 3px solid var(--yellow);
      outline-offset: 0;
    }
  }
  .ghost .page-thumb {
    border-color: var(--rule);
    cursor: default;
  }
  .ghost-face {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--paper-2);
  }
  .ghost-line {
    width: 40%;
    height: 16px;
    border-radius: 4px;
    background: var(--paper-2);
  }
  .ghost {
    animation: breathe 1.4s var(--ease-io) infinite alternate;
  }
  .sentinel {
    height: 1px;
  }
  .count {
    margin-top: 16px;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
  }
  @media (max-width: 380px) {
    .pages {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .pages > :nth-child(4) {
      display: none;
    }
  }
  @media (min-width: 720px) {
    .tools {
      grid-template-columns: minmax(0, 300px) minmax(0, 1fr) auto;
    }
    .search {
      grid-column: auto;
      height: 52px;
    }
    .go {
      grid-row: auto;
      grid-column: auto;
      width: auto;
      padding: 0 18px;
    }
    .go span {
      position: static;
      width: auto;
      height: auto;
      overflow: visible;
      clip-path: none;
    }
    .artist {
      display: grid;
      grid-template-columns: minmax(0, 300px) minmax(0, 1fr);
      gap: 20px;
      align-items: center;
    }
    .pages {
      margin-top: 0;
    }
  }
  @media (min-width: 900px) {
    .tools {
      margin: 0;
      padding-left: 0;
      padding-right: 0;
    }
  }
  /* Grand écran : deux dessinateurs par ligne, chacun avec ses planches sous son nom. Les
     planches d'une même ligne restent alignées en bas, même si un nom prend deux lignes. */
  @media (min-width: 960px) {
    .artists {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 48px;
    }
    .artist {
      container: artist / inline-size;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 12px;
    }
    .pages {
      margin-top: auto;
    }
  }
  @container artist (min-width: 620px) {
    .pages {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
    .pages > :nth-child(5) {
      display: block;
    }
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  @keyframes breathe {
    to {
      opacity: 0.5;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .artist,
    .ghost {
      animation: none;
    }
  }
  .trouble {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 48px 0;
    color: var(--ink-2);
    text-align: center;
  }
  /* Téléphone couché : la barre d'outils ne reste plus collée en haut, le titre rétrécit. */
  @media (max-height: 500px) {
    .tools {
      position: static;
    }
    .title {
      font-size: 40px;
    }
    .lede {
      display: none;
    }
  }
</style>
