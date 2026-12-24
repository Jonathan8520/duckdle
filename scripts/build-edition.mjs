// Écrit les éditions du jour (public/data/edition/AAAA-MM-JJ.json) : L'intrus, Avant après,
// Le bon titre et la planche à imprimer. Lancé après build_data.py, sur ses données.
//
// Une édition écrite ne change plus : tout le monde a la même, et les éditions passées se
// rejouent telles quelles. Seule exception, comme pour le défi du jour : une édition à venir
// (après demain) dont une case vient d'être écartée des données, ou réattribuée, est refaite.
//
// Le script tourne chaque semaine sans personne devant : il ne doit jamais échouer parce qu'une
// réserve s'épuise. La mémoire des planches déjà montrées raccourcit alors d'elle-même.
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
// Une planche ne revient pas avant trois mois. Si la réserve ne suffit pas (789 titres jouables
// en espagnol), pas avant un mois et demi, puis trois semaines, puis trois jours.
const MEMORY_DAYS = [90, 45, 20, 3];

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

// Ce que les données disent aujourd'hui de chaque case : dessinateur, planche, année.
const facts = (row) => [row[2], row[3], row[6]].join("|");
const current = new Map();
for (const file of readdirSync(DATA).filter((f) => f.startsWith("mode-"))) for (const row of read(file).items) current.set(row[0], facts(row));
const pagesOf = (edition) => [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line];
const rowsOf = (edition) => [...pagesOf(edition), ...Object.values(edition.title).flatMap((rounds) => rounds.map((r) => r.item))];

// Noms des dessinateurs, écrits dans l'édition : Inducks change parfois un code, et une édition
// passée doit toujours dire qui a dessiné quoi.
const artists = read("artists.json");
const archived = read("archive.json").artists ?? {};
function named(edition) {
  const names = {};
  for (const row of rowsOf(edition)) {
    const name = edition.names?.[row[2]] ?? artists[row[2]]?.name ?? archived[row[2]]?.name;
    if (name) names[row[2]] = name;
  }
  return { ...edition, names };
}

// Histoires déjà montrées, jour par jour : les planches des jeux communs, et les titres de
// chaque langue à part (un joueur ne voit que ceux de la sienne).
const shown = { pages: new Map() };
function remember(edition) {
  shown.pages.set(edition.day, pagesOf(edition).map((row) => row[1]));
  for (const [lang, rounds] of Object.entries(edition.title)) (shown[lang] ??= new Map()).set(edition.day, rounds.map((r) => r.item[1]));
}
function within(kind, day, days) {
  const used = new Set();
  for (const [other, stories] of shown[kind] ?? []) if (other !== day && other >= dayAfter(day, -days) && other <= dayAfter(day, days)) for (const s of stories) used.add(s);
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
const fileOf = (day) => new URL(`${day}.json`, OUT);

let written = 0;
let kept = 0;
for (const file of readdirSync(OUT).sort()) remember(JSON.parse(readFileSync(new URL(file, OUT), "utf8")));

for (const day of days) {
  if (existsSync(fileOf(day))) {
    const edition = JSON.parse(readFileSync(fileOf(day), "utf8"));
    if (day <= dayAfter(today, 1) || rowsOf(edition).every((row) => current.get(row[0]) === facts(row))) {
      if (!edition.names) writeFileSync(fileOf(day), JSON.stringify(named(edition)));
      kept += 1;
      continue;
    }
  }
  // Histoires déjà prises par un autre jeu de la même édition.
  const taken = new Set();
  // Le grand défi du jour ne doit pas être dévoilé par un autre jeu.
  const answers = new Set(daily.days[day].rounds);
  const free = (mode) => mode.items.filter((row) => !answers.has(row[0]));

  const universe = universes[Number(day.slice(-2)) % 2];
  const odd = withMemory("pages", day, taken, (used) => oddGame(makePool(free(universe), weightsOf(universe), used), rngFrom(`edition/${day}/odd`)), (g) => g.length === ODD_ROUNDS);
  for (const row of odd.flatMap((r) => r.items)) taken.add(row[1]);
  const line = withMemory("pages", day, taken, (used) => lineGame(makePool(free(everyone), weightsOf(everyone), used), rngFrom(`edition/${day}/line`)), (g) => g.length === LINE_CARDS);
  for (const row of line) taken.add(row[1]);
  const title = {};
  for (const { lang, map, rows } of titlePools) {
    const mine = makePool(rows.filter((row) => !answers.has(row[0])), new Map());
    title[lang] = withMemory(
      lang,
      day,
      taken,
      (used) => titleGame(mine, rngFrom(`edition/${day}/${lang}`), (row) => playableTitle(row, lang, map), TITLE_ROUNDS, used),
      (g) => g.length === TITLE_ROUNDS,
    );
  }
  for (const round of Object.values(title).flat()) taken.add(round.item[1]);
  // La planche du jour : un grand nom, dans une édition française (en couleurs).
  const poster = withMemory(
    "pages",
    day,
    taken,
    (used) => {
      const rnd = rngFrom(`edition/${day}/poster`);
      const pool = makePool(free(everyone).filter((row) => scanCountry(row) === "fr" && goodTitle(frenchTitle(row))), weightsOf(everyone), used);
      const codes = [...pool.byArtist.keys()];
      const [star] = weightedSample(codes, codes.map((code) => pool.weights.get(code) ?? 1), 1, rnd);
      return star ? pick(pool.byArtist.get(star), rnd) : null;
    },
    Boolean,
  );

  if (odd.length !== ODD_ROUNDS || line.length !== LINE_CARDS || Object.values(title).some((rounds) => rounds.length !== TITLE_ROUNDS))
    throw new Error(`${day} : édition incomplète (${odd.length}, ${line.length}, ${JSON.stringify(Object.entries(title).map(([lang, r]) => [lang, r.length]))})`);
  const edition = named({ v: 1, day, poster, odd, line, title });
  writeFileSync(fileOf(day), JSON.stringify(edition));
  remember(edition);
  written += 1;
}
console.log(titlePools.map((p) => `${p.lang} ${p.rows.length}`).join(", "), "titres jouables");
console.log(`Éditions : ${written} écrites, ${kept} gardées, jusqu'au ${days.at(-1)}.`);
