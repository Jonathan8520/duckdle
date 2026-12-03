<script lang="ts">
  // Les huit cases d'une partie, en une ligne : trouvée (bleu, coche), ratée (croix), temps
  // écoulé (croix à l'encre), pas jouée (pointillés). Une coche soulignée de jaune : trouvée vite.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import type { Mark } from "../lib/store";

  interface Props {
    marks: (Mark | "skip" | null)[];
    total?: number;
    size?: "sm" | "md" | "lg";
    // Les cases s'impriment une à une.
    stamp?: boolean;
    label?: string;
  }
  let { marks, total = 8, size = "md", stamp = false, label }: Props = $props();
  const px = $derived(size === "sm" ? 10 : size === "md" ? 12 : 16);
</script>

<ol class="marks {size}" class:stamp aria-label={label} aria-hidden={label ? undefined : "true"}>
  {#each Array.from({ length: Math.max(total, marks.length) }) as _, i (i)}
    {@const mark = marks[i] ?? null}
    <li class="mark {mark ?? 'none'}" style:--i={i}>
      {#if mark === "ok" || mark === "fast"}<Check size={px} strokeWidth={3.4} aria-hidden="true" />{:else if mark === "ko" || mark === "time"}<X size={px} strokeWidth={3.4} aria-hidden="true" />{/if}
    </li>
  {/each}
</ol>

<style>
  .marks {
    display: flex;
    gap: var(--gap, 4px);
  }
  .mark {
    --s: 18px;
    display: grid;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border: 1.5px solid var(--ink-3);
    border-radius: 4px;
  }
  .sm .mark {
    --s: 14px;
    border-radius: 3px;
  }
  .lg {
    --gap: 6px;
  }
  .lg .mark {
    --s: 28px;
    border-width: 2px;
    border-radius: 5px;
  }
  .ok,
  .fast {
    border-color: var(--blue);
    background: var(--blue);
    color: var(--on-blue);
  }
  .fast {
    box-shadow: inset 0 -3px 0 var(--yellow);
  }
  .lg .fast {
    box-shadow: inset 0 -5px 0 var(--yellow);
  }
  .ko {
    border-color: var(--red);
    background: var(--red-wash);
    color: var(--red);
  }
  .time {
    border-color: var(--ink);
    color: var(--ink);
  }
  .skip,
  .none {
    border-style: dashed;
  }
  .skip {
    opacity: 0.5;
  }
  .stamp .mark {
    animation: stamp 320ms calc(450ms + var(--i) * 70ms) var(--ease-pop) both;
  }
  @keyframes stamp {
    from {
      transform: scale(1.4);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stamp .mark {
      animation: none;
    }
  }
</style>
