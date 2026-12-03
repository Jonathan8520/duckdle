<script lang="ts">
  // Choix d'un mode dans une feuille, rangé par rayon ; le mode en cours est coché.
  import Check from "@lucide/svelte/icons/check";
  import ComicImage from "./ComicImage.svelte";
  import Sheet from "./Sheet.svelte";
  import type { ModeInfo } from "../lib/data.svelte";
  import { modeTitle, type Shelf } from "../lib/modes";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    open: boolean;
    title: string;
    shelves: Shelf[];
    current: string | null;
    onpick: (mode: ModeInfo) => void;
  }
  let { open = $bindable(false), title, shelves, current, onpick }: Props = $props();
</script>

<Sheet bind:open {title}>
  {#each shelves as shelf (shelf.key)}
    <h3 class="group">{shelf.label}</h3>
    <ul class="list">
      {#each shelf.modes as item (item.id)}
        {@const on = item.id === current}
        <li>
          <button
            class="row"
            class:on
            type="button"
            aria-pressed={on}
            onclick={() => {
              onpick(item);
              open = false;
            }}
          >
            <span class="mini" aria-hidden="true">{#if item.cover}<ComicImage image={item.cover} position="50% 58%" zoom={1.5} />{/if}</span>
            <span class="label">
              <span class="name">{modeTitle(item)}</span>
              <span class="count">{t("common.artists", { n: item.artists })}</span>
            </span>
            {#if on}<Check size={20} strokeWidth={2.8} aria-hidden="true" />{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/each}
</Sheet>

<style>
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
  .name {
    font-weight: 800;
    font-size: 16px;
  }
  .count {
    color: var(--ink-3);
    font-size: 14px;
  }
</style>
