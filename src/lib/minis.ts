// Les quatre jeux de l'édition du jour, et leurs parties sans fin :
//   odd     L'intrus : quatre planches, trois du même dessinateur ;
//   line    Avant, après : ranger des planches de la plus ancienne à la plus récente ;
//   title   Le bon titre : une planche, quatre titres ;
//   artist  Qui a dessiné ? : une planche, quatre grands noms.
//
// Ce fichier ne touche ni au DOM ni au réseau : l'appli s'en sert pour les parties sans fin, et
// scripts/build-games.mjs pour écrire à l'avance les éditions du jour (public/data/days), qui
// ne changent plus ensuite, et les réserves des parties sans fin (public/data/endless).

import { pick, shuffle, weightedSample, type Rng } from "./rng.ts";

export type GameId = "odd" | "line" | "title" | "artist";
export const GAME_IDS: GameId[] = ["odd", "line", "title", "artist"];

// [histoire, dessinateur, image, année de l'histoire]
export type Row = [string, string, string, number];
// La même planche dans la réserve : [… , année du numéro scanné, pays du numéro, univers].
export type ReserveRow = [string, string, string, number, number | null, string, string];

export interface OddRound { items: Row[]; odd: number }
// Un titre proposé : [histoire, titre dans la langue du joueur].
export type TitleOption = [string, string];
export interface TitleRound { item: Row; options: TitleOption[]; answer: number }
// faces : une autre planche de chacun des noms proposés, pour comparer les traits après une erreur.
export interface ArtistRound { item: Row; options: string[]; answer: number; faces: Row[] }

export interface Edition {
  v: 2;
  day: string;
  // La planche du jour, imprimée une encre à la fois.
  poster: Row;
  odd: OddRound[];
  // La première est posée d'avance ; les autres se rangent une à une.
  line: Row[];
  // Par langue : les planches sont dans la langue du joueur.
  title: Record<string, TitleRound[]>;
  artist: ArtistRound[];
  // Titre des histoires de l'édition, par langue.
  titles: Record<string, Record<string, string>>;
  // Noms des dessinateurs de l'édition : un code retiré d'Inducks reste lisible ici.
  names: Record<string, string>;
}

// Manches d'une édition. Avant, après : une planche posée d'avance, six à ranger.
export const ROUNDS: Record<GameId, number> = { odd: 5, line: 6, title: 5, artist: 5 };
export const LIVES = 3;

const STORY = 0;
const ARTIST = 1;
const YEAR = 3;
const PRINTED = 4;
const COUNTRY = 5;
const WORLD = 6;

export const toRow = (row: Row | ReserveRow): Row => [row[STORY], row[ARTIST], row[2], row[YEAR]];

function tryMany<T>(times: number, make: () => T | null): T | null {
  for (let i = 0; i < times; i += 1) {
    const made = make();
    if (made) return made;
  }
  return null;
}

