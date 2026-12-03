// Construction des parties : mode au hasard, défi du jour, défi passé, défi entre amis.

import { loadMeta, loadMode, loadDaily, archivedItems, allPeople, type Item, type People } from "./data.svelte";
import { rngFrom, randomSeed, shuffle, pick, weightedSample } from "./rng";
import { seenSet, getState, type GameKind } from "./store";
import { daysBetween, isDayKey } from "./dates";
import { decodeChallenge } from "./challenge";

export const ARTISTS_PER_GAME = 9;
export const ROUNDS = 8;

export interface GameSetup {
  kind: GameKind;
  modeId: string;
  day: string | null;
  // Numéro du défi du jour (ou du défi passé).
  number?: number;
  // Score à battre (défi entre amis).
  target?: number;
  // Les neuf dessinateurs, dans l'ordre des tuiles.
  artists: string[];
  rounds: Item[];
  // Autres cases de chaque dessinateur, si une image ne se charge pas.
  spares: Map<string, Item[]>;
  people: People;
  // Entraînement sans chrono : rien n'est compté.
  zen?: boolean;
}

export async function modeGame(modeId: string, { zen = false, focus = null as string[] | null } = {}): Promise<GameSetup> {
  const [mode, people] = await Promise.all([loadMode(modeId), allPeople()]);
  const rnd = rngFrom(randomSeed());
  let chosen: string[];
  if (focus && focus.length >= ARTISTS_PER_GAME) {
    chosen = shuffle(focus.filter((code) => mode.byArtist.has(code)), rnd).slice(0, ARTISTS_PER_GAME);
  } else {
    // Poids calculés par le pipeline (notoriété) ; à défaut, la racine du nombre d'histoires.
    const weights = mode.weights?.length ? mode.weights : mode.counts?.length ? mode.counts.map((c) => Math.sqrt(c)) : mode.artists.map(() => 1);
    chosen = weightedSample(mode.artists, weights, ARTISTS_PER_GAME, rnd);
  }
  const answers = shuffle(chosen, rnd).slice(0, ROUNDS);
  const seen = seenSet();
  const rounds = answers.map((code) => {
    const list = mode.byArtist.get(code) || [];
    const fresh = list.filter((item) => !seen.has(item.id));
    return pick(fresh.length ? fresh : list, rnd);
  });
  return {
    kind: "mode",
    modeId,
    day: null,
    artists: shuffle(chosen, rnd),
    rounds,
    spares: new Map(chosen.map((code) => [code, mode.byArtist.get(code) || []])),
    people,
    zen,
  };
}

// Les dessinateurs que le joueur reconnaît le moins bien dans un mode (révision) : les plus
// ratés d'abord (taux lissé : un seul raté ne pèse pas comme dix), complétés au besoin par
// les plus connus du mode. Il faut en avoir déjà croisé quelques-uns.
export const REVIEW_MIN_SEEN = 6;
export async function weakArtists(modeId: string): Promise<string[] | null> {
  const mode = await loadMode(modeId);
  const stats = getState().artists;
  const playable = mode.artists.filter((code) => mode.byArtist.has(code));
  const seen = playable.filter((code) => (stats[code]?.seen || 0) > 0);
  if (seen.length < REVIEW_MIN_SEEN) return null;
  const rate = (code: string) => (stats[code].right + 1) / (stats[code].seen + 2);
  const weakest = [...seen].sort((a, b) => rate(a) - rate(b)).slice(0, ARTISTS_PER_GAME + 1);
  const rest = playable.filter((code) => !weakest.includes(code));
  return [...weakest, ...rest].slice(0, Math.max(ARTISTS_PER_GAME, weakest.length));
}

interface FixedInput { kind: GameKind; modeId: string; artistCodes: string[]; roundIds: string[]; seed: string; day: string | null; target?: number }

export async function fixedGame({ kind, modeId, artistCodes, roundIds, seed, day, target }: FixedInput): Promise<GameSetup | null> {
  const [mode, people] = await Promise.all([loadMode(modeId).catch(() => null), allPeople()]);
  let archive: Awaited<ReturnType<typeof archivedItems>> | null = null;
  const rounds: Item[] = [];
  // Un défi du jour (ou passé) se joue avec les cases telles qu'elles ont été publiées :
  // l'archive les garde, alors que les modes suivent les réattributions d'Inducks.
  const published = kind === "daily" || kind === "archive";
  for (const id of roundIds) {
    let item = published ? undefined : mode?.byId.get(id);
    if (!item) {
      archive ||= await archivedItems().catch(() => ({ byId: new Map<string, Item>(), artists: {} }));
      item = archive.byId.get(id) || mode?.byId.get(id);
    }
    if (!item) return null;
    rounds.push(item);
  }
  if (artistCodes.some((code) => !people[code])) return null;
  const rnd = rngFrom(seed);
  return {
    kind,
    modeId,
    day,
    target,
    artists: shuffle(artistCodes, rnd),
    rounds,
    spares: new Map(artistCodes.map((code) => [code, mode?.byArtist.get(code) || []])),
    people,
  };
}

export type DailyLookup =
  | { status: "ready"; day: string; number: number; mode: string; today: boolean }
  | { status: "not-out" | "missing" | "not-ready" | "unavailable" };

export async function findDaily(dateArg: string | null, today: string): Promise<DailyLookup> {
  const daily = await loadDaily().catch(() => null);
  if (!daily) return { status: "unavailable" };
  const day = isDayKey(dateArg) ? dateArg : today;
  if (day > today) return { status: "not-out" };
  const game = daily.days?.[day];
  if (!game) return { status: day === today ? "not-ready" : "missing" };
  return { status: "ready", day, number: daysBetween(daily.launch, day) + 1, mode: game.mode, today: day === today };
}

export async function dailySetup(day: string, today: string): Promise<GameSetup | null> {
  const daily = await loadDaily();
  const game = daily.days[day];
  if (!game) return null;
  const setup = await fixedGame({
    kind: day === today ? "daily" : "archive",
    modeId: game.mode,
    artistCodes: game.artists,
    roundIds: game.rounds,
    seed: `jour/${day}`,
    day,
  });
  if (setup) setup.number = daysBetween(daily.launch, day) + 1;
  return setup;
}

export async function challengeSetup(payload: string): Promise<GameSetup | "broken" | "gone"> {
  const data = decodeChallenge(payload);
  if (!data) return "broken";
  const setup = await fixedGame({ kind: "challenge", modeId: data.m, artistCodes: data.a, roundIds: data.r, seed: `defi/${payload}`, day: null, target: data.s === undefined ? undefined : Number(data.s) });
  if (!setup) return "gone";
  // Chaque case doit pouvoir être trouvée : son dessinateur fait partie des noms proposés.
  if (setup.rounds.some((item) => !data.a.includes(item.artist))) return "broken";
  setup.artists = data.a.slice();
  return setup;
}

export async function modeExists(modeId: string): Promise<boolean> {
  const meta = await loadMeta().catch(() => null);
  return Boolean(meta?.modes.some((m) => m.id === modeId));
}
