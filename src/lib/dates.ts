// Jours au format AAAA-MM-JJ, dans le fuseau du joueur.
import { FIRST_EDITION } from "./first";

export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// L'édition à jouer aujourd'hui. Le jour de la première, l'Amérique est encore la veille : elle joue
// déjà celle-là.
export function playDay(now = new Date()): string {
  const today = dayKey(now);
  return today < FIRST_EDITION ? FIRST_EDITION : today;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((parseDay(toKey).getTime() - parseDay(fromKey).getTime()) / 86400000);
}

export function previousDay(key: string): string {
  const d = parseDay(key);
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

export const isDayKey = (text: unknown): text is string => typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text);

// Secondes avant minuit (heure locale).
export function secondsUntilMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
}
