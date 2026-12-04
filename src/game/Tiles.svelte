<script lang="ts">
  // Les neuf dessinateurs. Chacun n'est la bonne réponse qu'une fois : une fois trouvé (ou
  // manqué), il garde le numéro de sa case et son verdict.
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import Avatar from "../ui/Avatar.svelte";
  import type { People } from "../lib/data.svelte";
  import { t } from "../lib/i18n.svelte";
  import { splitName } from "../lib/names";

  interface Props {
    artists: string[];
    people: People;
    // Dessinateur déjà réponse d'une case : son numéro et si on l'avait trouvé.
    used: Record<string, { n: number; correct: boolean }>;
    // Réponse de la case en cours, une fois donnée.
    answer: string | null;
    guess: string | null;
    disabled: boolean;
    // Avant la première case : les noms se lisent, mais ne se touchent pas encore.
    idle?: boolean;
    showKeys: boolean;
    pressed?: string | null;
    onguess: (code: string) => void;
  }
  let { artists, people, used, answer, guess, disabled, idle = false, showKeys, pressed = null, onguess }: Props = $props();

  // Nom de famille en plusieurs mots et long (« Cañizares Sanchez ») : il prend deux lignes et
  // le prénom s'efface dans une tuile étroite ; les initiales viennent alors du nom affiché.
  const isLong = (last: string) => last.includes(" ") && last.length > 13;

  // Longueurs utiles pour que le texte tienne dans la tuile (voir .first et .last).
  function fit(first: string, last: string): string {
    const longest = Math.max(...last.split(" ").map((word) => word.length));
    return `--n-first: ${Math.max(first.length, 1)}; --n-last: ${last.length}; --n-word: ${longest}`;
  }
</script>

