// Écrit les éditions du jour (public/data/edition/AAAA-MM-JJ.json) : L'intrus, Avant après,
// Le bon titre et la planche à imprimer. Lancé après build_data.py, sur ses données.
//
// Une édition écrite ne change plus : tout le monde a la même, et les éditions passées se
// rejouent telles quelles. Seule exception, comme pour le défi du jour : une édition à venir
// (après demain) dont une case vient d'être écartée des données est refaite.
//
//   node scripts/build-edition.mjs [--from AAAA-MM-JJ]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { makePool, oddGame, lineGame, titleGame, goodTitle, playableTitle, frenchTitle, scanCountry, ODD_ROUNDS, TITLE_ROUNDS, LINE_CARDS } from "../src/lib/minis.ts";
import { rngFrom, weightedSample, pick } from "../src/lib/rng.ts";

const DATA = new URL("../public/data/", import.meta.url);
const OUT = new URL("edition/", DATA);
const read = (name) => JSON.parse(readFileSync(new URL(name, DATA), "utf8"));

// Première édition. Les jours d'avant n'ont que le grand défi.
const FIRST = "2026-12-24";
// Planches déjà montrées dans une édition récente : pas deux fois en trois mois.
const MEMORY_DAYS = 90;

const args = process.argv.slice(2);
const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : FIRST;
const today = new Date().toISOString().slice(0, 10);
const dayAfter = (key, n) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

mkdirSync(OUT, { recursive: true });
const daily = read("daily.json");
const days = Object.keys(daily.days).filter((day) => day >= from).sort();

// Univers : les quatre planches d'un intrus sont toutes de canards, ou toutes de souris.
const universes = ["canards", "souris"].map((id) => read(`mode-${id}.json`));
const everyone = read("mode-tous.json");
const weightsOf = (mode) => new Map(mode.artists.map((code, i) => [code, mode.weights?.[i] ?? 1]));

// Les cases dont le titre se joue, langue par langue.
const titles = { fr: {} };
for (const file of readdirSync(new URL("titles/", DATA))) titles[file.replace(".json", "")] = read(`titles/${file}`);
const titlePools = Object.entries(titles)
  .map(([lang, map]) => ({ lang, map, rows: universes.flatMap((mode) => mode.items).filter((row) => playableTitle(row, lang, map)) }))
  .sort((a, b) => (a.lang < b.lang ? -1 : 1));

const current = new Set();
for (const file of readdirSync(DATA).filter((f) => f.startsWith("mode-"))) for (const row of read(file).items) current.add(row[0]);
const rowsOf = (edition) => [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line, ...Object.values(edition.title).flatMap((rounds) => rounds.map((r) => r.item))];

const recent = new Map();
const remember = (edition) => recent.set(edition.day, rowsOf(edition).map((row) => row[1]));
const fileOf = (day) => new URL(`${day}.json`, OUT);

let written = 0;
let kept = 0;
for (const file of readdirSync(OUT).sort()) remember(JSON.parse(readFileSync(new URL(file, OUT), "utf8")));

for (const day of days) {
  if (existsSync(fileOf(day))) {
    const edition = JSON.parse(readFileSync(fileOf(day), "utf8"));
    if (day <= dayAfter(today, 1) || rowsOf(edition).every((row) => current.has(row[0]))) {
      kept += 1;
      continue;
    }
  }
  const rnd = rngFrom(`edition/${day}`);
  const used = new Set();
  for (const [other, stories] of recent) if (other !== day && other >= dayAfter(day, -MEMORY_DAYS) && other <= dayAfter(day, MEMORY_DAYS)) for (const s of stories) used.add(s);
  // Le grand défi du jour ne doit pas être dévoilé par un autre jeu.
  const answers = new Set(daily.days[day].rounds);
  const free = (mode) => mode.items.filter((row) => !answers.has(row[0]));

  const universe = universes[Number(day.slice(-2)) % 2];
  const odd = oddGame(makePool(free(universe), weightsOf(universe), used), rnd);
  for (const row of odd.flatMap((r) => r.items)) used.add(row[1]);
  const all = makePool(free(everyone), weightsOf(everyone), used);
  const line = lineGame(all, rnd);
  for (const row of line) used.add(row[1]);
  const title = {};
  for (const { lang, map, rows } of titlePools) {
    const mine = makePool(rows.filter((row) => !answers.has(row[0])), new Map());
    title[lang] = titleGame(mine, rngFrom(`edition/${day}/${lang}`), (row) => playableTitle(row, lang, map), TITLE_ROUNDS, used);
  }
  for (const round of Object.values(title).flat()) used.add(round.item[1]);
  // La planche du jour : un grand nom, dans une édition française (en couleurs).
  const pool = makePool(free(everyone).filter((row) => scanCountry(row) === "fr" && goodTitle(frenchTitle(row))), weightsOf(everyone), used);
  const artists = [...pool.byArtist.keys()];
  const [star] = weightedSample(artists, artists.map((code) => pool.weights.get(code) ?? 1), 1, rnd);
  const poster = pick(pool.byArtist.get(star), rnd);

  if (odd.length !== ODD_ROUNDS || line.length !== LINE_CARDS || Object.values(title).some((rounds) => rounds.length !== TITLE_ROUNDS))
    throw new Error(`${day} : édition incomplète (${odd.length}, ${line.length}, ${JSON.stringify(Object.entries(title).map(([lang, r]) => [lang, r.length]))})`);
  const edition = { v: 1, day, poster, odd, line, title };
  writeFileSync(fileOf(day), JSON.stringify(edition));
  remember(edition);
  written += 1;
}
console.log(titlePools.map((p) => `${p.lang} ${p.rows.length}`).join(", "), "titres jouables");
console.log(`Éditions : ${written} écrites, ${kept} gardées, jusqu'au ${days.at(-1)}.`);
