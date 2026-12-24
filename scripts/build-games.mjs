// Tire les parties dans la réserve de planches (.cache/reserve.json, écrite par build_data.py) :
//   public/data/days/AAAA-MM-JJ.json    les quatre jeux du jour et la planche à imprimer ;
//   public/data/endless/                 de quoi jouer sans fin ;
//   public/data/pages.json               les planches de chaque dessinateur (atelier, sans fin) ;
//   public/data/titles/<langue>.json     les titres de ces planches.
//
// Une édition écrite ne change plus : tout le monde a la même, et les éditions passées se
// rejouent telles quelles. Seule exception : une édition à venir (après demain) dont une planche
// vient d'être écartée des données, ou réattribuée, est refaite.
//
// Le script tourne chaque semaine sans personne devant : il ne doit jamais échouer parce qu'une
// réserve s'épuise. La mémoire des planches déjà montrées raccourcit alors d'elle-même.
//
//   node scripts/build-games.mjs [--from AAAA-MM-JJ]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import {
  artistGame, byArtist, datedPage, decades, goodTitle, lineGame, oddGame, oddRound, playable, titleGame, toRow, ROUNDS,
} from "../src/lib/minis.ts";
import { FIRST_EDITION } from "../src/lib/first.ts";
import { pick, rngFrom, shuffle } from "../src/lib/rng.ts";

const ROOT = new URL("../", import.meta.url);
const DATA = new URL("public/data/", ROOT);
const reserve = JSON.parse(readFileSync(new URL(".cache/reserve.json", ROOT), "utf8"));
const write = (name, payload) => writeFileSync(new URL(name, DATA), JSON.stringify(payload));

const DAYS_AHEAD = 35;
// Une planche ne revient pas avant trois mois. Si la réserve d'une langue ne suffit pas, pas avant
// un mois et demi, puis trois semaines, puis trois jours.
const MEMORY_DAYS = [90, 45, 20, 3];
// Un titre qui était la bonne réponse le mois dernier ferait un mauvais titre trop facile.
const ANSWER_DAYS = 30;
// Un dessinateur déjà trouvé attend trois jours avant d'être de nouveau la réponse.
const ARTIST_DAYS = 3;

const args = process.argv.slice(2);
const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : FIRST_EDITION;
const today = new Date().toISOString().slice(0, 10);
const dayAfter = (key, n) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// --- La réserve, limitée aux dessinateurs du jeu ---------------------------------------------

const weights = new Map(Object.entries(reserve.weights));
const pages = reserve.pages.filter((row) => weights.has(row[1]));
const known = reserve.known;
const mine = byArtist(pages);
const without = (rows, used) => rows.filter((row) => !used.has(row[0]));
const oddPool = { pages: mine, weights, countries: new Map(Object.entries(reserve.countries)), known: new Set(known) };
const linePool = decades(pages.filter(datedPage));
// Un numéro d'ailleurs « en anglais » est souvent une leçon de langue, au titre bilingue ou pas traduit.
const ENGLISH = new Set(["us", "uk", "au", "ca", "ie", "nz", "in", "sg", "my", "dc"]);
const titlePools = Object.entries(reserve.local)
  .sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([lang, rows]) => {
    // Un titre de série (« Les p'tits boulots ») sert à des dizaines d'histoires : il n'en désigne aucune.
    const key = (title) => title.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "");
    const shared = new Map();
    for (const row of rows) shared.set(key(row[7]), (shared.get(key(row[7])) ?? 0) + 1);
    const good = rows.filter((row) => (lang !== "en" || ENGLISH.has(row[5])) && weights.has(row[1]) && playable(row[7]) && shared.get(key(row[7])) === 1);
    return { lang, pages: good.map((row) => ({ row: toRow(row), title: row[7] })) };
  });
const knownPages = new Map(known.map((code) => [code, mine.get(code).map(toRow)]));
// La planche du jour : un grand nom, dans une édition française (en couleurs).
const posters = pages.filter((row) => row[5] === "fr" && oddPool.known.has(row[1]) && goodTitle(reserve.titles.fr[row[0]] ?? ""));

