<script lang="ts">
  // Visage d'un dessinateur : sa photo d'Inducks si elle existe, sinon ses initiales.
  import { initials, photoUrl, type Artist } from "../lib/data.svelte";

  // Sans taille donnée : la variable CSS --avatar du parent (40 px par défaut). label : le
  // nom dont tirer les initiales, s'il n'est pas affiché en entier à côté.
  let { artist, size, label }: { artist: Artist | undefined; size?: number; label?: string } = $props();
  const photo = $derived(photoUrl(artist));
  let loaded = $state(false);
  let failed = $state(false);
  $effect(() => {
    photo;
    loaded = false;
    failed = false;
  });
</script>

<span class="avatar" style:--size={size ? `${size}px` : undefined} aria-hidden="true">
  <b class:gone={loaded}>{initials(label || artist?.name || "?")}</b>
  {#if photo && !failed}
    <img src={photo} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" class:loaded onload={() => (loaded = true)} onerror={() => (failed = true)} />
  {/if}
</span>

<style>
  .avatar {
    position: relative;
    display: inline-grid;
    place-items: center;
    --s: var(--size, var(--avatar, 40px));
    flex: none;
    width: var(--s);
    height: var(--s);
    border-radius: 50%;
    overflow: hidden;
    background-color: var(--paper-2);
    box-shadow: inset 0 0 0 var(--line) var(--ink);
  }
  b {
    font-family: var(--f-display);
    font-weight: 800;
    font-size: calc(var(--s) * 0.42);
    line-height: 1;
    letter-spacing: 0.01em;
    color: var(--ink);
    transition: opacity var(--d-state);
  }
  b.gone {
    opacity: 0;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 25%;
    filter: grayscale(1) contrast(1.05);
    opacity: 0;
    transition: opacity 300ms var(--ease-out);
  }
  img.loaded {
    opacity: 1;
  }
  .avatar::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    box-shadow: inset 0 0 0 var(--line) var(--ink);
    pointer-events: none;
  }
</style>
