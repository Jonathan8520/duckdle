// Version de la progression : change à chaque partie enregistrée, synchronisation ou autre
// onglet. Les écrans la lisent pour se recalculer.
import { watchState, dailyStreak } from "./store";
import { playDay, previousDay } from "./dates";

export const progress = $state({ version: 0, today: playDay() });

watchState(() => {
  progress.version += 1;
});

// Le défi change à minuit, heure du joueur : on vérifie de temps en temps.
setInterval(() => {
  const today = playDay();
  if (today !== progress.today) progress.today = today;
}, 30_000);

export function streak(): number {
  progress.version;
  return dailyStreak(progress.today, previousDay);
}
