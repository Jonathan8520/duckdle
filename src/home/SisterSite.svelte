<script lang="ts">
  // InducksButBetter, le site frère : la base d'où viennent les planches, à feuilleter.
  import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
  import { IBB } from "../lib/links";
  import { t } from "../lib/i18n.svelte";
</script>

<a class="sister" href={IBB} target="_blank" rel="noopener">
  <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
    <path d="M10 8h44a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H30L16 60V48h-6a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z" fill="#ffd23f" stroke="#162447" stroke-width="4" stroke-linejoin="round" />
    <circle cx="30" cy="26" r="9" fill="#fff" stroke="#162447" stroke-width="4" />
    <path d="M37 33l8 8" stroke="#162447" stroke-width="5" stroke-linecap="round" />
  </svg>
  <span class="text">
    <strong>{t("ibb.title")}</strong>
    <span>{t("ibb.text")}</span>
  </span>
  <span class="go">{t("ibb.open")} <ArrowUpRight size={18} strokeWidth={2.6} aria-hidden="true" /></span>
</a>

<style>
  .sister {
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    align-items: center;
    gap: 12px 16px;
    padding: 18px;
    border-radius: var(--r-box);
    background: #162447;
    color: #fff;
    text-decoration: none;
  }
  svg {
    width: 100%;
    height: auto;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 15px;
    line-height: 1.4;
    color: #d5dcef;
  }
  strong {
    color: #fff;
    font-size: 19px;
    line-height: 1.2;
  }
  .go {
    grid-column: 1 / 3;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 18px;
    border-radius: var(--r-ctl);
    background: #ffd23f;
    color: #1d1a05;
    font-weight: 800;
  }
  .sister :global(.go svg) {
    width: 18px;
  }
  @media (hover: hover) {
    .sister:hover .go {
      background: #ffe07a;
    }
  }
  @media (min-width: 820px) {
    .sister {
      grid-template-columns: 76px minmax(0, 1fr);
      gap: 14px 24px;
      padding: 22px 28px;
    }
    .go {
      grid-column: 2;
      justify-self: start;
    }
  }
</style>
