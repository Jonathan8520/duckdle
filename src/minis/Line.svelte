<script lang="ts">
  // Avant, après : une planche à la fois, à glisser au bon endroit de la frise. Une planche mal
  // placée rejoint sa vraie place : la frise reste juste, et serre l'étau pour la suivante.
  import Plus from "@lucide/svelte/icons/plus";
  import ZoomIn from "@lucide/svelte/icons/zoom-in";
  import ComicImage from "../ui/ComicImage.svelte";
  import { rightSlots, type Row } from "../lib/minis";
  import { slotText, titleText, type Caption } from "../lib/slides";
  import { reducedMotion, showKeys } from "../lib/ui.svelte";
  import { t } from "../lib/i18n.svelte";

  interface Props {
    // Planches déjà rangées, puis celle à placer.
    placed: Row[];
    card: Row;
    caption: Caption;
    chosen: number | null;
    ready: boolean;
    onready: () => void;
    onanswer: (slot: number, correct: boolean) => void;
    onfail: () => void;
    onzoom: (row: Row) => void;
  }
  let { placed, card, caption, chosen, ready, onready, onanswer, onfail, onzoom }: Props = $props();

  const byYear = (a: Row, b: Row) => a[3] - b[3];
  const sorted = $derived([...placed].sort(byYear));
  const years = $derived(sorted.map((row) => row[3]));
  const page = $derived(caption(card));
  const good = $derived(rightSlots(years, page.year));
  const answered = $derived(chosen !== null);
  const correct = $derived(chosen !== null && good.includes(chosen));
  // Une fois la réponse donnée, la planche est à sa vraie place dans la frise.
  const shown = $derived.by(() => {
    if (chosen === null) return sorted;
    const at = correct ? chosen : good[0];
    return [...sorted.slice(0, at), card, ...sorted.slice(at)];
  });

  // Glisser la planche au doigt ou à la souris ; un simple toucher sur une place suffit aussi.
  // Pendant le geste elle rapetisse et se tient au-dessus du doigt : on voit où on la pose.
  const HELD_PX = 92;
  const EDGE_PX = 44;
  let strip: HTMLElement;
  let drag = $state<{ pointer: number; startX: number; startY: number; x: number; y: number; moved: boolean; box: DOMRect; over: number | null } | null>(null);
  // Un simple toucher agrandit la planche sur place, au même cadrage : la voir en entier montrerait
  // parfois l'année, imprimée au bord de certaines pages.
  let big = $state<string | undefined>();
  function grow(box: DOMRect): string {
    const scale = Math.max(1, Math.min((innerWidth - 24) / box.width, (innerHeight - 24) / box.height, 3));
    return `translate(${innerWidth / 2 - (box.left + box.width / 2)}px, ${innerHeight / 2 - (box.top + box.height / 2)}px) scale(${scale})`;
  }
  const held = $derived.by(() => {
    if (!drag?.moved) return drag ? undefined : big;
    const scale = Math.min(1, HELD_PX / drag.box.width);
    const x = drag.x - (drag.box.left + drag.box.width / 2);
    const y = drag.y - (drag.box.top + drag.box.height / 2) - (drag.box.height * scale) / 2 - 22;
    return `translate(${x}px, ${y}px) scale(${scale})`;
  });
  function slotUnder(x: number, y: number): number | null {
    let best: number | null = null;
    let distance = 90;
    for (const node of strip.querySelectorAll<HTMLElement>("[data-slot]")) {
      const r = node.getBoundingClientRect();
      if (y < r.top - 60) continue;
      const d = Math.abs(x - (r.left + r.width / 2));
      if (d < distance) {
        distance = d;
        best = Number(node.dataset.slot);
      }
    }
    return best;
  }
  function down(event: PointerEvent): void {
    // Un deuxième doigt ne reprend pas la planche déjà tenue.
    if (answered || !ready || drag || event.button !== 0) return;
    if (big) return void (big = undefined);
    const node = event.currentTarget as HTMLElement;
    node.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false, box: node.getBoundingClientRect(), over: null };
    requestAnimationFrame(follow);
  }
  function move(event: PointerEvent): void {
    if (event.pointerId !== drag?.pointer) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.moved ||= Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 12;
    drag.over = drag.moved ? slotUnder(drag.x, drag.y) : null;
  }
  // Tant que la planche est tenue près d'un bord, la frise défile, même doigt immobile.
  function follow(): void {
    // Réponse donnée au clavier pendant le geste : la planche n'est plus tenue.
    if (answered) drag = null;
    if (!drag || !strip?.isConnected) return;
    const box = strip.getBoundingClientRect();
    const step = drag.x < box.left + EDGE_PX ? -9 : drag.x > box.right - EDGE_PX ? 9 : 0;
    if (drag.moved && step) {
      strip.scrollLeft += step;
      drag.over = slotUnder(drag.x, drag.y);
    }
    requestAnimationFrame(follow);
  }
  function up(event: PointerEvent): void {
    if (event.pointerId !== drag?.pointer) return;
    const { over, moved, box } = drag;
    drag = null;
    if (!moved) big = big ? undefined : grow(box);
    if (over !== null) place(over);
  }
  function place(slot: number): void {
    if (!answered && ready) onanswer(slot, good.includes(slot));
  }

  // La frise s'ouvre sur son milieu, puis sur la planche qui vient d'être rangée.
  $effect(() => {
    const target = answered ? strip.querySelector<HTMLElement>(".fresh") : strip.querySelector<HTMLElement>(`[data-slot="${Math.floor(sorted.length / 2)}"]`);
    if (!target) return;
    const left = target.offsetLeft + target.offsetWidth / 2 - strip.clientWidth / 2;
    strip.scrollTo({ left, behavior: answered && !reducedMotion() ? "smooth" : "instant" });
  });
