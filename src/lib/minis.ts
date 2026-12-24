// Les trois petits jeux de l'édition du jour, et leurs parties sans fin :
//   odd    L'intrus : quatre planches, trois du même dessinateur ;
//   line   Avant, après : ranger des planches de la plus ancienne à la plus récente ;
//   title  Le bon titre : une planche, quatre titres.
//
// Aucun ne demande de connaître les dessinateurs. Ce fichier ne touche ni au DOM ni au réseau :
// l'appli s'en sert pour les parties sans fin, et scripts/build-edition.mjs pour écrire à
// l'avance les éditions du jour (public/data/edition), qui ne changent plus ensuite.

import type { ItemRow } from "./data.svelte";
import { pick, shuffle, weightedSample, type Rng } from "./rng.ts";

export type MiniId = "odd" | "line" | "title";
export const MINIS: MiniId[] = ["odd", "line", "title"];

export interface OddRound { items: ItemRow[]; odd: number }
// Un titre proposé : [histoire, titre dans la langue du joueur].
export type TitleOption = [string, string];
export interface TitleRound { item: ItemRow; options: TitleOption[]; answer: number }

export interface Edition {
  v: 1;
  day: string;
  // La planche du jour, imprimée une encre à la fois.
  poster: ItemRow;
  odd: OddRound[];
  // La première est posée d'avance ; les autres se rangent une à une.
  line: ItemRow[];
  // Par langue : un titre traduit n'existe pas partout, et un jeu de mots ne se traduit pas.
  title: Record<string, TitleRound[]>;
  // Noms des dessinateurs de l'édition : un code retiré d'Inducks reste lisible ici.
  names?: Record<string, string>;
}

export const ODD_ROUNDS = 5;
export const TITLE_ROUNDS = 5;
// Une planche posée d'avance, six à ranger.
export const LINE_CARDS = 7;
export const LIVES = 3;

// Colonnes d'une case (voir toItem).
const STORY = 1;
const ARTIST = 2;
const IMAGE = 3;
const FR = 4;
const ORIGINAL = 5;
const YEAR = 6;

export interface Pool {
  items: ItemRow[];
  byArtist: Map<string, ItemRow[]>;
  // Notoriété des dessinateurs : les plus connus sortent plus souvent.
  weights: Map<string, number>;
}

export function makePool(items: ItemRow[], weights: Map<string, number>, used: ReadonlySet<string> = new Set()): Pool {
  const kept = items.filter((row) => row[YEAR] && !used.has(row[STORY]));
  const byArtist = new Map<string, ItemRow[]>();
  for (const row of kept) {
    const list = byArtist.get(row[ARTIST]);
    if (list) list.push(row);
    else byArtist.set(row[ARTIST], [row]);
  }
  return { items: kept, byArtist, weights };
}

// Pays du scan, d'après le nom du fichier (« fr_pm_0417p010_001.jpg »). La langue des bulles
// trahirait l'intrus : les quatre planches viennent toujours du même pays.
export const scanCountry = (row: ItemRow): string => /\/([a-z]{2})_[^/]*$/.exec(row[IMAGE])?.[1] ?? "";

const year = (row: ItemRow): number => row[YEAR] ?? 0;

function tryMany<T>(times: number, make: () => T | null): T | null {
  for (let i = 0; i < times; i += 1) {
    const made = make();
    if (made) return made;
  }
  return null;
}

// ------------------------------------------------------------------ L'intrus

// level 0 : époques éloignées, l'œil suffit. level 1 : même époque, il faut regarder le trait.
export function oddRound(pool: Pool, rnd: Rng, level: 0 | 1, avoid: ReadonlySet<string> = new Set()): OddRound | null {
  const artists = [...pool.byArtist.keys()];
  const weights = artists.map((code) => pool.weights.get(code) ?? 1);
  return tryMany(400, () => {
    const [main, other] = weightedSample(artists, weights, 2, rnd);
    if (avoid.has(main) || avoid.has(other)) return null;
    const first = pick(pool.byArtist.get(main)!, rnd);
    const country = scanCountry(first);
    if (!country) return null;
    // Trois planches du même dessinateur, de la même période : un style évolue en trente ans.
    const same = pool.byArtist.get(main)!.filter((row) => scanCountry(row) === country && Math.abs(year(row) - year(first)) <= 8);
    const trio = distinct(shuffle(same, rnd)).slice(0, 3);
    if (trio.length < 3) return null;
    const gap = (row: ItemRow) => Math.min(...trio.map((x) => Math.abs(year(x) - year(row))));
    const strangers = pool.byArtist.get(other)!.filter((row) => scanCountry(row) === country && (level ? gap(row) <= 5 : gap(row) >= 18));
    if (!strangers.length) return null;
    const stranger = pick(strangers, rnd);
    if (trio.some((row) => row[STORY] === stranger[STORY])) return null;
    const items = shuffle([...trio, stranger], rnd);
    return { items, odd: items.indexOf(stranger) };
  });
}

