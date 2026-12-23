<script lang="ts">
  // La planche du jour, imprimée une encre à la fois. Chaque encre est une couche de la vraie
  // planche : le cyan est ce qui lui manque de rouge, le magenta de vert, le jaune de bleu. Les
  // quatre passées, la planche est exactement celle d'origine.
  import { untrack } from "svelte";
  import { imageSources, reportImage } from "../lib/images";
  import { inkCount, type Ink } from "../lib/edition";
  import { reducedMotion } from "../lib/ui.svelte";

  interface Props {
    image: string;
    inks: Record<Ink, boolean>;
    // Encre qui vient d'être gagnée : elle se dépose sous les yeux du joueur.
    fresh?: Ink | null;
    alt?: string;
  }
  let { image, inks, fresh = null, alt = "" }: Props = $props();
  const uid = $props.id();

  const sources = $derived(imageSources(image));
  let at = $state(0);
  let loaded = $state(false);
  $effect.pre(() => {
    image;
    at = 0;
    loaded = false;
  });

  // Luminance, pour le noir : il dépose les traits là où les autres encres manquent encore.
  const LUM = [0.3, 0.59, 0.11];
  function matrix(set: Record<Ink, boolean>): string {
    const row = (channel: number, printed: boolean) => {
      const own = [0, 0, 0];
      own[channel] = 1;
      // Une encre sans le noir reste claire ; le noir seul donne une planche au trait.
      if (printed) return set.k ? [...own, 0, 0] : [...own.map((v) => v * 0.72), 0, 0.28];
      return set.k ? [...LUM.map((v) => v * 0.8), 0, 0.2] : [0, 0, 0, 0, 1];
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
      <img src={sources[at]} alt="" referrerpolicy="no-referrer" draggable="false" style:filter="url(#{uid}-was)" />
    {/if}
    <img
      class="now"
      class:roll={animated && loaded}
      src={sources[at]}
      {alt}
      referrerpolicy="no-referrer"
      draggable="false"
      style:filter={count === 4 ? undefined : `url(#${uid}-now)`}
      onload={() => {
        reportImage(sources[at], true);
        loaded = true;
      }}
      onerror={() => {
        reportImage(sources[at], false);
        if (at + 1 < sources.length) at += 1;
      }}
    />
    {#if animated && loaded}<span class="roller {fresh}" aria-hidden="true"></span>{/if}
  {/if}
  <!-- Les repères de calage d'une vraie feuille d'imprimerie. -->
  <span class="marks" aria-hidden="true">
    {#each ["y", "c", "m", "k"] as const as ink (ink)}<i class={ink} class:on={inks[ink]}></i>{/each}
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
