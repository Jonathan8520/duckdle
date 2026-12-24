<script lang="ts">
  // Les parties sans fin : les mêmes jeux, trois vies, un record à battre.
  import InfinityIcon from "@lucide/svelte/icons/infinity";
  import { GAMES } from "../lib/edition";
  import { getState } from "../lib/store";
  import { progress } from "../lib/progress.svelte";
  import { href } from "../lib/router.svelte";
  import { t, formatNumber } from "../lib/i18n.svelte";

  const best = $derived.by(() => {
    progress.version;
    return getState().arcade;
  });
</script>

<section class="endless" aria-labelledby="endless-title">
  <div class="head">
    <h2 id="endless-title" class="section-title">{t("endless.title")}</h2>
    <p>{t("endless.lede")}</p>
  </div>
  <ul>
    {#each GAMES as { id, ink } (id)}
      <li>
        <a class="run {ink}" href={href(id, "sans-fin")}>
          <span class="mark"><InfinityIcon size={24} strokeWidth={2.6} aria-hidden="true" /></span>
          <span class="what">
            <span class="name">{t(`mini.${id}.name`)}</span>
            {#if best[id]}<span class="best num">{t("home.record", { n: formatNumber(best[id] ?? 0) })}</span>{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
</section>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 16px;
  }
  .head p {
    color: var(--ink-2);
    font-size: 16px;
  }
  .section-title {
    font-family: var(--f-display);
    font-size: 36px;
    line-height: 1;
  }
  ul {
    display: grid;
    gap: 10px;
    margin-top: 14px;
  }
  .run {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 64px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--surface);
    text-decoration: none;
    overflow: hidden;
    transition: background-color var(--d-state) var(--ease-out);
  }
  .mark {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 60px;
    border-right: var(--frame) solid var(--ink);
    background: var(--print);
    color: var(--on-print);
  }
  .k {
    --print: var(--print-k);
    --on-print: var(--on-print-k);
  }
  .y {
    --print: var(--print-y);
  }
  .c {
    --print: var(--print-c);
  }
  .m {
    --print: var(--print-m);
  }
  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 8px 12px 8px 0;
  }
  .name {
    font-size: 18px;
    font-weight: 800;
    line-height: 1.2;
  }
  .best {
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 700;
  }
  @media (hover: hover) {
    .run:hover {
      background: var(--paper-2);
    }
  }
  @media (min-width: 560px) and (max-width: 999px) {
    ul {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (min-width: 1000px) {
    ul {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
    }
    .run {
      min-height: 76px;
    }
  }
</style>
