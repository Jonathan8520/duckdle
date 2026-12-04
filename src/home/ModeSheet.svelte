<script lang="ts">
  // Fiche d'un mode : de quoi il s'agit, et les façons d'y jouer.
  import Play from "@lucide/svelte/icons/play";
  import Coffee from "@lucide/svelte/icons/coffee";
  import Target from "@lucide/svelte/icons/target";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Sheet from "../ui/Sheet.svelte";
  import Button from "../ui/Button.svelte";
  import ComicImage from "../ui/ComicImage.svelte";
  import Avatar from "../ui/Avatar.svelte";
  import type { Meta, ModeInfo, People } from "../lib/data.svelte";
  import { modeName, modeBlurb } from "../lib/modes";
  import { getState } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { href } from "../lib/router.svelte";
  import { saveMode } from "../lib/prefs";
  import { t, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    open: boolean;
    mode: ModeInfo | null;
    meta: Meta | null;
    people: People;
  }
  let { open = $bindable(false), mode, meta, people }: Props = $props();

  const stats = $derived.by(() => {
    progress.version;
    return mode ? getState().modes[mode.id] : undefined;
  });
</script>

<Sheet bind:open title={mode ? modeName(mode) : ""}>
  {#if mode}
    <div class="cover">
      {#if mode.cover}<ComicImage image={mode.cover} position="50% 58%" zoom={1.2} />{/if}
    </div>
    <p class="blurb">{modeBlurb(mode, meta)}</p>
    <div class="facts">
      <span class="faces" aria-hidden="true">
        {#each mode.faces.slice(0, 4) as code (code)}<Avatar artist={people[code]} size={30} />{/each}
      </span>
      <span>{t("common.artists", { n: mode.artists })}</span>
      {#if stats?.best}<span class="best">{t("home.record", { n: formatNumber(stats.best) })}</span>{/if}
    </div>
    <div class="actions">
      <Button variant="primary" size="lg" block icon={Play} href={href("play", mode.id)} onclick={() => saveMode(mode.id)}>{t("mode.play")}</Button>
      <div class="row">
        <Button variant="outline" block icon={Coffee} href={href("practice", mode.id)}>{t("mode.practice")}</Button>
        {#if (stats?.played || 0) >= 2}
          <Button variant="outline" block icon={Target} href={href("review", mode.id)}>{t("mode.review")}</Button>
        {/if}
      </div>
      <Button variant="quiet" block icon={BookOpen} href={href("atelier", mode.id)}>{t("mode.atelier")}</Button>
    </div>
  {/if}
</Sheet>

<style>
  .cover {
    height: 150px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    background: var(--paper-2);
  }
  .blurb {
    margin-top: 14px;
    color: var(--ink-2);
    font-size: 16px;
    line-height: 1.4;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-top: 12px;
    font-weight: 700;
    font-size: 15px;
  }
  .faces {
    display: inline-flex;
  }
  .faces :global(.avatar + .avatar) {
    margin-left: -8px;
  }
  .best {
    color: var(--ink-3);
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 20px;
  }
  /* Les actions secondaires restent l'une sous l'autre : leurs libellés ne sont jamais coupés. */
  .row {
    display: grid;
    gap: 10px;
  }
  /* Téléphone couché : sans la planche, « Jouer » est visible dès l'ouverture. */
  @media (max-height: 500px) {
    .cover {
      display: none;
    }
    .blurb {
      margin-top: 0;
    }
    .actions {
      margin-top: 14px;
    }
  }
</style>