function groupBy<T, K>(list: Iterable<T>, key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of list) {
    const k = key(item);
    const known = map.get(k);
    if (known) known.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export const byArtist = <R extends Row | ReserveRow>(rows: Iterable<R>): Map<string, R[]> => groupBy(rows, (row) => row[ARTIST]);

// ------------------------------------------------------------------ L'intrus

export interface OddPool {
  pages: Map<string, ReserveRow[]>;
  // Notoriété : les plus publiés sortent plus souvent.
  weights: Map<string, number>;
  // Pays de chaque dessinateur.
  countries: Map<string, string>;
  known: Set<string>;
}

// Écart le plus grand entre les quatre histoires, et entre les quatre numéros scannés : sans
// quoi l'intrus se trouverait à l'âge du papier, sans regarder le trait.
export const ODD_YEARS = 8;
export const ODD_PRINTED = 6;
const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

// easy : deux grands noms de pays différents, donc de deux écoles. Sinon, deux dessinateurs du
// même pays : il faut regarder de près.
export function oddRound(pool: OddPool, rnd: Rng, easy: boolean, avoid: ReadonlySet<string> = new Set(), used: ReadonlySet<string> = new Set()): OddRound | null {
  const codes = [...pool.pages.keys()].filter((code) => !avoid.has(code) && (!easy || pool.known.has(code)));
  const weights = codes.map((code) => (easy ? 1 : (pool.weights.get(code) ?? 1)));
  const home = (code: string) => pool.countries.get(code) ?? "";
  return tryMany(600, () => {
    const [main] = weightedSample(codes, weights, 1, rnd);
    if (!main || !home(main)) return null;
    const rivals = codes.filter((code) => code !== main && home(code) && (home(code) === home(main)) !== easy);
    const [other] = weightedSample(rivals, rivals.map((code) => (easy ? 1 : (pool.weights.get(code) ?? 1))), 1, rnd);
    if (!other) return null;
    const first = pick(pool.pages.get(main)!, rnd);
    // Même pays de parution (la langue des bulles trahirait l'intrus), même univers, même époque.
    const near = (row: ReserveRow) =>
      !used.has(row[STORY]) && row[PRINTED] !== null && row[COUNTRY] === first[COUNTRY] && row[WORLD] === first[WORLD] &&
      Math.abs(row[YEAR] - first[YEAR]) <= ODD_YEARS && Math.abs(row[PRINTED] - first[PRINTED]!) <= ODD_PRINTED;
    if (first[PRINTED] === null || !first[COUNTRY] || used.has(first[STORY]) || first[WORLD].length !== 1) return null;
    const trio = [first, ...shuffle(pool.pages.get(main)!.filter((row) => row !== first && near(row)), rnd).slice(0, 2)];
    if (trio.length < 3) return null;
    const strangers = pool.pages.get(other)!.filter(near);
    if (!strangers.length) return null;
    const stranger = pick(strangers, rnd);
    const items = [...trio, stranger];
    if (new Set(items.map((row) => row[STORY])).size < 4) return null;
    if (spread(items.map((row) => row[YEAR])) > ODD_YEARS || spread(items.map((row) => row[PRINTED]!)) > ODD_PRINTED) return null;
    const order = shuffle(items, rnd);
    return { items: order.map(toRow), odd: order.indexOf(stranger) };
  });
}

// Deux manches faciles, puis des manches serrées ; aucun dessinateur ne revient.
export function oddGame(pool: OddPool, rnd: Rng, used: ReadonlySet<string> = new Set()): OddRound[] {
  const made: OddRound[] = [];
  const avoid = new Set<string>();
  for (let i = 0; i < ROUNDS.odd; i += 1) {
    const round = oddRound(pool, rnd, i < 2, avoid, used);
    if (!round) break;
    made.push(round);
    for (const row of round.items) avoid.add(row[ARTIST]);
  }
  return made;
}

// ------------------------------------------------------------------ Avant, après

// Une planche n'entre dans ce jeu que si le numéro scanné date de l'histoire, à trois ans près.
// Une vieille histoire réimprimée en 2010 a l'air de 2010 : le joueur qui regarde bien aurait tort.
export const LINE_PRINTED = 3;
export const datedPage = (row: ReserveRow): boolean => row[PRINTED] !== null && Math.abs(row[PRINTED] - row[YEAR]) <= LINE_PRINTED;

export type LinePool = Map<number, Row[]>;
// Par décennie : sinon les années 1990 et 2000, bien plus fournies, sortiraient presque à chaque fois.
export const decades = (rows: Iterable<Row | ReserveRow>): LinePool => {
  const map = new Map<number, Row[]>();
  for (const [decade, list] of groupBy(rows, (row) => 10 * Math.floor(row[YEAR] / 10))) map.set(decade, list.map(toRow));
  return map;
};

// Une planche dont l'année est à au moins `gap` ans de toutes celles déjà posées.
export function lineCard(pool: LinePool, placed: Row[], rnd: Rng, gap: number, used: ReadonlySet<string> = new Set()): Row | null {
  const stories = new Set(placed.map((row) => row[STORY]));
  const keys = [...pool.keys()].sort((a, b) => a - b);
  if (!keys.length) return null;
  for (let g = gap; g >= 1; g -= 1) {
    const row = tryMany(300, () => {
      const candidate = pick(pool.get(pick(keys, rnd))!, rnd);
      if (stories.has(candidate[STORY]) || used.has(candidate[STORY])) return null;
      return placed.every((x) => Math.abs(x[YEAR] - candidate[YEAR]) >= g) ? candidate : null;
    });
    if (row) return row;
  }
  return null;
}

export function lineGame(pool: LinePool, rnd: Rng, cards = 1 + ROUNDS.line, used: ReadonlySet<string> = new Set()): Row[] {
  const middle = [...pool.values()].flat().filter((row) => row[YEAR] >= 1965 && row[YEAR] <= 1995 && !used.has(row[STORY]));
  if (!middle.length) return [];
  const placed: Row[] = [pick(middle, rnd)];
  while (placed.length < cards) {
    // Les premières planches sont bien espacées, les dernières se serrent.
    const next = lineCard(pool, placed, rnd, Math.max(4, 15 - 3 * placed.length), used);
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

// Un titre qui dit quelque chose : ni un simple nom de héros, ni un numéro, ni un pavé, ni la fin
// d'une phrase dont l'image tient le début (« als melkman »).
export function goodTitle(text: string): boolean {
  return !/^\P{L}*\p{Ll}/u.test(text) && text.length >= 8 && text.length <= 52 && words(text).length >= 1 && /\s/.test(text.trim()) && !/^\W*\d+\W*$/.test(text) && !/[[\]]/.test(text);
}

// Un titre qui nomme le héros donnerait la réponse d'un coup d'œil (« Dingo cosmonaute ») : on
// écarte les noms des héros, dans toutes les langues du jeu.
const HEROES =
  /\b(?:donald|donalda|duck|ducks|ducktales|ankka|anka|and|ente|eend|picsou|scrooge|mcduck|paperon\p{L}*|dagobert\p{L}*|joakim|skrue|roope|patinhas|gilito|mcpato|mickey|mick|mouse|topolin\p{L}*|mikki|mikke|musse|micky|raton|mouse|minnie|minni|mimmi|dingo|goofy|goof|pippo|fedtmule|langbein|hessu|langben|pateta|pluto|daisy|paperin\p{L}*|margarida|iines|kajsa|katrien|riri|fifi|loulou|huey|dewey|louie|qui quo|rip rap|rup|ole dole|knatt\p{L}*|kwik|kwek|tupu|hupu|lupu|huguinho|zezinho|gontran|gladstone|gastone|gustav|anton|hannu|lukas|guus|gastao|trouvetou|geo|gyro|archimede|dusentrieb|gearlos|petter|peloton|jocke|wortel|pardal|fantomi\p{L}*|phantomias|superpato|fantonald|stalanden|taikaviitta|popop|fethry|paperoga|dussel|peninha|rapetou|beagle|bassott\p{L}*|panzerknacker|bjorn|gjengen|karhukopla|metralhas?|zware|tick|amelia|magica|gundel|patalojika|hexia|milla|hibulaire|gambadilegno|pete|karlo|sorteper|mustakaapu|boris|clarabelle|clarabella|paperica|tip (?:(?:e|&) )?tap|horace|orazio|nonna|grandma|bedstemor|farmor|mummo|castors|woodchucks?|gripsou|glomgold|cuordipietra|flairsou|rockerduck|beta|iota|fantome noir|macchia nera|blot|super dingo|genius|dagmar|pierrot|indiana|kalle|farbror joakim|aku|akun|akulla|akulle|roopen|mikin|hessun|iineksen|hannun|ankan|ankat|ankkojen|pelle peloton)s?\b/iu;

export function namesHero(text: string): boolean {
  return HEROES.test(text.normalize("NFD").replace(/\p{M}+/gu, "").replace(/[^\p{L}\p{N}]+/gu, " "));
}

// Une planche dans la langue du joueur, et le titre imprimé dans ce numéro-là.
export interface TitlePage { row: Row; title: string }
export const playable = (title: string): boolean => goodTitle(title) && !namesHero(title);

// used : histoires montrées depuis peu, à ne pas reposer. answers : bonnes réponses récentes, qui
// feraient de mauvais titres trop faciles à écarter.
export function titleRound(pool: TitlePage[], rnd: Rng, used: ReadonlySet<string> = new Set(), answers: ReadonlySet<string> = new Set()): TitleRound | null {
  if (!pool.length) return null;
  return tryMany(400, () => {
    const page = pick(pool, rnd);
    if (used.has(page.row[STORY])) return null;
    const options: TitlePage[] = [page];
    const taken = new Set(words(page.title));
    for (let i = 0; i < 80 && options.length < 4; i += 1) {
      const other = pick(pool, rnd);
      if (answers.has(other.row[STORY]) || options.some((x) => x.row[STORY] === other.row[STORY] || x.title === other.title)) continue;
      // Même époque, et aucun mot en commun : deux titres jumeaux seraient injustes.
      if (Math.abs(other.row[YEAR] - page.row[YEAR]) > 20 || words(other.title).some((w) => taken.has(w))) continue;
      for (const w of words(other.title)) taken.add(w);
      options.push(other);
    }
    if (options.length < 4) return null;
    const order = shuffle(options, rnd);
    return { item: page.row, options: order.map((x): TitleOption => [x.row[STORY], x.title]), answer: order.indexOf(page) };
  });
}

export function titleGame(pool: TitlePage[], rnd: Rng, used: ReadonlySet<string> = new Set(), answers: ReadonlySet<string> = new Set()): TitleRound[] {
  const made: TitleRound[] = [];
  const mine = new Set(used);
  // Un titre déjà proposé ne revient pas dans la même partie.
  const said = new Set(answers);
  while (made.length < ROUNDS.title) {
    const round = titleRound(pool, rnd, mine, said);
    if (!round) break;
    made.push(round);
    for (const [story] of round.options) mine.add(story), said.add(story);
  }
  return made;
}

// ------------------------------------------------------------------ Qui a dessiné ?

// pages : par dessinateur, au moins deux planches chacun (une à trouver, une à comparer).
// close : les quatre noms sont de la même époque ; sinon, le papier suffit parfois à trancher.
export function artistRound(pages: Map<string, Row[]>, names: string[], rnd: Rng, close: boolean, avoid: ReadonlySet<string> = new Set(), used: ReadonlySet<string> = new Set()): ArtistRound | null {
  const codes = names.filter((code) => (pages.get(code)?.length ?? 0) >= 2);
  const era = (code: string): number => {
    const years = pages.get(code)!.map((row) => row[YEAR]).sort((a, b) => a - b);
    return years[Math.floor(years.length / 2)];
  };
  return tryMany(200, () => {
    const right = pick(codes, rnd);
    if (!right || avoid.has(right)) return null;
    const item = pick(pages.get(right)!, rnd);
    if (used.has(item[STORY])) return null;
    const others = shuffle(codes.filter((code) => code !== right), rnd);
    // Les plus proches dans le temps d'abord, prises dans une douzaine de noms.
    const wrong = close ? others.map((code) => ({ code, gap: Math.abs(era(code) - item[YEAR]) })).sort((a, b) => a.gap - b.gap).slice(0, 12).map((x) => x.code) : others;
    const options = shuffle([right, ...shuffle(wrong, rnd).slice(0, 3)], rnd);
    if (options.length < 4) return null;
    const faces = options.map((code) => pick(pages.get(code)!.filter((row) => row[STORY] !== item[STORY]), rnd));
    return { item: toRow(item), options, answer: options.indexOf(right), faces: faces.map(toRow) };
  });
}

export function artistGame(pages: Map<string, Row[]>, names: string[], rnd: Rng, avoid: ReadonlySet<string> = new Set(), used: ReadonlySet<string> = new Set()): ArtistRound[] {
  const made: ArtistRound[] = [];
  const answers = new Set(avoid);
  for (let i = 0; i < ROUNDS.artist; i += 1) {
    const round = artistRound(pages, names, rnd, i >= 2, answers, used);
    if (!round) break;
    made.push(round);
    answers.add(round.options[round.answer]);
  }
  return made;
}
