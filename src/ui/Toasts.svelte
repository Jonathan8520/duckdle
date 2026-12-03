<script lang="ts">
  import { toasts } from "../lib/ui.svelte";
  import { shell } from "../lib/ui.svelte";
</script>

<div class="toasts" class:immersive={shell.immersive} role="status" aria-live="polite">
  {#each toasts as item (item.id)}
    <p class="toast {item.tone}">{item.text}</p>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 12px);
    z-index: 60;
    display: grid;
    justify-items: center;
    padding: 0 var(--gutter);
    pointer-events: none;
  }
  .immersive {
    bottom: calc(var(--safe-bottom) + 16px);
  }
  @media (min-width: 900px) {
    .toasts {
      bottom: 24px;
    }
  }
  .toast {
    max-width: 440px;
    padding: 11px 16px;
    border-radius: var(--r-ctl);
    background: var(--ink);
    color: var(--paper);
    font-size: 15px;
    font-weight: 700;
    text-align: center;
    animation: toast-in var(--d-sheet) var(--ease-sheet) both;
  }
  .good {
    background: var(--blue);
    color: var(--on-blue);
  }
  .bad {
    background: var(--red);
    color: var(--on-red);
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.98);
    }
  }
</style>
