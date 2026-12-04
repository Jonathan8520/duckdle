<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  type Variant = "primary" | "ink" | "outline" | "quiet" | "danger";
  interface Props extends Omit<HTMLButtonAttributes, "type"> {
    href?: string;
    target?: string;
    rel?: string;
    variant?: Variant;
    size?: "sm" | "md" | "lg";
    icon?: Component<any>;
    iconAfter?: Component<any>;
    block?: boolean;
    type?: "button" | "submit";
    busy?: boolean;
    children?: Snippet;
  }
  let {
    href,
    target,
    rel,
    variant = "primary",
    size = "md",
    icon: Icon,
    iconAfter: After,
    block = false,
    type = "button",
    busy = false,
    disabled = false,
    children,
    class: extra = "",
    ...rest
  }: Props = $props();
  const iconSize = $derived(size === "sm" ? 16 : 20);
</script>

{#snippet content()}
  {#if Icon}<Icon size={iconSize} strokeWidth={2.25} aria-hidden="true" />{/if}
  {#if children}<span class="label">{@render children()}</span>{/if}
  {#if After}<After size={iconSize} strokeWidth={2.25} aria-hidden="true" />{/if}
{/snippet}

{#if href}
  <a class="btn {variant} {size} {extra}" class:block {href} {target} {rel} aria-disabled={disabled || undefined} {...rest as any}>
    {@render content()}
  </a>
{:else}
  <button class="btn {variant} {size} {extra}" class:block class:busy {type} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
    {@render content()}
  </button>
{/if}

<style>
  .btn {
    --edge: 3px;
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 48px;
    padding: 6px 20px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    font-weight: 800;
    font-size: 16px;
    line-height: 1.15;
    text-align: center;
    text-decoration: none;
    white-space: nowrap;
    box-shadow: inset 0 calc(var(--edge) * -1) 0 var(--key);
    transition:
      transform var(--d-press) var(--ease-out),
      box-shadow var(--d-press) var(--ease-out),
      background-color var(--d-state) var(--ease-out),
      color var(--d-state) var(--ease-out),
      opacity var(--d-state) var(--ease-out);
    user-select: none;
    -webkit-user-select: none;
  }
  /* Un libellé trop long passe à la ligne plutôt que d'être coupé par des points de suspension. */
  .label {
    min-width: 0;
    white-space: normal;
    overflow-wrap: normal;
    text-wrap: balance;
  }
  .btn:active:not(:disabled) {
    transform: translateY(1px);
    --edge: 1px;
  }
  .sm {
    min-height: 36px;
    padding: 4px 14px;
    gap: 6px;
    font-size: 14px;
    border-radius: 10px;
    --edge: 2px;
  }
  .lg {
    min-height: 56px;
    padding: 6px 24px;
    font-size: 17px;
  }
  .block {
    display: flex;
    width: 100%;
  }
  .primary {
    background: var(--yellow);
    color: var(--on-yellow);
    border-color: var(--on-yellow);
  }
  .ink {
    background: var(--ink);
    color: var(--paper);
    border-color: var(--ink);
    box-shadow: none;
  }
  .outline {
    background: var(--surface);
    color: var(--ink);
  }
  .quiet {
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    color: var(--ink);
    padding: 6px 12px;
  }
  .danger {
    background: var(--surface);
    color: var(--red);
    border-color: var(--red);
    box-shadow: none;
  }
  @media (hover: hover) {
    .primary:hover:not(:disabled) {
      background: color-mix(in srgb, var(--yellow) 88%, var(--ink));
    }
    .ink:hover:not(:disabled) {
      background: color-mix(in srgb, var(--ink) 86%, var(--paper));
    }
    .outline:hover:not(:disabled) {
      background: var(--paper-2);
    }
    .quiet:hover:not(:disabled) {
      background: var(--paper-2);
    }
    .danger:hover:not(:disabled) {
      background: var(--red-wash);
    }
  }
  .btn:disabled,
  .btn[aria-disabled="true"] {
    opacity: 0.45;
    pointer-events: none;
  }
  .busy {
    opacity: 1 !important;
    color: transparent !important;
  }
  .busy::after {
    content: "";
    position: absolute;
    inset: 0;
    margin: auto;
    width: 18px;
    height: 18px;
    border: 2.5px solid var(--on-yellow);
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 700ms linear infinite;
  }
  .ink.busy::after {
    border-color: var(--paper);
    border-right-color: transparent;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
</style>
