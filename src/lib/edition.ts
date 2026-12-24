// L'édition du jour : quatre jeux, quatre encres. Chaque jeu terminé imprime la sienne sur la
// planche du jour, qui n'a toutes ses couleurs qu'une fois les quatre passées.

import { ROUNDS, type Edition, type GameId } from "./minis";
import { getState, type Mark, type MiniResult } from "./store";
import { t } from "./i18n.svelte";
import { daysBetween } from "./dates";
import { FIRST_EDITION } from "./first";
import { siteUrl } from "./router.svelte";

export type Ink = "k" | "c" | "m" | "y";
// Le noir d'abord : un beau dessin au trait dès le premier jeu, les couleurs ensuite, et la planche
// n'est complète qu'au dernier.
export const GAMES: { id: GameId; ink: Ink }[] = [
  { id: "odd", ink: "k" },
  { id: "line", ink: "c" },
  { id: "title", ink: "m" },
  { id: "artist", ink: "y" },
];
export const inkOf = (id: GameId): Ink => GAMES.find((g) => g.id === id)!.ink;

const cache = new Map<string, Promise<Edition | null>>();

// null : pas d'édition ce jour-là (calendrier pas encore prolongé).
export function loadEdition(day: string): Promise<Edition | null> {
  if (!cache.has(day)) {
    const read = async (mode?: RequestCache): Promise<Edition | null> => {
      const response = await fetch(`data/edition/${day}.json`, mode && { cache: mode });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`édition ${day} : HTTP ${response.status}`);
      return response.json();
    };
    const promise = read().then(async (edition) => {
      // Une édition d'avant le format actuel, restée dans le cache du navigateur.
      const fresh = edition && edition.v !== 2 ? await read("reload") : edition;
      return fresh?.v === 2 ? fresh : null;
    });
    cache.set(day, promise);
    promise.catch(() => cache.delete(day));
  }
  return cache.get(day)!;
}

export const hasEdition = (day: string): boolean => day >= FIRST_EDITION;
export const editionNumber = (day: string): number => daysBetween(FIRST_EDITION, day) + 1;

export const gameResult = (day: string, id: GameId): MiniResult | null => getState().minis[day]?.[id] ?? null;
export const gameDone = (day: string, id: GameId): boolean => (gameResult(day, id)?.marks.length ?? 0) >= ROUNDS[id];

export type Inks = Record<Ink, boolean>;
export const inksOf = (day: string): Inks => Object.fromEntries(GAMES.map(({ id, ink }) => [ink, gameDone(day, id)])) as Inks;
export const inkCount = (inks: Inks): number => Object.values(inks).filter(Boolean).length;

// Le jeu à proposer ensuite, le premier pas encore fini.
export const nextGame = (day: string): GameId | null => GAMES.find(({ id }) => !gameDone(day, id))?.id ?? null;

// Bonnes réponses, sur les planches réellement montrées : une image introuvable ne coûte rien.
export function tally(marks: Mark[], total = marks.length): { n: number; total: number } {
  return { n: marks.filter((m) => m === "ok").length, total: total - marks.filter((m) => m === "skip").length };
}

// Texte à partager : une ligne par jeu, sans rien dévoiler, et l'adresse de ce jour-là.
const SQUARE: Record<Mark, string> = { ok: "🟩", fast: "🟩", ko: "🟥", time: "🟥", skip: "⬜" };
export function shareText(day: string): string {
  const lines = GAMES.flatMap(({ id }) => {
    const marks = gameResult(day, id)?.marks ?? [];
    if (!marks.length) return [];
    const { n, total } = tally(marks);
    return [`${t(`mini.${id}.name`)} ${n}/${total} ${marks.map((m) => SQUARE[m]).join("")}`];
  });
  return [t("share.edition", { n: editionNumber(day) }), ...lines].join("\n");
}
export const editionUrl = (day: string): string => siteUrl("edition", day);