// Une seule planche par histoire.
function distinct(rows: ItemRow[]): ItemRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => !seen.has(row[STORY]) && seen.add(row[STORY]));
}

export function oddGame(pool: Pool, rnd: Rng, rounds = ODD_ROUNDS): OddRound[] {
  const made: OddRound[] = [];
  const avoid = new Set<string>();
  for (let i = 0; i < rounds; i += 1) {
    const round = oddRound(pool, rnd, i < 2 ? 0 : 1, avoid) ?? oddRound(pool, rnd, 0, avoid);
    if (!round) continue;
    made.push(round);
    for (const row of round.items) avoid.add(row[ARTIST]);
  }
  return made;
}

// ------------------------------------------------------------------ Avant, après

// Une planche dont l'année est à au moins `gap` ans de toutes celles déjà posées.
export function lineCard(pool: Pool, placed: ItemRow[], rnd: Rng, gap: number): ItemRow | null {
  const stories = new Set(placed.map((row) => row[STORY]));
  for (let g = gap; g >= 1; g -= 1) {
    const row = tryMany(300, () => {
      // Une décennie d'abord, puis une planche : sinon les années 1990 et 2000, bien plus
      // fournies, sortiraient presque à chaque fois.
      const decade = 1930 + 10 * Math.floor(rnd() * 10);
      const near = pool.items.filter((x) => year(x) >= decade && year(x) < decade + 10);
      if (!near.length) return null;
      const candidate = pick(near, rnd);
      if (stories.has(candidate[STORY])) return null;
      return placed.every((x) => Math.abs(year(x) - year(candidate)) >= g) ? candidate : null;
    });
    if (row) return row;
  }
  return null;
}

export function lineGame(pool: Pool, rnd: Rng, cards = LINE_CARDS): ItemRow[] {
  const middle = pool.items.filter((row) => year(row) >= 1965 && year(row) <= 1995);
  const placed: ItemRow[] = [pick(middle.length ? middle : pool.items, rnd)];
  while (placed.length < cards) {
    // Les premières planches sont bien espacées, les dernières se serrent.
    const next = lineCard(pool, placed, rnd, Math.max(4, 15 - 3 * placed.length));
    if (!next) break;
    placed.push(next);
  }
  return placed;
}

// Toutes les places justes pour une planche dans une frise déjà rangée (l'année à égalité va
// aussi bien avant qu'après).
export function rightSlots(years: number[], value: number): number[] {
  const slots: number[] = [];
  for (let i = 0; i <= years.length; i += 1) {
    if ((i === 0 || years[i - 1] <= value) && (i === years.length || years[i] >= value)) slots.push(i);
  }
  return slots;
}

// ------------------------------------------------------------------ Le bon titre

const words = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3);

// Un titre qui dit quelque chose : ni un simple nom de héros, ni un numéro, ni un pavé.
export function goodTitle(text: string): boolean {
  return text.length >= 8 && text.length <= 52 && words(text).length >= 1 && /\s/.test(text.trim()) && !/^\W*\d+\W*$/.test(text) && !/[[\]]/.test(text);
}

