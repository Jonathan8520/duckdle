// Vérifications rapides avant déploiement : JSON valides, cohérence entre les modes, les
// dessinateurs et les défis du jour, traductions complètes et clés utilisées présentes.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const site = join(root, "public");
const problems = [];
const read = (path) => JSON.parse(readFileSync(join(site, path), "utf8"));
const readSrc = (path) => JSON.parse(readFileSync(join(root, "src", path), "utf8"));

if (!existsSync(join(site, "data/meta.json"))) {
  console.log("Pas encore de données : le site affichera un message d'attente.");
} else {
  const meta = read("data/meta.json");
  const artists = read("data/artists.json");
  for (const mode of meta.modes) {
    const data = read(`data/mode-${mode.id}.json`);
    if (data.artists.length < meta.artistsPerGame) {
      problems.push(`Mode ${mode.id} : ${data.artists.length} dessinateurs seulement`);
    }
    if (data.weights && data.weights.length !== data.artists.length) {
      problems.push(`Mode ${mode.id} : ${data.weights.length} poids pour ${data.artists.length} dessinateurs`);
    }
    for (const code of data.artists) {
      if (!artists[code]) problems.push(`Mode ${mode.id} : dessinateur inconnu ${code}`);
    }
    for (const row of data.items) {
      if (!data.artists.includes(row[2])) problems.push(`Mode ${mode.id} : case orpheline ${row[0]}`);
      if (!/^https:\/\//.test(row[3])) problems.push(`Mode ${mode.id} : image invalide ${row[3]}`);
    }
    console.log(`Mode ${mode.id} : ${data.artists.length} dessinateurs, ${data.items.length} cases`);
  }
  const hasDaily = existsSync(join(site, "data/daily.json"));
  const daily = hasDaily ? read("data/daily.json") : { days: {} };
  const archive = hasDaily ? read("data/archive.json") : { items: [] };
  const artistOf = new Map(archive.items.map((row) => [row[0], row[2]]));
  for (const [day, game] of Object.entries(daily.days)) {
    if (new Set(game.artists).size !== meta.artistsPerGame || game.rounds.length !== meta.rounds) {
      problems.push(`Défi du ${day} : ${game.artists.length} dessinateurs et ${game.rounds.length} cases`);
    }
    // Chaque case doit pouvoir être trouvée : son dessinateur est parmi les neuf proposés,
    // et chacun n'est la réponse qu'une fois.
    const answers = game.rounds.map((id) => artistOf.get(id));
    game.rounds.forEach((id, i) => {
      if (!artistOf.has(id)) problems.push(`Défi du ${day} : case ${id} absente de l'archive`);
      else if (!game.artists.includes(answers[i])) problems.push(`Défi du ${day} : case ${id} de ${answers[i]}, absent des dessinateurs proposés`);
    });
    if (new Set(answers).size !== answers.length) problems.push(`Défi du ${day} : deux cases du même dessinateur`);
    for (const code of game.artists) {
      if (!artists[code] && !archive.artists?.[code]) problems.push(`Défi du ${day} : dessinateur ${code} inconnu`);
    }
  }
  console.log(`Défis du jour : ${Object.keys(daily.days).length} jours`);

  // Éditions : les trois petits jeux de chaque jour, complets et justes.
  const editions = existsSync(join(site, "data/edition")) ? readdirSync(join(site, "data/edition")).sort() : [];
  const known = (code) => artists[code] || archive.artists?.[code];
  for (const file of editions) {
    const edition = read(`data/edition/${file}`);
    const wrong = (text) => problems.push(`Édition ${file} : ${text}`);
    if (`${edition.day}.json` !== file) wrong("jour différent du nom du fichier");
    if (!daily.days[edition.day]) wrong("aucun grand défi ce jour-là");
    if (edition.odd.length !== 5 || edition.line.length !== 7) wrong("jeu incomplet");
    for (const round of edition.odd) {
      const others = new Set(round.items.filter((_, i) => i !== round.odd).map((row) => row[2]));
      if (round.items.length !== 4 || others.size !== 1 || others.has(round.items[round.odd]?.[2])) wrong("intrus mal formé");
    }
    if (new Set(edition.line.map((row) => row[6])).size !== edition.line.length || edition.line.some((row) => !row[6])) wrong("frise sans année ou avec deux années égales");
    for (const [lang, rounds] of Object.entries(edition.title)) {
      if (rounds.length !== 5) wrong(`titres incomplets en ${lang}`);
      for (const round of rounds) if (round.options[round.answer]?.[0] !== round.item[1] || new Set(round.options.map((o) => o[1])).size !== 4) wrong(`titre mal formé en ${lang}`);
    }
    for (const row of [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line, ...Object.values(edition.title).flat().map((r) => r.item)]) if (!edition.names?.[row[2]] && !known(row[2])) wrong(`dessinateur inconnu ${row[2]}`);
  }
  // Chaque jour du calendrier à venir a son édition.
  if (editions.length) {
    const first = editions[0].slice(0, 10);
    for (const day of Object.keys(daily.days)) if (day >= first && !editions.includes(`${day}.json`)) problems.push(`Pas d'édition le ${day}`);
  }
  console.log(`Éditions du jour : ${editions.length}`);
}

// Traductions : mêmes clés et mêmes variables que le français, et aucune clé utilisée
// dans le code qui manquerait au dictionnaire source.
const placeholders = (message) => {
  const texts = typeof message === "object" ? Object.values(message) : [message];
  return new Set(texts.flatMap((text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1])));
};
const langs = [...readFileSync(join(root, "src/lib/i18n.svelte.ts"), "utf8").matchAll(/code: "([a-z]+)"/g)].map((m) => m[1]);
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
for (const file of walk(join(root, "src"))) {
  const text = readFileSync(file, "utf8");
  // t("clé"), parts("clé"), <Rich key="clé"> : les clés écrites en entier dans le code.
  const used = [
    ...text.matchAll(/(?<![.\w])(?:t|parts|has)\("([a-z0-9_.-]+)"/g),
    ...text.matchAll(/\bkey="([a-z0-9_.-]+)"/g),
  ].map((m) => m[1]);
  for (const key of used) if (!(key in fr)) problems.push(`${relative(root, file)} : clé ${key} absente de fr.json`);
}
console.log(`Traductions : ${langs.length} langues, ${Object.keys(fr).length} clés`);

if (problems.length) {
  console.error(problems.slice(0, 40).join("\n"));
  process.exit(1);
}
console.log("Données et traductions prêtes.");
