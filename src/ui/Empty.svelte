<script lang="ts">
  // Écran d'attente ou d'erreur : une icône, une phrase, de quoi repartir.
  import type { Component, Snippet } from "svelte";

  interface Props {
    icon?: Component<any>;
    title?: string;
    text?: string;
    busy?: boolean;
    children?: Snippet;
  }
  let { icon: Icon, title = "", text = "", busy = false, children }: Props = $props();
</script>

<div class="empty" class:busy role={busy ? "status" : undefined}>
  {#if busy}
    <span class="spinner" aria-hidden="true"></span>
  {:else if Icon}
    <span class="badge" aria-hidden="true"><Icon size={26} strokeWidth={2.2} /></span>
  {/if}
  {#if title}<h1 class="display">{title}</h1>{/if}
  {#if text}<p>{text}</p>{/if}
  {#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-height: min(70dvh, 560px);
    max-width: 460px;
    margin: 0 auto;
    padding: 40px var(--gutter);
    text-align: center;
  }
  .busy {
    animation: appear 240ms 200ms var(--ease-out) both;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
  }
  h1 {
    font-size: 40px;
    line-height: 0.95;
  }
  p {
    color: var(--ink-2);
    font-size: 17px;
    line-height: 1.4;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 8px;
  }
  .spinner {
    width: 30px;
    height: 30px;
    border: 3px solid var(--rule);
    border-top-color: var(--ink);
    border-radius: 50%;
    animation: spin 800ms linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
