// Vérifications rapides avant déploiement : données complètes et cohérentes, une édition par jour,
// traductions complètes, et aucun texte manquant ou inutile.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { GAME_IDS, ROUNDS } from "../src/lib/minis.ts";
import { FIRST_EDITION } from "../src/lib/first.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const data = join(root, "public/data");
const problems = [];
const read = (path) => JSON.parse(readFileSync(join(data, path), "utf8"));
const readSrc = (path) => JSON.parse(readFileSync(join(root, "src", path), "utf8"));
const langs = [...readFileSync(join(root, "src/lib/i18n.svelte.ts"), "utf8").matchAll(/code: "([a-z]+)"/g)].map((m) => m[1]);

// Une planche : [histoire, dessinateur, image, année].
const pageOk = (row) => row.length === 4 && row[0] && row[1] && /^https:\/\//.test(row[2]) && Number.isInteger(row[3]);
const distinct = (list) => new Set(list).size === list.length;

const artists = read("artists.json");
const gallery = read("pages.json");
if (gallery.known < 25) problems.push(`Grands noms : ${gallery.known} seulement`);
for (const [code, rows] of gallery.artists) {
  if (!artists[code]) problems.push(`Dessinateur sans fiche : ${code}`);
  if (rows.length < 2) problems.push(`Dessinateur sans planche à comparer : ${code}`);
}
console.log(`Dessinateurs : ${gallery.artists.length}, dont ${gallery.known} grands noms`);

const oddOk = ({ items, odd }) => {
  const others = items.filter((_, i) => i !== odd).map((row) => row[1]);
  return items.length === 4 && items.every(pageOk) && new Set(others).size === 1 && items[odd] && items[odd][1] !== others[0] && distinct(items.map((row) => row[0]));
};
const endless = read("endless/odd.json");
for (const level of ["easy", "hard"]) {
  if (endless[level].length < 50) problems.push(`L'intrus sans fin (${level}) : ${endless[level].length} manches seulement`);
  if (!endless[level].every(oddOk)) problems.push(`L'intrus sans fin (${level}) : manche mal formée`);
}
if (!read("endless/line.json").every(pageOk)) problems.push("Avant, après sans fin : planche mal formée");
for (const lang of langs) {
  if (read(`endless/title-${lang}.json`).length < 200) problems.push(`Le bon titre sans fin : trop peu de planches en ${lang}`);
  if (!existsSync(join(data, `titles/${lang}.json`))) problems.push(`Titres manquants en ${lang}`);
}

