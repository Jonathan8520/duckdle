<script lang="ts">
  // Partie libre : le dernier mode choisi, à relancer d'un geste ; le nom ouvre la liste.
  import Play from "@lucide/svelte/icons/play";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import Check from "@lucide/svelte/icons/check";
  import ComicImage from "../ui/ComicImage.svelte";
  import Sheet from "../ui/Sheet.svelte";
  import type { ModeInfo } from "../lib/data.svelte";
  import type { ModeGroups } from "../lib/modes";
  import { modeTitle } from "../lib/modes";
  import { href } from "../lib/router.svelte";
  import { saveMode } from "../lib/prefs";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    mode: ModeInfo;
    groups: { key: string; label: string; modes: ModeInfo[] }[];
    onpick: (mode: ModeInfo) => void;
  }
  let { mode, groups, onpick }: Props = $props();
  let picking = $state(false);

  function pick(next: ModeInfo): void {
    saveMode(next.id);
    onpick(next);
    picking = false;
  }
</script>

<section class="free" aria-labelledby="free-title">
  <span class="thumb" aria-hidden="true">{#if mode.cover}<ComicImage image={mode.cover} position="50% 58%" zoom={1.5} />{/if}</span>
  <div class="what">
    <h2 id="free-title" class="title">{t("free.title")}</h2>
    <button class="picker" type="button" onclick={() => (picking = true)} aria-haspopup="dialog" aria-label="{t('free.pick')} : {modeTitle(mode)}">
      <span class="name">{modeTitle(mode)}</span>
      <ChevronDown size={18} strokeWidth={2.4} aria-hidden="true" />
    </button>
  </div>
  <a class="go" href={href("play", mode.id)} aria-label={t("atelier.play", { mode: modeTitle(mode) })}>
    <Play size={22} strokeWidth={2.4} aria-hidden="true" />
  </a>
</section>

<Sheet bind:open={picking} title={t("free.pick")}>
  {#each groups as group (group.key)}
    {#if group.modes.length}
      <h3 class="group">{group.label}</h3>
      <ul class="list">
        {#each group.modes as item (item.id)}
          {@const on = item.id === mode.id}
          <li>
            <button class="row" class:on type="button" onclick={() => pick(item)} aria-pressed={on}>
              <span class="mini" aria-hidden="true">{#if item.cover}<ComicImage image={item.cover} position="50% 58%" zoom={1.5} />{/if}</span>
              <span class="label">
                <span class="row-name">{modeTitle(item)}</span>
                <span class="row-count">{t("common.artists", { n: item.artists })}</span>
              </span>
              {#if on}<Check size={20} strokeWidth={2.8} aria-hidden="true" />{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/each}
</Sheet>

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
    min-height: 32px;
    margin-top: 2px;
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
  .group {
    margin: 18px 0 6px;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .group:first-child {
    margin-top: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 8px;
    border-radius: var(--r-ctl);
    text-align: left;
    transition: background-color var(--d-state) var(--ease-out);
  }
  @media (hover: hover) {
    .row:hover {
      background: var(--paper-2);
    }
  }
  .row.on {
    background: var(--yellow-wash);
  }
  .mini {
    flex: none;
    width: 44px;
    height: 44px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
  }
  .label {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .row-name {
    font-weight: 800;
    font-size: 16px;
  }
  .row-count {
    color: var(--ink-3);
    font-size: 14px;
  }
</style>
