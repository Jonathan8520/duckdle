<script lang="ts">
  import type { Component } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  interface Props extends HTMLButtonAttributes {
    icon: Component<any>;
    label: string;
    href?: string;
    size?: "sm" | "md";
    bordered?: boolean;
  }
  let { icon: Icon, label, href, size = "md", bordered = true, class: extra = "", ...rest }: Props = $props();
</script>

{#if href}
  <a class="icon-btn {size} {extra}" class:bordered {href} aria-label={label} title={label} {...rest as any}>
    <Icon size={size === "sm" ? 18 : 20} strokeWidth={2.25} aria-hidden="true" />
  </a>
{:else}
  <button class="icon-btn {size} {extra}" class:bordered type="button" aria-label={label} title={label} {...rest}>
    <Icon size={size === "sm" ? 18 : 20} strokeWidth={2.25} aria-hidden="true" />
  </button>
{/if}

<style>
  .icon-btn {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: var(--r-pill);
    color: var(--ink);
    background: transparent;
    border: var(--line) solid transparent;
    transition:
      background-color var(--d-state) var(--ease-out),
      transform var(--d-press) var(--ease-out);
  }
  .bordered {
    border-color: var(--ink);
    background: var(--surface);
  }
  /* Petit à l'œil, mais 44 px sous le doigt. */
  .sm {
    position: relative;
    width: 36px;
    height: 36px;
  }
  .sm::before {
    content: "";
    position: absolute;
    inset: -4px;
  }
  .icon-btn:active:not(:disabled) {
    transform: scale(0.94);
  }
  @media (hover: hover) {
    .icon-btn:hover:not(:disabled) {
      background: var(--paper-2);
    }
  }
  .icon-btn:disabled {
    opacity: 0.4;
  }
</style>
