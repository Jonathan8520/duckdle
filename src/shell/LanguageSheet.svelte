<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import Sheet from "../ui/Sheet.svelte";
  import { LANGS, lang, setLang, t } from "../lib/i18n.svelte";
  import { loadTitles } from "../lib/data.svelte";

  let { open = $bindable(false) }: { open: boolean } = $props();
  let pending = $state<string | null>(null);

  async function choose(code: string): Promise<void> {
    if (code === lang()) {
      open = false;
      return;
    }
    pending = code;
    try {
      await setLang(code);
      loadTitles();
    } finally {
      pending = null;
      open = false;
    }
  }
</script>

<Sheet bind:open title={t("lang.title")}>
  <ul class="langs">
    {#each LANGS as item (item.code)}
      {@const on = item.code === lang()}
      <li>
        <button type="button" class:on lang={item.code} aria-pressed={on} onclick={() => choose(item.code)} disabled={pending !== null}>
          <span class="name">{item.name}</span>
          <span class="code">{item.code.toUpperCase()}</span>
          {#if on}<Check size={20} strokeWidth={2.6} aria-hidden="true" />{/if}
        </button>
      </li>
    {/each}
  </ul>
  <p class="note">{t("lang.note")}</p>
</Sheet>

<style>
  .langs {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
  }
  @media (min-width: 420px) {
    .langs {
      grid-template-columns: 1fr 1fr;
    }
  }
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 0 14px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    text-align: left;
    font-weight: 700;
    box-shadow: inset 0 -3px 0 var(--key);
    transition:
      background-color var(--d-state) var(--ease-out),
      transform var(--d-press) var(--ease-out);
  }
  button:active:not(:disabled) {
    transform: translateY(1px);
  }
  .name {
    flex: 1;
  }
  .code {
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
  }
  .on {
    background: var(--yellow);
    border-color: var(--on-yellow);
    color: var(--on-yellow);
  }
  .on .code {
    color: inherit;
  }
  @media (hover: hover) {
    button:not(.on):hover {
      background: var(--paper-2);
    }
  }
  .note {
    margin-top: 16px;
    color: var(--ink-3);
    font-size: 14px;
  }
</style>