<div class="tiles" class:idle role="group" aria-label={t("game.artists")}>
  {#each artists as code, i (code)}
    {@const artist = people[code]}
    {@const right = answer === code}
    {@const wrong = answer !== null && guess === code && guess !== answer}
    {@const past = used[code] && !right ? used[code] : null}
    {@const [first, last] = splitName(artist?.name || code)}
    <button
      type="button"
      class="tile"
      class:right
      class:wrong
      class:done={past !== null}
      class:dim={answer !== null && !right && !wrong}
      class:pressed={pressed === code}
      disabled={disabled || past !== null || answer !== null}
      aria-keyshortcuts={showKeys && !past ? String(i + 1) : undefined}
      aria-label={past ? `${artist?.name || code}, ${t(past.correct ? "game.used_right" : "game.used_wrong", { n: past.n })}` : undefined}
      onclick={() => onguess(code)}
    >
      {#if showKeys && !idle && !past && answer === null}<span class="key" aria-hidden="true">{i + 1}</span>{/if}
      <span class="face">
        {#if right}
          <span class="mark good"><Check size={22} strokeWidth={3} aria-hidden="true" /></span>
        {:else if wrong}
          <span class="mark bad"><X size={22} strokeWidth={3} aria-hidden="true" /></span>
        {:else if past}
          <span class="seal" class:found={past.correct} aria-hidden="true">
            {#if past.correct}<Check size={13} strokeWidth={3.2} />{:else}<X size={13} strokeWidth={3.2} />{/if}
            {t("game.used", { n: past.n })}
          </span>
        {:else}
          <Avatar {artist} label={isLong(last) ? last : undefined} />
        {/if}
      </span>
      <span class="name" class:long={isLong(last)} style={fit(first, last)}>
        {#if first}<span class="first">{first}</span>{/if}
        <span class="last">{last}</span>
      </span>
    </button>
  {/each}
</div>

<style>
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .tile {
    --edge: 3px;
    --avatar: 38px;
    --pad-t: 9px;
    --pad-b: 8px;
    --gap: 6px;
    --fs-first: 12.5px;
    --fs-last: 15px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: var(--gap);
    min-width: 0;
    /* La hauteur voulue par la mise en page, mais jamais moins que le contenu : un nom
       n'est jamais rogné. */
    height: max(var(--tile-h, 92px), calc(var(--pad-t) + var(--pad-b) + var(--face-h, calc(var(--avatar) + var(--gap))) + 1.12 * (var(--fs-first) + var(--fs-last)) + 4px));
    padding: var(--pad-t) 6px var(--pad-b);
    border: var(--line) solid var(--ink);
    border-radius: var(--r-ctl);
    background: var(--surface);
    color: var(--ink);
    box-shadow: inset 0 calc(var(--edge) * -1) 0 var(--key);
    transition:
      transform var(--d-press) var(--ease-out),
      box-shadow var(--d-press) var(--ease-out),
      background-color var(--d-state) var(--ease-out),
      border-color var(--d-state) var(--ease-out),
      color var(--d-state) var(--ease-out),
      opacity 260ms var(--ease-out);
    -webkit-user-select: none;
    user-select: none;
    overflow: hidden;
    /* Les noms se règlent sur la largeur de la tuile (unités cqi). */
    container-type: inline-size;
  }
  .tile:not(:disabled):active,
  .tile.pressed {
    transform: translateY(1px);
    --edge: 1px;
    background: var(--yellow-wash);
  }
  @media (hover: hover) {
    .tile:not(:disabled):hover {
      background: var(--yellow-wash);
    }
  }
  .tile:disabled {
    cursor: default;
  }
  /* Écran de départ : tuiles à plat, plus pâles, pour ne pas inviter à toucher. */
  .idle .tile {
    border-color: var(--ink-3);
    box-shadow: none;
    color: var(--ink-2);
  }
  .key {
    position: absolute;
    top: 6px;
    left: 6px;
    display: grid;
    place-items: center;
    min-width: 19px;
    height: 19px;
    padding: 0 4px;
    border: 1px solid var(--ink-3);
    border-radius: 5px;
    color: var(--ink-2);
    font-size: 11px;
    font-weight: 800;
    line-height: 1;
  }
  .face {
    display: grid;
    place-items: center;
    flex: none;
    height: var(--avatar);
  }
  .name {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 100%;
    line-height: 1.12;
    text-align: center;
  }
  .first,
  .last {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Un nom trop long pour la tuile rapetisse un peu plutôt que d'être coupé. */
  .first {
    font-size: max(10.5px, min(var(--fs-first), 100cqi / (var(--n-first) * 0.55)));
    font-weight: 500;
    color: var(--ink-2);
  }
  .last {
    font-size: max(11.5px, min(var(--fs-last), 100cqi / (var(--n-last) * 0.6)));
    font-weight: 800;
  }
  /* Nom de famille en plusieurs mots (« Ferioli Pelaez ») dans une tuile étroite : il passe
     sur deux lignes, à la place du prénom, qui reste lu par les lecteurs d'écran. */
  @container (max-width: 140px) {
    .long .first {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .long .last {
      font-size: max(11.5px, min(var(--fs-last), 100cqi / (var(--n-word) * 0.6)));
      white-space: normal;
      text-wrap: balance;
    }
  }
  .mark {
    display: grid;
    place-items: center;
    width: var(--avatar);
    height: var(--avatar);
    border-radius: 50%;
  }
  .mark.good {
    background: var(--on-blue);
    color: var(--blue);
    animation: pop 360ms var(--ease-pop) both;
  }
  .mark.bad {
    background: var(--red);
    color: var(--on-red);
    animation: pop 360ms var(--ease-pop) both;
  }
  .seal {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: 24px;
    padding: 0 8px 0 6px;
    border: 1.5px solid var(--ink-2);
    border-radius: var(--r-pill);
    color: var(--ink-2);
    font-family: var(--f-display);
    font-size: 15px;
    font-weight: 800;
    line-height: 1;
  }
  .seal.found {
    border-color: var(--blue);
    color: var(--blue);
  }
  /* Déjà réponse d'une case : découpée, comme un coupon. */
  .done {
    background: transparent;
    border-style: dashed;
    border-color: var(--ink-3);
    box-shadow: none;
  }
  .done .first,
  .done .last {
    color: var(--ink-2);
  }
  .right {
    background: var(--blue);
    border-color: var(--blue);
    color: var(--on-blue);
    box-shadow: none;
    opacity: 1;
  }
  .right .first {
    color: var(--on-blue);
  }
  .wrong {
    border-color: var(--red);
    color: var(--red);
    background: repeating-linear-gradient(135deg, var(--red-wash) 0 6px, var(--surface) 6px 9px);
    box-shadow: none;
    animation: shake 320ms var(--ease-out);
  }
  .wrong .first {
    color: var(--red);
  }
  .dim {
    opacity: 0.4;
  }
  @keyframes pop {
    from {
      transform: scale(0.4);
      opacity: 0;
    }
  }
  @keyframes shake {
    20% {
      transform: translateX(-4px);
    }
    40% {
      transform: translateX(4px);
    }
    60% {
      transform: translateX(-3px);
    }
    80% {
      transform: translateX(2px);
    }
  }
  /* Grandes tuiles (ordinateur) : plus d'air. */
  @media (min-width: 900px) and (min-height: 760px) {
    .tile {
      --avatar: 44px;
      --gap: 8px;
      --pad-t: 12px;
      --fs-first: 13px;
      --fs-last: 16px;
    }
  }
  /* Écran bas : visages plus petits, puis plus de visage du tout. */
  @media (max-height: 720px) {
    .tile {
      --avatar: 26px;
      --gap: 3px;
      --pad-t: 7px;
      --pad-b: 6px;
      --fs-first: 12px;
      --fs-last: 14px;
      padding-left: 5px;
      padding-right: 5px;
    }
  }
  @media (max-height: 660px) {
    .tile {
      --avatar: 24px;
      --face-h: 0px;
      justify-content: center;
    }
    .face {
      display: none;
    }
    /* Une tuile marquée garde son visage (le verdict) et perd le prénom : même hauteur. */
    .right .face,
    .wrong .face,
    .done .face {
      display: grid;
    }
    .right .first,
    .wrong .first,
    .done .first {
      display: none;
    }
  }
  @media (max-width: 359px) {
    .tile {
      --fs-last: 13.5px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wrong {
      animation: none;
    }
  }
  /* Contraste élevé : la bonne réponse en trait plein et épais, la mauvaise en pointillés. */
  @media (forced-colors: active) {
    .right {
      border: 4px solid Highlight;
    }
    .wrong {
      border: 3px dashed Mark;
    }
  }
</style>