// Éditions : une par jour depuis la première, sans trou, complètes et justes.
const editions = readdirSync(join(data, "edition")).sort();
let expected = FIRST_EDITION;
for (const file of editions) {
  const edition = read(`edition/${file}`);
  const wrong = (text) => problems.push(`Édition ${file} : ${text}`);
  if (file !== `${expected}.json` || edition.day !== expected) wrong(`attendue le ${expected}`);
  const next = new Date(`${expected}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  expected = next.toISOString().slice(0, 10);

  if (edition.odd.length !== ROUNDS.odd || !edition.odd.every(oddOk)) wrong("L'intrus mal formé");
  if (edition.line.length !== 1 + ROUNDS.line || !edition.line.every(pageOk) || !distinct(edition.line.map((row) => row[3]))) wrong("Avant, après mal formé");
  if (edition.artist.length !== ROUNDS.artist) wrong("Qui a dessiné ? incomplet");
  for (const { item, options, answer, faces } of edition.artist) {
    if (!pageOk(item) || options.length !== 4 || !distinct(options) || options[answer] !== item[1] || faces.some((row, i) => !pageOk(row) || row[1] !== options[i])) wrong("Qui a dessiné ? mal formé");
    for (const code of options) if (!edition.names[code]) wrong(`dessinateur sans nom ${code}`);
  }
  for (const lang of langs) {
    const rounds = edition.title[lang] ?? [];
    if (rounds.length !== ROUNDS.title) wrong(`Le bon titre incomplet en ${lang}`);
    for (const { item, options, answer } of rounds) if (!pageOk(item) || options[answer]?.[0] !== item[0] || options.length !== 4 || !distinct(options.map((o) => o[1]))) wrong(`Le bon titre mal formé en ${lang}`);
    if (!edition.titles[lang]?.[edition.poster[0]]) wrong(`planche du jour sans titre en ${lang}`);
  }
  for (const row of [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line, ...Object.values(edition.title).flat().map((r) => r.item)]) if (!edition.names[row[1]]) wrong(`dessinateur sans nom ${row[1]}`);
}
console.log(`Éditions du jour : ${editions.length}, jusqu'au ${editions.at(-1)?.slice(0, 10)}`);

// Traductions : mêmes clés et mêmes variables que le français, et aucune clé utilisée
// dans le code qui manquerait au dictionnaire source.
const placeholders = (message) => {
  const texts = typeof message === "object" ? Object.values(message) : [message];
  return new Set(texts.flatMap((text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1])));
};
const fr = readSrc("i18n/fr.json");
for (const code of langs) {
  const path = `i18n/${code}.json`;
  if (!existsSync(join(root, "src", path))) {
    problems.push(`Traduction manquante : ${path}`);
    continue;
  }
  const dict = readSrc(path);
  for (const key of Object.keys(fr)) {
    if (!(key in dict)) problems.push(`${code} : clé absente ${key}`);
    else {
      const want = placeholders(fr[key]);
      const got = placeholders(dict[key]);
      for (const name of got) if (!want.has(name)) problems.push(`${code} : {${name}} inconnu dans ${key}`);
      for (const name of want) {
        if (!got.has(name) && name !== "n") problems.push(`${code} : {${name}} oublié dans ${key}`);
      }
      if (typeof fr[key] === "object" && typeof dict[key] !== "object") problems.push(`${code} : ${key} doit avoir des pluriels`);
    }
  }
  for (const key of Object.keys(dict)) if (!(key in fr)) problems.push(`${code} : clé en trop ${key}`);
}
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(svelte|ts)$/.test(name) ? [path] : [];
  });
// Textes composés d'un morceau variable (t(`mini.${id}.name`)) : ce que le morceau peut valoir.
const PARTS = [...GAME_IDS, "k", "c", "m", "y", "perfect", "great", "good", "hard", "taken", "short_password", "wrong", "busy", "bad_pseudo"];
const used = new Set();
for (const file of walk(join(root, "src"))) {
  const text = readFileSync(file, "utf8");
  // Les clés écrites en entier : t("clé"), <Rich key="clé">, t(cas ? "clé" : "autre").
  for (const [, key] of text.matchAll(/["'`]([a-z]+(?:\.[a-z0-9_]+)+)["'`]/g)) if (key in fr) used.add(key);
  for (const [, key] of [...text.matchAll(/(?<![.\w])(?:t|parts)\("([a-z0-9_.-]+)"/g), ...text.matchAll(/\bkey="([a-z0-9_.-]+)"/g)]) if (!(key in fr)) problems.push(`${relative(root, file)} : clé ${key} absente de fr.json`);
  for (const [, before, after] of text.matchAll(/`([a-z]+\.(?:[a-z]+\.)*)\$\{[^}]+\}((?:\.[a-z_]+)?)`/g)) {
    const keys = PARTS.map((part) => `${before}${part}${after}`).filter((key) => key in fr);
    if (!keys.length) problems.push(`${relative(root, file)} : aucune clé ${before}…${after} dans fr.json`);
    for (const key of keys) used.add(key);
  }
}
for (const key of Object.keys(fr)) if (!used.has(key)) problems.push(`Texte jamais affiché : ${key}`);
console.log(`Traductions : ${langs.length} langues, ${Object.keys(fr).length} clés`);

if (problems.length) {
  console.error(problems.slice(0, 40).join("\n"));
  process.exit(1);
}
console.log("Données et traductions prêtes.");
