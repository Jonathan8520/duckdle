<script lang="ts">
  // Le défi du jour : une affiche (planche en bichromie, sans légende pour ne rien dévoiler),
  // son numéro, le thème, et le bouton pour jouer, reprendre ou revoir son résultat.
  import Play from "@lucide/svelte/icons/play";
  import Eye from "@lucide/svelte/icons/eye";
  import ComicImage from "../ui/ComicImage.svelte";
  import Button from "../ui/Button.svelte";
  import Marks from "../ui/Marks.svelte";
  import { shownMarks, type DayResult } from "../lib/store";
  import { t, parts, formatNumber, orOffline } from "../lib/i18n.svelte";

  interface Props {
    number: number | null;
    mode: string;
    art: string | null;
    rounds: number;
    done: DayResult | null;
    // loading : données en route ; missing : pas de défi aujourd'hui ; error : calendrier injoignable.
    status: "loading" | "ready" | "missing" | "error";
  }
  let { number, mode, art, rounds, done, status }: Props = $props();
  const issue = $derived(number ? parts("daily.issue") : []);
  const ready = $derived(status === "ready" && Boolean(number));
  const marks = $derived(done ? shownMarks(done) : []);
</script>

<section class="daily" class:loading={status === "loading"} aria-labelledby="daily-title" aria-busy={status === "loading" || undefined}>
  <div class="poster">
    {#if art}<ComicImage image={art} duotone position="50% 60%" eager />{/if}
    {#if ready}<a class="poster-link" href="#/jour" tabindex="-1" aria-hidden="true"></a>{/if}
    <h2 class="caption" id="daily-title">{t("daily.title")}</h2>
  </div>
  <div class="body">
    {#if status === "loading"}
      <div class="head" aria-hidden="true">
        <span class="ghost ghost-n"></span>
        <span class="ghost ghost-theme"></span>
      </div>
      <Button variant="primary" size="lg" block icon={Play} disabled>{t("daily.play")}</Button>
    {:else if !ready}
      <p class="preparing">{status === "error" ? orOffline(t("problem.network")) : t("daily.preparing")}</p>
    {:else}
      <div class="head">
        <p class="issue display" aria-label={t("daily.title_n", { n: number ?? 0 })}>
          {#each issue as part, i (i)}
            {#if "slot" in part}<span class="n num">{formatNumber(number ?? 0)}</span>{:else}<span class="pre">{part.text}</span>{/if}
          {/each}
        </p>
        <div class="theme">
          <!-- « Kiosque : France » se suffit ; « Thème : Kiosque : France » ferait un deux-points de trop. -->
          <p class="mode">{mode.includes(":") ? mode : t("daily.theme", { mode })}</p>
          {#if !done}<p class="rules">{t("daily.one_try", { n: rounds })}</p>{/if}
        </div>
      </div>
      {#if done}
        <div class="result">
          <Marks {marks} total={rounds} label={t("daily.your_score", { points: t("common.points", { n: done.score }) })} />
          <p class="score"><span class="display num">{formatNumber(done.score)}</span> {t("common.pts")}</p>
        </div>
        {#if done.partial && marks.length < rounds}
          <Button variant="primary" size="lg" block icon={Play} href="#/jour">{t("daily.resume")}</Button>
        {:else}
          <Button variant="outline" size="lg" block icon={Eye} href="#/jour">{t("daily.see_result")}</Button>
        {/if}
      {:else}
        <Button variant="primary" size="lg" block icon={Play} href="#/jour">{t("daily.play")}</Button>
      {/if}
    {/if}
  </div>
</section>

<style>
  .daily {
    display: grid;
    grid-template-rows: auto 1fr;
    border: var(--frame) solid var(--ink);
    border-radius: var(--r-box);
    background: var(--surface);
    overflow: hidden;
  }
  .poster {
    position: relative;
    height: clamp(150px, 42vw, 220px);
    border-bottom: var(--frame) solid var(--ink);
    background: var(--yellow);
  }
  /* Toute l'affiche mène au défi, comme son bouton (qui reste le seul arrêt au clavier). */
  .poster-link {
    position: absolute;
    inset: 0;
  }
  .caption {
    position: absolute;
    pointer-events: none;
    top: 12px;
    left: 12px;
    padding: 4px 8px 3px;
    border: var(--line) solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 14px 16px 16px;
  }
  .head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }
  .issue {
    display: flex;
    align-items: baseline;
    line-height: 0.8;
    white-space: nowrap;
  }
  .pre {
    font-size: 26px;
    margin-right: 2px;
  }
  .n {
    font-size: 64px;
  }
  .theme {
    min-width: 0;
    text-align: right;
    overflow-wrap: anywhere;
  }
  .mode {
    font-weight: 800;
    font-size: 16px;
  }
  .rules {
    margin-top: 2px;
    color: var(--ink-2);
    font-size: 14px;
  }
  .result {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    min-width: 0;
  }
  .score {
    color: var(--ink-2);
    font-weight: 800;
    white-space: nowrap;
  }
  .score .display {
    color: var(--ink);
    font-size: 28px;
  }
  .preparing {
    color: var(--ink-2);
    font-size: 16px;
  }
  /* En attendant les données : la place du numéro et du thème, sans texte trompeur. */
  .ghost {
    display: block;
    border-radius: 6px;
    background: var(--paper-2);
    animation: breathe 1.4s var(--ease-io) infinite;
  }
  .ghost-n {
    width: 96px;
    height: 52px;
  }
  .ghost-theme {
    width: 120px;
    height: 34px;
  }
  @keyframes breathe {
    50% {
      opacity: 0.5;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ghost {
      animation: none;
    }
  }
  /* Grand écran : l'affiche à gauche, le défi à droite. */
  @media (min-width: 720px) {
    .daily {
      grid-template-rows: none;
      grid-template-columns: minmax(0, 1.25fr) minmax(280px, 1fr);
      min-height: 100%;
    }
    .poster {
      height: auto;
      min-height: 300px;
      border-bottom: 0;
      border-right: var(--frame) solid var(--ink);
    }
    .body {
      justify-content: center;
      gap: 18px;
      padding: 28px;
    }
    .head {
      flex-direction: column;
      align-items: flex-start;
      gap: 14px;
    }
    .theme {
      text-align: left;
    }
    .n {
      font-size: 120px;
    }
    .pre {
      font-size: 40px;
    }
    .mode {
      font-size: 18px;
    }
  }
  /* Téléphone couché : le défi doit tenir avec son bouton au-dessus de la barre d'onglets. */
  @media (min-width: 720px) and (max-height: 520px) {
    .poster {
      min-height: 0;
    }
    .body {
      gap: 12px;
      padding: 16px 20px;
    }
    .head {
      gap: 8px;
    }
    .n {
      font-size: 56px;
    }
    .pre {
      font-size: 24px;
    }
  }
  /* Téléphone couché bas (Android 360 px) : le numéro rétrécit encore. */
  @media (min-width: 720px) and (max-height: 400px) {
    .body {
      gap: 10px;
      padding: 12px 18px;
    }
    .head {
      flex-direction: row;
      align-items: flex-end;
      gap: 12px;
    }
    .n {
      font-size: 44px;
    }
    .pre {
      font-size: 20px;
    }
    .rules {
      display: none;
    }
  }
</style>
