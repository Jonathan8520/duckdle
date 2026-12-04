<script lang="ts">
  // Le défi du jour : une affiche (planche en bichromie, sans légende pour ne rien dévoiler),
  // son numéro, le thème, et le bouton pour jouer ou revoir son résultat.
  import Play from "@lucide/svelte/icons/play";
  import Eye from "@lucide/svelte/icons/eye";
  import ComicImage from "../ui/ComicImage.svelte";
  import Button from "../ui/Button.svelte";
  import Marks from "../ui/Marks.svelte";
  import type { DayResult } from "../lib/store";
  import { t, parts, formatNumber } from "../lib/i18n.svelte";

  interface Props {
    number: number | null;
    mode: string;
    art: string | null;
    rounds: number;
    done: DayResult | null;
    // Défi pas encore prêt.
    missing?: boolean;
  }
  let { number, mode, art, rounds, done, missing = false }: Props = $props();
  const issue = $derived(number ? parts("daily.issue") : []);
  // « Kiosque : France » se suffit ; « Thème : Kiosque : France » ferait un deux-points de trop.
</script>

<section class="daily" aria-labelledby="daily-title">
  <div class="poster">
    {#if art}<ComicImage image={art} duotone position="50% 60%" eager />{/if}
    <h2 class="caption" id="daily-title">{t("daily.title")}</h2>
  </div>
  <div class="body">
    {#if missing || !number}
      <p class="preparing">{t("daily.preparing")}</p>
    {:else}
      <div class="head">
        <p class="issue display" aria-label={t("daily.title_n", { n: number })}>
          {#each issue as part, i (i)}
            {#if "slot" in part}<span class="n num">{formatNumber(number)}</span>{:else}<span class="pre">{part.text}</span>{/if}
          {/each}
        </p>
        <div class="theme">
          <p class="mode">{mode.includes(":") ? mode : t("daily.theme", { mode })}</p>
          <p class="rules">{t("daily.one_try", { n: rounds })}</p>
        </div>
      </div>
      {#if done}
        <div class="result">
          <Marks marks={done.marks} total={rounds} label={t("daily.your_score", { points: t("common.points", { n: done.score }) })} />
          <p class="score"><span class="display num">{formatNumber(done.score)}</span> {t("common.pts")}</p>
        </div>
        <Button variant="outline" size="lg" block icon={Eye} href="#/jour">{t("daily.see_result")}</Button>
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
  .caption {
    position: absolute;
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
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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
      font-size: 64px;
    }
    .pre {
      font-size: 26px;
    }
  }
</style>