const langs = titlePools.map((pool) => pool.lang);
// Sans les « (?) » et « (8) » d'Inducks ; un titre qui n'existe que dans un autre alphabet ne dirait rien.
const legible = (title) => (/\p{Script=Latin}/u.test(title ?? "") ? title.replace(/\s*\((?:\?|\d+)\)\s*$/, "") : "");
const titlesOf = (rows) =>
  Object.fromEntries(langs.map((lang) => [lang, Object.fromEntries(rows.flatMap(([story]) => (legible(reserve.titles[lang][story]) ? [[story, legible(reserve.titles[lang][story])]] : [])))]));
const namesOf = (codes) => Object.fromEntries([...new Set(codes)].map((code) => [code, reserve.names[code]]));

// --- Éditions du jour --------------------------------------------------------------------------

// Ce que les données disent aujourd'hui de chaque planche.
const valid = new Set([...pages, ...titlePools.flatMap((pool) => pool.pages.map((page) => page.row))].map((row) => toRow(row).join("|")));
const commonPages = (edition) => [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line, ...edition.artist.map((r) => r.item)];
const titleRounds = (edition) => Object.values(edition.title).flat();
const allPages = (edition) => [...commonPages(edition), ...edition.artist.flatMap((r) => r.faces), ...titleRounds(edition).map((r) => r.item)];

// Déjà montré, jour par jour : les planches des jeux communs, les titres de chaque langue à part
// (un joueur ne voit que ceux de la sienne), et les dessinateurs à trouver.
const shown = { pages: new Map(), artists: new Map() };
function remember(edition) {
  shown.pages.set(edition.day, commonPages(edition).map((row) => row[0]));
  shown.artists.set(edition.day, edition.artist.map((r) => r.item[1]));
  for (const [lang, rounds] of Object.entries(edition.title)) (shown[lang] ??= new Map()).set(edition.day, rounds.map((r) => r.item[0]));
}
function within(kind, day, days) {
  const used = new Set();
  for (const [other, list] of shown[kind] ?? []) if (other !== day && other >= dayAfter(day, -days) && other <= dayAfter(day, days)) for (const x of list) used.add(x);
  return used;
}
// Le premier essai complet, avec une mémoire de plus en plus courte.
function withMemory(kind, day, taken, make, complete) {
  let made;
  for (const days of MEMORY_DAYS) {
    made = make(new Set([...within(kind, day, days), ...taken]));
    if (complete(made)) break;
  }
  return made;
}

function makeEdition(day) {
  const rnd = (game) => rngFrom(`edition/${day}/${game}`);
  // Histoires déjà prises par un autre jeu de la même édition.
  const taken = new Set();
  const take = (rows) => rows.forEach((row) => taken.add(row[0]));
  const poster = withMemory("pages", day, taken, (used) => {
    const free = byArtist(without(posters, used));
    const random = rnd("poster");
    return free.size ? toRow(pick(free.get(pick([...free.keys()], random)), random)) : null;
  }, Boolean);
  take([poster]);
  const odd = withMemory("pages", day, taken, (used) => oddGame(oddPool, rnd("odd"), used), (g) => g.length === ROUNDS.odd);
  take(odd.flatMap((r) => r.items));
  const line = withMemory("pages", day, taken, (used) => lineGame(linePool, rnd("line"), 1 + ROUNDS.line, used), (g) => g.length === 1 + ROUNDS.line);
  take(line);
  const recent = within("artists", day, ARTIST_DAYS);
  const artist = withMemory("pages", day, taken, (used) => artistGame(knownPages, known, rnd("artist"), recent, used), (g) => g.length === ROUNDS.artist);
  take(artist.map((r) => r.item));
  const title = {};
  for (const pool of titlePools) {
    const answers = new Set([...within(pool.lang, day, ANSWER_DAYS), ...taken]);
    title[pool.lang] = withMemory(pool.lang, day, taken, (used) => titleGame(pool.pages, rnd(pool.lang), used, answers), (g) => g.length === ROUNDS.title);
  }
  if (!poster || odd.length !== ROUNDS.odd || line.length !== 1 + ROUNDS.line || artist.length !== ROUNDS.artist || Object.values(title).some((g) => g.length !== ROUNDS.title))
    throw new Error(`${day} : édition incomplète (${odd.length}, ${line.length}, ${artist.length}, ${JSON.stringify(Object.entries(title).map(([lang, g]) => [lang, g.length]))})`);
  const edition = { v: 2, day, poster, odd, line, title, artist };
  return { ...edition, titles: titlesOf([...commonPages(edition), ...artist.flatMap((r) => r.faces)]), names: namesOf([...allPages(edition).map((row) => row[1]), ...artist.flatMap((r) => r.options)]) };
}

