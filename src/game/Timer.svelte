<script lang="ts">
  // Barre du temps : jaune tant que la réponse rapporte un bonus de rapidité, puis encre.
  // À droite, les secondes restantes.
  import Zap from "@lucide/svelte/icons/zap";
  import { ROUND_MS, BONUS_MS } from "../lib/engine.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    elapsed: () => number;
    // Manche en cours (le temps avance).
    running: boolean;
    // Manche jouée ou en pause : la barre reste où elle s'est arrêtée.
    stopped: boolean;
    // Temps écoulé : la barre est vide et le compte à zéro.
    out?: boolean;
  }
  let { elapsed, running, stopped, out = false }: Props = $props();

  let fill: HTMLSpanElement;
  let seconds = $state(ROUND_MS / 1000);
  let late = $state(false);

  function draw(): void {
    const ms = Math.min(ROUND_MS, elapsed());
    if (fill) fill.style.transform = `scaleX(${(1 - ms / ROUND_MS).toFixed(4)})`;
    const left = Math.max(0, Math.ceil((ROUND_MS - ms) / 1000));
    if (left !== seconds) seconds = left;
    late = ms >= BONUS_MS;
  }

  $effect(() => {
    if (!running) {
      if (stopped && out) {
        seconds = 0;
        late = true;
        if (fill) fill.style.transform = "scaleX(0)";
      } else if (!stopped) {
        seconds = ROUND_MS / 1000;
        late = false;
        if (fill) fill.style.transform = "scaleX(1)";
      }
      return;
    }
    let frame = 0;
    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  });
</script>

<div class="timer" class:late class:urgent={running && seconds <= 3}>
  <span class="bonus" aria-hidden="true" title={t("game.bonus_on")}><Zap size={16} strokeWidth={2.4} /></span>
  <span class="track" role="progressbar" aria-label={t("game.timer")} aria-valuemin={0} aria-valuemax={ROUND_MS / 1000} aria-valuenow={seconds}>
    <span class="fill" bind:this={fill}></span>
  </span>
  <span class="seconds num" aria-hidden="true">{t("game.seconds", { n: seconds })}</span>
</div>

<style>
  .timer {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 22px;
  }
  .bonus {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    flex: none;
    border-radius: 50%;
    background: var(--yellow);
    color: var(--on-yellow);
    transition:
      transform 260ms var(--ease-out),
      opacity 260ms var(--ease-out);
  }
  .bonus :global(svg) {
    fill: currentColor;
  }
  .late .bonus {
    transform: scale(0.6);
    opacity: 0;
  }
  .track {
    position: relative;
    flex: 1;
    height: 10px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--paper-2);
    overflow: hidden;
  }
  .fill {
    position: absolute;
    inset: 0;
    background: var(--yellow);
    transform-origin: left center;
    transition: background-color 200ms var(--ease-out);
  }
  .late .fill {
    background: var(--ink);
  }
  .seconds {
    min-width: 34px;
    font-family: var(--f-display);
    font-size: 20px;
    font-weight: 800;
    line-height: 1;
    text-align: right;
    transition: color 200ms var(--ease-out);
  }
  .urgent .seconds {
    color: var(--red);
  }
  @media (forced-colors: active) {
    .fill {
      background: Highlight;
      forced-color-adjust: none;
    }
  }
</style>