// Un titre qui nomme le héros donnerait la réponse d'un coup d'œil (« Dingo cosmonaute ») : on
// écarte les noms des héros, dans toutes les langues du jeu.
const HEROES =
  /\b(?:donald|donalda|duck|ducks|ducktales|ankka|anka|and|ente|eend|picsou|scrooge|mcduck|paperon\p{L}*|dagobert\p{L}*|joakim|skrue|roope|patinhas|gilito|mcpato|mickey|mick|mouse|topolin\p{L}*|mikki|mikke|musse|micky|raton|mouse|minnie|minni|mimmi|dingo|goofy|goof|pippo|fedtmule|langbein|hessu|langben|pateta|pluto|daisy|paperin\p{L}*|margarida|iines|kajsa|katrien|riri|fifi|loulou|huey|dewey|louie|qui quo|rip rap|rup|ole dole|knatt\p{L}*|kwik|kwek|tupu|hupu|lupu|huguinho|zezinho|gontran|gladstone|gastone|gustav|anton|hannu|lukas|guus|gastao|trouvetou|geo|gyro|archimede|dusentrieb|gearlos|petter|peloton|jocke|wortel|pardal|fantomi\p{L}*|phantomias|superpato|fantonald|stalanden|taikaviitta|popop|fethry|paperoga|dussel|peninha|rapetou|beagle|bassott\p{L}*|panzerknacker|bjorn|gjengen|karhukopla|metralhas?|zware|tick|amelia|magica|gundel|patalojika|hexia|milla|hibulaire|gambadilegno|pete|karlo|sorteper|mustakaapu|boris|clarabelle|clarabella|horace|orazio|nonna|grandma|bedstemor|farmor|mummo|castors|woodchucks?|gripsou|glomgold|cuordipietra|flairsou|rockerduck|beta|iota|fantome noir|macchia nera|blot|super dingo|genius|dagmar|pierrot|indiana)\b/iu;

export function namesHero(text: string): boolean {
  return HEROES.test(text.normalize("NFD").replace(/\p{M}+/gu, "").replace(/[-’']/g, " "));
}

// Le titre français d'une case, vide si l'histoire n'en a pas (le champ contient alors le titre
// original, dans une autre langue).
export const frenchTitle = (row: ItemRow): string => (row[ORIGINAL] || /^(?:fr\/|F )/.test(row[STORY]) ? row[FR] : "");

// Le titre d'une case s'il peut se jouer dans cette langue, sinon vide.
export function playableTitle(row: ItemRow, lang: string, translated: Record<string, string> | Map<string, string>): string {
  const text = lang === "fr" ? frenchTitle(row) : ((translated instanceof Map ? translated.get(row[STORY]) : translated[row[STORY]]) ?? "");
  return goodTitle(text) && !namesHero(text) ? text : "";
}

// titleOf : le titre affiché au joueur, vide si la case ne se joue pas dans sa langue.
// avoid : histoires déjà passées dans la partie. used : réponses d'une partie récente (elles
// peuvent encore servir de mauvais titres).
export function titleRound(pool: Pool, rnd: Rng, titleOf: (row: ItemRow) => string, avoid: ReadonlySet<string> = new Set(), used: ReadonlySet<string> = new Set()): TitleRound | null {
  return tryMany(400, () => {
    const item = pick(pool.items, rnd);
    const title = titleOf(item);
    if (!title || avoid.has(item[STORY]) || used.has(item[STORY])) return null;
    const options: ItemRow[] = [item];
    const taken = new Set(words(title));
    for (let i = 0; i < 80 && options.length < 4; i += 1) {
      const other = pick(pool.items, rnd);
      const text = titleOf(other);
      if (!text || avoid.has(other[STORY]) || options.some((x) => x[STORY] === other[STORY])) continue;
      // Même époque, et aucun mot en commun : deux titres jumeaux seraient injustes.
      if (Math.abs(year(other) - year(item)) > 20 || words(text).some((w) => taken.has(w))) continue;
      for (const w of words(text)) taken.add(w);
      options.push(other);
    }
    if (options.length < 4) return null;
    const order = shuffle(options, rnd);
    return { item, options: order.map((x): TitleOption => [x[STORY], titleOf(x)]), answer: order.indexOf(item) };
  });
}

export function titleGame(pool: Pool, rnd: Rng, titleOf: (row: ItemRow) => string, rounds = TITLE_ROUNDS, used: ReadonlySet<string> = new Set()): TitleRound[] {
  const made: TitleRound[] = [];
  const avoid = new Set<string>();
  while (made.length < rounds) {
    const round = titleRound(pool, rnd, titleOf, avoid, used);
    if (!round) break;
    made.push(round);
    for (const option of round.options) avoid.add(option[0]);
  }
  return made;
}