mkdirSync(new URL("days/", DATA), { recursive: true });
const fileOf = (day) => new URL(`days/${day}.json`, DATA);
const readEdition = (day) => JSON.parse(readFileSync(fileOf(day), "utf8"));
for (const file of readdirSync(new URL("days/", DATA)).sort()) remember(readEdition(file.slice(0, 10)));

let written = 0;
let kept = 0;
let last = from;
for (let day = from; day <= dayAfter(today, DAYS_AHEAD); day = dayAfter(day, 1)) {
  last = day;
  if (existsSync(fileOf(day))) {
    const edition = readEdition(day);
    if (day <= dayAfter(today, 1) || allPages(edition).every((row) => valid.has(row.join("|")))) {
      kept += 1;
      continue;
    }
  }
  const edition = makeEdition(day);
  write(`days/${day}.json`, edition);
  remember(edition);
  written += 1;
}

// --- Parties sans fin --------------------------------------------------------------------------

// Elles se renouvellent à chaque mise à jour des données.
const rnd = (name) => rngFrom(`endless/${reserve.generated}/${name}`);
const ENDLESS = { easy: 90, hard: 260, decade: 130, titles: 900, known: 20, others: 8 };

rmSync(new URL("endless/", DATA), { recursive: true, force: true });
mkdirSync(new URL("endless/", DATA), { recursive: true });
mkdirSync(new URL("titles/", DATA), { recursive: true });
const published = [];

// L'intrus : des manches toutes prêtes. Les règles (même époque, même pays, même univers)
// demandent toute la réserve pour trouver quatre planches qui vont ensemble.
{
  const random = rnd("odd");
  const used = new Set();
  const rounds = (count, easy) => {
    const made = [];
    while (made.length < count) {
      const round = oddRound(oddPool, random, easy, new Set(), used);
      if (!round) break;
      made.push(round);
      for (const row of round.items) used.add(row[0]);
    }
    return made;
  };
  const payload = { easy: rounds(ENDLESS.easy, true), hard: rounds(ENDLESS.hard, false) };
  write("endless/odd.json", payload);
  published.push(...[...payload.easy, ...payload.hard].flatMap((r) => r.items));
}
// Avant, après : autant de planches par décennie qu'il s'en trouve, jusqu'à un plafond.
{
  const random = rnd("line");
  const rows = [...linePool.entries()].sort(([a], [b]) => a - b).flatMap(([, list]) => shuffle(list, random).slice(0, ENDLESS.decade));
  write("endless/line.json", rows);
  published.push(...rows);
}
// Le bon titre : dans la langue du joueur.
for (const pool of titlePools) {
  const rows = shuffle(pool.pages, rnd(pool.lang)).slice(0, ENDLESS.titles);
  write(`endless/title-${pool.lang}.json`, rows.map(({ row, title }) => [...row, title]));
}
// Les planches de chaque dessinateur : les grands noms d'abord, puis les plus publiés. L'atelier les
// montre, « Qui a dessiné ? » sans fin les fait deviner.
{
  const random = rnd("pages");
  const isKnown = new Set(known);
  const codes = [...known, ...[...weights.keys()].filter((code) => !isKnown.has(code))];
  const artists = codes.map((code) => {
    const rows = shuffle(mine.get(code), random).slice(0, isKnown.has(code) ? ENDLESS.known : ENDLESS.others);
    published.push(...rows);
    return [code, rows.sort((a, b) => a[3] - b[3]).map(([story, , image, year]) => [story, image, year])];
  });
  write("pages.json", { known: known.length, artists });
}
for (const [lang, titles] of Object.entries(titlesOf(published))) write(`titles/${lang}.json`, titles);

console.log("Titres jouables :", titlePools.map((pool) => `${pool.lang} ${pool.pages.length}`).join(", "));
console.log("Avant, après :", [...linePool.entries()].sort(([a], [b]) => a - b).map(([d, rows]) => `${d} ${rows.length}`).join(", "));
console.log(`Éditions : ${written} écrites, ${kept} gardées, jusqu'au ${last}.`);
