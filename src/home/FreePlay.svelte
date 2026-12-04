<script lang="ts">
  // Partie libre : le dernier mode choisi, à relancer d'un geste ; le nom ouvre la liste.
  import Play from "@lucide/svelte/icons/play";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ComicImage from "../ui/ComicImage.svelte";
  import ModePicker from "../ui/ModePicker.svelte";
  import type { ModeInfo } from "../lib/data.svelte";
  import { modeName, type Shelf } from "../lib/modes";
  import { href } from "../lib/router.svelte";
  import { saveMode } from "../lib/prefs";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    mode: ModeInfo;
    groups: Shelf[];
    onpick: (mode: ModeInfo) => void;
  }
  let { mode, groups, onpick }: Props = $props();
  let picking = $state(false);

  function pick(next: ModeInfo): void {
    saveMode(next.id);
    onpick(next);
  }
</script>

<section class="free" aria-labelledby="free-title">
  <!-- La vignette lance aussi la partie (le bouton rond reste le seul arrêt au clavier). -->
  <a class="thumb" href={href("play", mode.id)} tabindex="-1" aria-hidden="true">{#if mode.cover}<ComicImage image={mode.cover} position="50% 58%" zoom={1.5} />{/if}</a>
  <div class="what">
    <h2 id="free-title" class="title">{t("free.title")}</h2>
    <button class="picker" type="button" onclick={() => (picking = true)} aria-haspopup="dialog" aria-label={t("free.change", { mode: modeName(mode) })}>
      <span class="name">{modeName(mode)}</span>
      <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
    </button>
  </div>
  <a class="go" href={href("play", mode.id)} aria-label={t("atelier.play", { mode: modeName(mode) })}>
    <Play size={22} strokeWidth={2.4} aria-hidden="true" />
  </a>
</section>

<ModePicker bind:open={picking} title={t("free.pick")} shelves={groups} current={mode.id} onpick={pick} />

<style>
  .free {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
  }
  .thumb {
    flex: none;
    width: 60px;
    height: 60px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
  }
  .what {
    flex: 1;
    min-width: 0;
  }
  .title {
    font-family: var(--f-display);
    font-size: 24px;
    font-weight: 800;
    line-height: 1;
  }
  .picker {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    min-height: 44px;
    margin: -4px 0 -6px;
    color: var(--ink-2);
    font-weight: 700;
    font-size: 15px;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .go {
    display: grid;
    place-items: center;
    flex: none;
    width: 56px;
    height: 56px;
    border-radius: var(--r-ctl);
    background: var(--ink);
    color: var(--paper);
    box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.35);
    transition: transform var(--d-press) var(--ease-out);
  }
  .go :global(svg) {
    fill: currentColor;
  }
  .go:active {
    transform: translateY(1px);
  }
</style>
