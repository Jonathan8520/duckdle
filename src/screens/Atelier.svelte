<script lang="ts" module>
  // Dernière recherche, et longueur de liste déjà montrée : gardées quand on revient à l'atelier
  // (la page se rouvre là où on l'avait laissée).
  let lastQuery = "";
  let lastLimit = 0;
</script>

<script lang="ts">
  // L'atelier : chaque dessinateur du jeu, avec quelques planches à regarder en grand, pour
  // apprendre son trait. Les grands noms d'abord, puis les plus publiés.
  import Search from "@lucide/svelte/icons/search";
  import X from "@lucide/svelte/icons/x";
  import CloudOff from "@lucide/svelte/icons/cloud-off";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Button from "../ui/Button.svelte";
  import Avatar from "../ui/Avatar.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import Empty from "../ui/Empty.svelte";
  import { loadArtists, loadGallery, loadTitles, lifeSpan, titleOf, type Gallery, type People } from "../lib/data.svelte";
  import { captions, pageSlide } from "../lib/slides";
  import { openGallery } from "../lib/ui.svelte";
  import { ibbArtist } from "../lib/links";
  import { t, countryName, orOffline } from "../lib/i18n.svelte";

  const SAMPLES = 8;
  const STEP = 24;

  let people = $state.raw<People>({});
  let gallery = $state.raw<Gallery | null>(null);
  let failed = $state(false);
  let attempt = $state(0);
  let query = $state(lastQuery);
  let limit = $state(Math.max(STEP, lastLimit));

  $effect(() => {
    attempt;
    let alive = true;
    failed = false;
    Promise.all([loadArtists(), loadGallery()])
      .then(([p, g]) => {
        if (!alive) return;
        people = p;
        gallery = g;
      })
      .catch(() => alive && (failed = true));
    return () => {
      alive = false;
    };
  });
  $effect(() => {
    void loadTitles();
  });

  // Le réseau revient : on recharge ce qui avait échoué, sans attendre un geste.
  $effect(() => {
    const again = () => failed && (attempt += 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  });

  $effect(() => {
    lastQuery = query;
    lastLimit = limit;
  });

  const fold = (text: string) =>
    text
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();

  // Quelques planches prises sur toute la carrière, de la plus ancienne à la plus récente.
  const spread = <T,>(list: T[]): T[] => (list.length <= SAMPLES ? list : Array.from({ length: SAMPLES }, (_, k) => list[Math.floor((k * list.length) / SAMPLES)]));

  const artists = $derived(
    (gallery?.codes ?? []).map((code) => {
      const artist = people[code];
      return {
        code,
        artist,
        name: artist?.name ?? code,
        pages: spread(gallery!.pages.get(code) ?? []),
        about: [countryName(artist?.country), lifeSpan(artist)].filter(Boolean).join(" · "),
        search: fold([artist?.name ?? "", code, ...(artist?.aka ?? [])].join(" ")),
      };
    }),
  );
  const matches = $derived.by(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return words.length ? artists.filter((a) => words.every((w) => a.search.includes(w))) : artists;
  });
  const shown = $derived(matches.slice(0, limit));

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

  const caption = captions(titleOf, (code) => people[code]?.name ?? code);
  const open = (a: (typeof artists)[number], index: number): void => openGallery(a.pages.map((row) => pageSlide(caption(row))), index);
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
      <label class="search">
        <Search size={20} strokeWidth={2.4} aria-hidden="true" />
        <input type="search" bind:value={query} placeholder={t("atelier.search")} aria-label={t("atelier.search")} autocomplete="off" spellcheck="false" enterkeyhint="search" />
        {#if query}
          <button class="clear" type="button" onclick={() => (query = "")} aria-label={t("common.clear")}><X size={18} strokeWidth={2.6} aria-hidden="true" /></button>
        {/if}
      </label>
    </div>

    {#if gallery && !matches.length}<p class="none" role="status">{t("atelier.no_match")}</p>{/if}

    <ol class="artists" aria-busy={!gallery}>
      {#if !gallery}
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
                {#if a.about}<p class="meta">{a.about}</p>{/if}
              </div>
              <a class="more" href={ibbArtist(a.code)} target="_blank" rel="noopener">{t("atelier.card")}<span class="visually-hidden">, {a.name}</span></a>
            </div>
            <ul class="pages">
              {#each a.pages.slice(0, 5) as row, k (row[0])}
                <li>
                  <button class="page-thumb" type="button" onclick={() => open(a, k)} aria-label={t("atelier.page_n", { k: k + 1, total: a.pages.length, name: a.name })}>
                    <ComicImage image={row[2]} position="50% 45%" zoom={1.15} />
                  </button>
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      {/if}
    </ol>
    {#if gallery && shown.length < matches.length}<div class="sentinel" use:more aria-hidden="true"></div>{/if}
  </div>
{/if}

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
    margin: 0 calc(-1 * var(--gutter));
    padding: calc(10px + var(--safe-top)) var(--gutter) 12px;
    border-top: 3px solid var(--ink);
    border-bottom: var(--line) solid var(--ink);
    background: var(--paper);
  }
  .search {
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
  .none {
    margin-top: 20px;
    color: var(--ink-2);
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
  .more {
    display: inline-flex;
    align-items: center;
    flex: none;
    min-height: 44px;
    color: var(--ink-2);
    font-size: 15px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  @media (hover: hover) {
    .more:hover {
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
  @media (max-width: 380px) {
    .pages {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .pages > :nth-child(4) {
      display: none;
    }
  }
  @media (min-width: 720px) {
    .search {
      max-width: 520px;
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