</script>

<svelte:window onkeydown={(event) => big && event.key !== "Tab" && (big = undefined)} />

<div class="line" style:--n={shown.length}>
  <div class="card-area">
    {#if !answered}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="card"
        class:dragging={drag?.moved}
        class:big={big && !drag}
        style:transform={held}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={(event) => event.pointerId === drag?.pointer && (drag = null)}
      >
        <ComicImage image={page.image} eager fit="cover" position="50% 20%" {onready} onfail={() => {
          onready();
          onfail();
        }} />
        {#if !big && !drag}<span class="loupe" aria-hidden="true"><ZoomIn size={18} strokeWidth={2.4} /></span>{/if}
      </div>
      <p class="ask display">{t("mini.line.ask")}</p>
    {:else}
      <button class="card shown" class:good={correct} type="button" onclick={() => onzoom(card)} aria-label="{page.year}, {titleText(page)}">
        <ComicImage image={page.image} eager fit="cover" position="50% 20%" />
        <span class="year display num">{page.year}</span>
      </button>
      <div class="verdict">
        <p class="serif">{titleText(page)}</p>
        <p class="who">{page.name}</p>
      </div>
    {/if}
  </div>

  <div class="strip" bind:this={strip}>
    <ol>
      {#each shown as row, i (row[0])}
        {#if !answered}<li class="slot-box">{@render slot(i)}</li>{/if}
        <li class="done" class:fresh={row === card} class:ok={row === card && correct} class:ko={row === card && !correct}>
          <button type="button" onclick={() => onzoom(row)} aria-label="{titleText(caption(row))}, {row[3]}"><ComicImage image={row[2]} eager fit="cover" position="50% 20%" /></button>
          <span class="tag num">{row[3]}</span>
        </li>
      {/each}
      {#if !answered}<li class="slot-box">{@render slot(sorted.length)}</li>{/if}
    </ol>
  </div>
  <p class="ends" aria-hidden="true"><span>{t("mini.line.old")}</span><span>{t("mini.line.new")}</span></p>
</div>

{#snippet slot(i: number)}
  <button type="button" class="slot" class:over={drag?.over === i} data-slot={i} disabled={!ready} aria-label={slotText(years, i)} title={slotText(years, i)} aria-keyshortcuts={showKeys && i < 9 ? String(i + 1) : undefined} onclick={() => place(i)}>
    {#if showKeys && i < 9}<span class="key" data-key={i + 1} aria-hidden="true"></span>{:else}<Plus size={20} strokeWidth={3} aria-hidden="true" />{/if}
  </button>
{/snippet}

<style>
  .line {
    /* Les planches rangées rapetissent quand la frise se remplit : toutes les places restent visibles
       sur un ordinateur. */
    --w: min(clamp(66px, 21vw, 112px), max(66px, (min(100vw, 1100px) - 2 * var(--gutter) - 76px * (var(--n) + 1)) / var(--n)));
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    height: 100%;
    min-height: 0;
  }
  .card-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    flex: 1;
    min-height: 0;
  }
  .card {
    position: relative;
    z-index: 5;
    flex: 0 1 380px;
    min-height: 150px;
    aspect-ratio: 0.72;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    user-select: none;
    box-shadow: 0 5px 0 var(--ink);
    transition: transform 220ms var(--ease-out);
    animation: deal 380ms var(--ease-out);
  }
  .dragging {
    cursor: grabbing;
    transition: transform 70ms linear;
  }
  .big {
    z-index: 30;
    cursor: zoom-out;
    box-shadow: 0 0 0 200vmax color-mix(in srgb, var(--paper) 88%, transparent);
  }
  .loupe {
    position: absolute;
    right: 6px;
    bottom: 6px;
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: var(--line) solid var(--ink);
    border-radius: 50%;
    background: var(--surface);
  }
  .ask {
    font-size: 26px;
    text-align: center;
  }
  .shown {
    cursor: zoom-in;
    touch-action: auto;
    box-shadow: none;
    animation: none;
  }
  .year {
    position: absolute;
    left: 50%;
    bottom: 10px;
    padding: 4px 14px 6px;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    background: var(--red);
    color: var(--on-red);
    font-size: 54px;
    line-height: 1;
    translate: -50% 0;
    animation: pop 380ms var(--ease-pop);
  }
  .good .year {
    background: var(--blue);
    color: var(--on-blue);
  }
  .verdict {
    text-align: center;
  }
  .verdict .serif {
    color: var(--ink);
    font-size: 21px;
    line-height: 1.2;
  }
  .who {
    margin-top: 4px;
    color: var(--ink-2);
    font-size: 15px;
  }
  .strip {
    margin: 0 calc(-1 * var(--gutter));
    padding: 4px var(--gutter) 6px;
    overflow-x: auto;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
  }
  .strip::-webkit-scrollbar {
    display: none;
  }
  ol {
    position: relative;
    display: flex;
    align-items: stretch;
    gap: 6px;
    width: max-content;
    min-width: 100%;
    justify-content: safe center;
  }
  /* Le fil de la frise, derrière les planches. */
  ol::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 12px;
    height: 3px;
    background: var(--ink);
  }
  .done {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: var(--w);
  }
  .done button {
    display: block;
    width: 100%;
    aspect-ratio: 0.74;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-frame);
    overflow: hidden;
    cursor: zoom-in;
  }
  .tag {
    padding: 1px 8px;
    border: var(--line) solid var(--ink);
    border-radius: var(--r-pill);
    background: var(--surface);
    font-size: 14px;
    font-weight: 800;
    line-height: 1.5;
  }
  .fresh button {
    animation: pop 420ms var(--ease-pop);
  }
  .ok button,
  .ok .tag {
    border-color: var(--blue);
  }
  .ok button {
    box-shadow: 0 0 0 3px var(--blue);
  }
  .ok .tag {
    background: var(--blue);
    color: var(--on-blue);
  }
  .ko button,
  .ko .tag {
    border-color: var(--red);
  }
  .ko button {
    box-shadow: 0 0 0 3px var(--red);
  }
  .ko .tag {
    background: var(--red);
    color: var(--on-red);
  }
  .slot-box {
    display: flex;
    padding-bottom: 32px;
  }
  .slot {
    display: grid;
    place-items: center;
    width: clamp(44px, 12vw, 64px);
    border: 2.5px dashed var(--ink);
    border-radius: var(--r-frame);
    background: color-mix(in srgb, var(--print-c) 38%, var(--surface));
    transition:
      transform var(--d-state) var(--ease-out),
      background-color var(--d-state) var(--ease-out);
  }
  .slot.over {
    background: var(--print-c);
    color: #16130e;
    transform: scale(1.08);
  }
  @media (hover: hover) {
    .slot:hover {
      background: var(--print-c);
      color: #16130e;
    }
  }
  .ends {
    display: flex;
    justify-content: space-between;
    color: var(--ink-3);
    font-size: 13px;
    font-weight: 700;
  }
  @keyframes deal {
    from {
      opacity: 0;
      transform: translateY(-14px) rotate(-2deg);
    }
  }
  @keyframes pop {
    from {
      transform: scale(0.8);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .card,
    .year,
    .fresh button {
      animation: none;
    }
  }
  /* Petit téléphone debout : tout rapetisse, rien ne se recouvre. */
  @media (max-height: 640px) and (max-width: 639px) {
    .line {
      --w: 62px;
      gap: 8px;
    }
    .card-area {
      gap: 8px;
    }
    .card {
      min-height: 96px;
    }
    .ask {
      font-size: 22px;
    }
    .year {
      font-size: 38px;
    }
    .verdict .serif {
      font-size: 18px;
    }
  }
  /* Téléphone couché : la planche à gauche de la question, la frise dessous. */
  @media (max-height: 520px) {
    .line {
      --w: 58px;
      gap: 6px;
    }
    .card-area {
      flex-direction: row;
    }
    .card {
      min-height: 0;
      height: 100%;
      flex: none;
    }
    .year {
      font-size: 34px;
    }
    .ends {
      display: none;
    }
  }
</style>
