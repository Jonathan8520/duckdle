<script lang="ts">
  // La planche du jour, imprimée une encre à la fois. Chaque encre est une couche de la vraie
  // planche : le cyan est ce qui lui manque de rouge, le magenta de vert, le jaune de bleu. Les
  // quatre passées, la planche est exactement celle d'origine.
  import { untrack } from "svelte";
  import { PageSource } from "../lib/pageSource.svelte";
  import { inkCount, type Ink, type Inks } from "../lib/edition";
  import { reducedMotion } from "../lib/ui.svelte";

  interface Props {
    image: string;
    inks: Inks;
    // Encre qui vient d'être gagnée : elle se dépose sous les yeux du joueur.
    fresh?: Ink | null;
    alt?: string;
  }
  let { image, inks, fresh = null, alt = "" }: Props = $props();
  const uid = $props.id();

  // Sans encre, la planche n'est pas demandée : rien à charger, rien à attendre.
  const source = new PageSource(() => image, { armed: () => count > 0 });
  const src = $derived(source.src);
  const loaded = $derived(source.phase === "ready");

  // Luminance, pour le noir : il dépose les traits là où les autres encres manquent encore. L'édition
  // propose de commencer par lui : un dessin au trait dès le premier jeu, les couleurs ensuite.
  const LUM = [0.3, 0.59, 0.11];
  function matrix(set: Inks): string {
    const row = (channel: number, printed: boolean) => {
      const own = [0, 0, 0];
      own[channel] = 1;
      // Sans le noir, tout est plus pâle, sur un crayonné : on voit déjà la planche, et le noir la
      // révèle quand même le jour où on le gagne en dernier.
      if (printed) return set.k ? [...own, 0, 0] : [...own.map((v) => v * 0.6), 0, 0.4];
      return LUM.map((v) => v * (set.k ? 0.8 : 0.4)).concat(0, set.k ? 0.2 : 0.6);
    };
    return [row(0, set.c), row(1, set.m), row(2, set.y), [0, 0, 0, 1, 0]].flat().join(" ");
  }
  const before = $derived(fresh ? { ...inks, [fresh]: false } : inks);
  const count = $derived(inkCount(inks));
  const animated = $derived(Boolean(fresh) && untrack(() => !reducedMotion()));
</script>

<span class="poster" class:blank={count === 0} class:loaded>
  <svg class="defs" aria-hidden="true" width="0" height="0">
    <filter id="{uid}-now" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values={matrix(inks)} /></filter>
    <filter id="{uid}-was" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values={matrix(before)} /></filter>
  </svg>
  {#if count === 0}
    <span class="mystery display" aria-hidden="true">?</span>
  {:else}
    {#if animated && inkCount(before) > 0}
      <img {src} alt="" referrerpolicy="no-referrer" draggable="false" style:filter="url(#{uid}-was)" />
    {/if}
    <img
      class="now"
      class:roll={animated && loaded}
      {src}
      {alt}
      referrerpolicy="no-referrer"
      draggable="false"
      style:filter={count === 4 ? undefined : `url(#${uid}-now)`}
      onload={source.loaded}
      onerror={source.failed}
    />
    {#if animated && loaded}<span class="roller {fresh}" aria-hidden="true"></span>{/if}
  {/if}
  <!-- Les repères de calage d'une vraie feuille d'imprimerie. -->
  <span class="marks" aria-hidden="true">
    {#each ["k", "c", "m", "y"] as const as ink (ink)}<i class={ink} class:on={inks[ink]}></i>{/each}
  </span>
</span>

<style>
  .poster {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #fff;
  }
  .defs {
    position: absolute;
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 30%;
    opacity: 0;
    transition: opacity 300ms var(--ease-out);
  }
  .loaded img {
    opacity: 1;
  }
  .blank {
    background-color: var(--surface);
    background-image: radial-gradient(var(--halftone) 1.2px, transparent 1.6px);
    background-size: 9px 9px;
  }
  .mystery {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--ink);
    font-size: clamp(56px, 60cqw, 190px);
    opacity: 0.14;
  }
  /* Le rouleau descend la feuille et laisse la nouvelle encre derrière lui. */
  .roll {
    animation: print 1500ms 350ms cubic-bezier(0.5, 0, 0.3, 1) both;
  }
  .roller {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 18px;
    margin-top: -18px;
    border-block: 2px solid #16130e;
    animation: roller 1500ms 350ms cubic-bezier(0.5, 0, 0.3, 1) both;
  }
  .marks {
    position: absolute;
    right: 8px;
    bottom: 8px;
    display: flex;
    gap: 4px;
    padding: 4px 5px;
    border: 1.5px solid #16130e;
    border-radius: var(--r-pill);
    background: #fff;
  }
  .marks i {
    width: 10px;
    height: 10px;
    border: 1.5px solid #16130e;
    border-radius: 50%;
  }
  .y.on,
  .roller.y {
    background: var(--print-y);
  }
  .c.on,
  .roller.c {
    background: var(--print-c);
  }
  .m.on,
  .roller.m {
    background: var(--print-m);
  }
  .k.on,
  .roller.k {
    background: #16130e;
  }
  @keyframes print {
    from {
      clip-path: inset(0 0 100% 0);
    }
    to {
      clip-path: inset(0);
    }
  }
  @keyframes roller {
    0% {
      top: 0;
    }
    98% {
      opacity: 1;
    }
    100% {
      top: calc(100% + 18px);
      opacity: 0;
    }
  }
</style>
