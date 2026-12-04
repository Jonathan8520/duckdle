<script lang="ts">
  // La série de défis du jour : les jours de la semaine, cochés quand le défi a été joué.
  import Check from "@lucide/svelte/icons/check";
  import { getState, bestStreak } from "../lib/store";
  import { progress, streak } from "../lib/progress.svelte";
  import { previousDay, parseDay, addDays } from "../lib/dates";
  import { t, locale, formatNumber } from "../lib/i18n.svelte";

  const days = $derived(streak());
  const best = $derived.by(() => {
    progress.version;
    return Math.max(days, bestStreak(previousDay));
  });
  // Du lundi au dimanche de la semaine en cours.
  const week = $derived.by(() => {
    progress.version;
    const today = progress.today;
    const played = getState().daily;
    const offset = (parseDay(today).getDay() + 6) % 7;
    const monday = addDays(today, -offset);
    const name = new Intl.DateTimeFormat(locale(), { weekday: "narrow" });
    const long = new Intl.DateTimeFormat(locale(), { weekday: "long" });
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDays(monday, i);
      const done = Boolean(played[key]);
      const state = done ? "streak.day_done" : key === today ? "streak.day_today" : key > today ? "streak.day_future" : "streak.day_missed";
      return { key, label: name.format(parseDay(key)), spoken: t(state, { day: long.format(parseDay(key)) }), done, today: key === today, future: key > today };
    });
  });
</script>

<section class="streak" aria-labelledby="streak-title">
  <div class="top">
    <h2 id="streak-title" class="title">{t("streak.title")}</h2>
    {#if best > 0}<span class="best">{t("streak.record", { n: formatNumber(best) })}</span>{/if}
  </div>
  {#if days > 0}
    <p class="count"><span class="display num">{formatNumber(days)}</span> {t("streak.days", { n: days })}</p>
  {/if}
  <ol class="week">
    {#each week as day (day.key)}
      <li class:done={day.done} class:today={day.today} class:future={day.future}>
        <span class="box">{#if day.done}<Check size={14} strokeWidth={3.2} aria-hidden="true" />{/if}</span>
        <span class="label" aria-hidden="true">{day.label}</span>
        <span class="visually-hidden">{day.spoken}</span>
      </li>
    {/each}
  </ol>
  {#if days === 0}<p class="hint">{best > 0 ? t("streak.restart") : t("streak.none")}</p>{/if}
</section>

<style>
  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .title {
    font-family: var(--f-display);
    font-size: 26px;
    font-weight: 800;
    line-height: 1;
  }
  .best {
    color: var(--ink-3);
    font-weight: 700;
    font-size: 14px;
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-top: 4px;
    font-weight: 800;
    color: var(--ink-2);
  }
  .count .display {
    color: var(--ink);
    font-size: 52px;
    line-height: 0.95;
  }
  .week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 6px;
    margin-top: 12px;
  }
  li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .box {
    display: grid;
    place-items: center;
    width: 100%;
    max-width: 44px;
    height: 28px;
    border: var(--line) solid var(--ink-3);
    border-radius: 4px;
  }
  .done .box {
    border-color: var(--blue);
    background: var(--blue);
    color: var(--on-blue);
  }
  .today:not(.done) .box {
    border: 2px dashed var(--ink);
    background: var(--yellow-wash);
  }
  .future .box {
    border-color: var(--rule);
  }
  .label {
    color: var(--ink-3);
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
  }
  .today .label {
    color: var(--ink);
  }
  .hint {
    margin-top: 10px;
    color: var(--ink-2);
    font-size: 14px;
  }
</style>
