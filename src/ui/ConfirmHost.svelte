<script lang="ts">
  import Sheet from "./Sheet.svelte";
  import Button from "./Button.svelte";
  import { confirmState, answerConfirm } from "../lib/ui.svelte";

  // Fermée autrement (Échap, fond, poignée) : c'est un refus.
  let open = $state(false);
  $effect(() => {
    open = confirmState.open;
  });
  $effect(() => {
    if (!open && confirmState.open) answerConfirm(false);
  });
</script>

<Sheet bind:open title={confirmState.request?.title || ""}>
  {#if confirmState.request}
    <p class="text">{confirmState.request.text}</p>
    <div class="actions">
      <Button variant="outline" size="lg" onclick={() => answerConfirm(false)}>{confirmState.request.cancel}</Button>
      <Button variant={confirmState.request.danger ? "danger" : "ink"} size="lg" onclick={() => answerConfirm(true)}>{confirmState.request.confirm}</Button>
    </div>
  {/if}
</Sheet>

<style>
  .text {
    color: var(--ink-2);
    font-size: 16px;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 20px;
  }
</style>
