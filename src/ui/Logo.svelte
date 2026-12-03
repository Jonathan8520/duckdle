<script lang="ts">
  // Une empreinte de patte palmée : le « coup de patte » du dessinateur.
  let { size = 36, wordmark = true }: { size?: number; wordmark?: boolean } = $props();
</script>

<span class="logo" style:--size="{size}px">
  <span class="tile" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20 L5.2 8.6 Q8.8 11.3 12 8.2 Q15.2 11.3 18.8 8.6 Z" fill="currentColor" />
      <path d="M5.2 8.6 L4 6.6 M12 8.2 V3.5 M18.8 8.6 L20 6.6" />
    </svg>
  </span>
  {#if wordmark}<span class="word">Duckdle</span>{/if}
</span>

<style>
  .logo {
    display: inline-flex;
    align-items: center;
    gap: calc(var(--size) * 0.28);
    color: var(--ink);
  }
  .tile {
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: calc(var(--size) * 0.24);
    background: var(--yellow);
    color: var(--on-yellow);
    box-shadow: inset 0 0 0 var(--line) var(--on-yellow);
  }
  svg {
    width: 70%;
    height: 70%;
  }
  .word {
    font-family: var(--f-display);
    font-weight: 800;
    font-size: calc(var(--size) * 0.86);
    line-height: 1;
    letter-spacing: 0;
    padding-bottom: 0.04em;
  }
</style>
