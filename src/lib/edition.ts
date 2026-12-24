// L'édition du jour : quatre jeux, quatre encres. Chaque jeu terminé imprime la sienne sur la
// planche du jour, qui n'apparaît en couleurs qu'une fois les quatre passés.

import type { Edition, MiniId } from "./minis";
import type { People } from "./data.svelte";
import { getState, dailyResult, archiveResult, type DayResult, type MiniResult } from "./store";
import { t, formatNumber } from "./i18n.svelte";

export type GameId = MiniId | "daily";
export type Ink = "y" | "c" | "m" | "k";
// Dans l'ordre proposé : les jeux qui ne demandent rien d'abord, le grand défi pour finir.
export const GAMES: { id: GameId; ink: Ink }[] = [
  { id: "odd", ink: "y" },
  { id: "line", ink: "c" },
  { id: "title", ink: "m" },
  { id: "daily", ink: "k" },
];
export const inkOf = (id: GameId): Ink => GAMES.find((g) => g.id === id)!.ink;

const cache = new Map<string, Promise<Edition | null>>();

// Les dessinateurs connus, complétés de ceux que seule cette édition nomme encore.
export function peopleOf(people: People, edition: Edition | null): People {
  const extra = Object.entries(edition?.names ?? {}).filter(([code]) => !people[code]);
  return extra.length ? { ...people, ...Object.fromEntries(extra.map(([code, name]) => [code, { name }])) } : people;
}

// null : pas d'édition ce jour-là (avant la première, ou calendrier pas encore prolongé).
export function loadEdition(day: string): Promise<Edition | null> {
  if (!cache.has(day)) {
    const promise = fetch(`data/edition/${day}.json`).then((response) => {
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`édition ${day} : HTTP ${response.status}`);
      return response.json() as Promise<Edition>;
    });
    cache.set(day, promise);
    promise.catch(() => cache.delete(day));
  }
  return cache.get(day)!;
}

// Première édition à quatre jeux (scripts/build-edition.mjs).
export const FIRST_EDITION = "2026-12-24";
export const hasEdition = (day: string): boolean => day >= FIRST_EDITION;

export const MINI_TOTAL: Record<MiniId, number> = { odd: 5, line: 6, title: 5 };

export function miniResult(day: string, id: MiniId): MiniResult | null {
  return getState().minis[day]?.[id] ?? null;
}
export const miniDone = (day: string, id: MiniId): boolean => (miniResult(day, id)?.marks.length ?? 0) >= MINI_TOTAL[id];

// Le grand défi : le résultat du jour même, sinon celui d'une partie rejouée ensuite, sinon ce
// qui a été commencé.
export function challengeResult(day: string): DayResult | null {
  const official = dailyResult(day);
  return official && !official.partial ? official : (archiveResult(day) ?? official);
}
export function dailyDone(day: string): boolean {
  const own = challengeResult(day);
  return Boolean(own && !own.partial);
}

export function inksOf(day: string): Record<Ink, boolean> {
  return { y: miniDone(day, "odd"), c: miniDone(day, "line"), m: miniDone(day, "title"), k: dailyDone(day) };
}
export const inkCount = (inks: Record<Ink, boolean>): number => Object.values(inks).filter(Boolean).length;

// Le jeu à proposer ensuite, le premier pas encore fini.
export function nextGame(day: string): GameId | null {
  const inks = inksOf(day);
  return GAMES.find((g) => !inks[g.ink])?.id ?? null;
}

export const countOk = (marks: string[]): number => marks.filter((m) => m === "ok" || m === "fast").length;

// Texte à partager : une ligne par jeu, sans rien dévoiler.
const DOT: Record<GameId, string> = { odd: "🟡", line: "🔵", title: "🟣", daily: "⚫" };
export function shareText(day: string, number: number): string {
  const lines = [t("share.edition", { n: number })];
  for (const { id } of GAMES) {
    if (id === "daily") {
      const own = challengeResult(day);
      if (own && !own.partial) lines.push(`${DOT.daily} ${squares(own.marks)} ${formatNumber(own.score)}`);
    } else if (miniDone(day, id)) lines.push(`${DOT[id]} ${squares(miniResult(day, id)!.marks)}`);
  }
  return lines.join("\n");
}
const squares = (marks: string[]): string => marks.map((m) => (m === "ok" || m === "fast" ? "🟩" : m === "skip" ? "⬜" : "🟥")).join("");
