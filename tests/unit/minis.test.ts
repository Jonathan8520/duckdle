/// <reference types="node" />
// Les quatre jeux : manches justes, éditions publiées, encres, partage et sources des planches.
import { beforeEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  artistGame, artistRound, datedPage, decades, goodTitle, lineGame, namesHero, oddGame, oddRound, playable, rightSlots, titleGame, toRow,
  ODD_PRINTED, ODD_YEARS, type Edition, type OddPool, type ReserveRow, type Row,
} from "../../src/lib/minis";
import { rngFrom } from "../../src/lib/rng";
import { inksOf, inkCount, nextGame, shareText, tally, editionNumber } from "../../src/lib/edition";
import { FIRST_EDITION } from "../../src/lib/first";
import { imageSources, reportImage } from "../../src/lib/images";
import * as store from "../../src/lib/store";

const DATA = join(process.cwd(), "public/data");
const read = (name: string) => JSON.parse(readFileSync(join(DATA, name), "utf8"));

// Une petite réserve : douze dessinateurs de trois pays, dix planches chacun, sur deux époques.
const PAGES: ReserveRow[] = Array.from({ length: 240 }, (_, i) => {
  const a = i % 12;
  const year = 1960 + (i % 2) * 30 + Math.floor(i / 24);
  return [`S ${i}`, `A${a}`, `https://outducks.org/webusers/webusers/x/${i}.jpg`, year, year + (i % 3 === 0 ? 12 : 1), i % 5 ? "fr" : "it", "d"];
});
const pages = new Map<string, ReserveRow[]>();
for (const row of PAGES) pages.set(row[1], [...(pages.get(row[1]) ?? []), row]);
const pool: OddPool = { pages, weights: new Map(), countries: new Map([...pages.keys()].map((code, i) => [code, ["it", "us", "fr"][i % 3]])), known: new Set(["A0", "A1", "A2", "A3", "A4", "A5"]) };
const full = (row: Row) => PAGES.find((x) => x[0] === row[0])!;
const width = (values: number[]) => Math.max(...values) - Math.min(...values);

describe("L'intrus", () => {
  it("trois planches de la même main, une d'une autre, que rien d'autre ne trahit", () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const easy of [true, false]) {
        const round = oddRound(pool, rngFrom(`t${seed}`), easy)!;
        const rows = round.items.map(full);
        const others = rows.filter((_, i) => i !== round.odd);
        expect(new Set(others.map((row) => row[1])).size).toBe(1);
        expect(rows[round.odd][1]).not.toBe(others[0][1]);
        expect(new Set(rows.map((row) => row[0])).size).toBe(4);
        // Même pays de parution, histoires et numéros de la même époque.
        expect(new Set(rows.map((row) => row[5])).size).toBe(1);
        expect(width(rows.map((row) => row[3]))).toBeLessThanOrEqual(ODD_YEARS);
        expect(width(rows.map((row) => row[4]!))).toBeLessThanOrEqual(ODD_PRINTED);
        // Facile : deux grands noms de deux pays. Sinon, le même pays.
        const home = (code: string) => pool.countries.get(code);
        expect(home(rows[round.odd][1]) === home(others[0][1])).toBe(!easy);
        if (easy) for (const row of rows) expect(pool.known.has(row[1])).toBe(true);
      }
    }
  });
  it("ne reprend aucun dessinateur dans une édition", () => {
    const game = oddGame(pool, rngFrom("e"));
    const seen = game.flatMap((round) => [...new Set(round.items.map((row) => row[1]))]);
    expect(new Set(seen).size).toBe(seen.length);
  });
});

describe("Avant, après", () => {
  it("ne montre que des planches imprimées à leur époque, jamais deux de la même année", () => {
    const line = decades(PAGES.filter(datedPage));
    for (let seed = 0; seed < 30; seed++) {
      const rows = lineGame(line, rngFrom(`l${seed}`));
      expect(rows).toHaveLength(7);
      expect(new Set(rows.map((row) => row[3])).size).toBe(7);
      for (const row of rows) expect(Math.abs(full(row)[4]! - row[3])).toBeLessThanOrEqual(3);
    }
  });
  it("reconnaît toutes les places justes", () => {
    expect(rightSlots([1950, 1980], 1940)).toEqual([0]);
    expect(rightSlots([1950, 1980], 1960)).toEqual([1]);
    expect(rightSlots([1950, 1980], 1990)).toEqual([2]);
    expect(rightSlots([1950, 1980], 1980)).toEqual([1, 2]);
  });
});

describe("Le bon titre", () => {
  it("écarte les titres qui nomment le héros ou ne disent rien", () => {
    for (const text of ["Dingo cosmonaute !", "Paperino e il tesoro", "Onkel Dagoberts Geheimnis", "Topolino e la macchia"]) expect(namesHero(text)).toBe(true);
    for (const text of ["La couronne des Mayas", "Das Schwert im Stein", "A Sticky Situation"]) expect(namesHero(text)).toBe(false);
    expect(goodTitle("n° 12")).toBe(false);
    expect(goodTitle("Panique")).toBe(false);
    expect(goodTitle("Panique au parc")).toBe(true);
  });
  it("propose quatre titres différents, dont le vrai, et jamais une réponse récente", () => {
    const titles = "abcdefghijklmnopqrstuvwxyz".split("").flatMap((a) => [`${a}ppellation ${a}bcde`, `${a}venture ${a}klmn`]);
    const list = titles.map((title, i) => ({ row: [`T ${i}`, "A0", "x", 1980] as Row, title }));
    const answers = new Set(["T 0", "T 1", "T 2"]);
    const game = titleGame(list, rngFrom("titres"), new Set(["T 3"]), answers);
    expect(game).toHaveLength(5);
    for (const round of game) {
      expect(new Set(round.options.map((o) => o[1])).size).toBe(4);
      expect(round.options[round.answer][0]).toBe(round.item[0]);
      expect(round.item[0]).not.toBe("T 3");
      round.options.forEach(([story], i) => i !== round.answer && expect(answers.has(story)).toBe(false));
    }
  });
});

describe("Qui a dessiné ?", () => {
  const rows = new Map([...pages].map(([code, list]) => [code, list.map(toRow)]));
  it("quatre noms, dont le bon, et une autre planche de chacun", () => {
    const names = [...pages.keys()];
    for (let seed = 0; seed < 30; seed++) {
      const round = artistRound(rows, names, rngFrom(`a${seed}`), seed % 2 === 0)!;
      expect(new Set(round.options).size).toBe(4);
      expect(round.options[round.answer]).toBe(round.item[1]);
      round.faces.forEach((face, i) => {
        expect(face[1]).toBe(round.options[i]);
        expect(face[0]).not.toBe(round.item[0]);
      });
    }
  });
  it("cinq réponses différentes, sans celles des jours d'avant", () => {
    const game = artistGame(rows, [...pages.keys()], rngFrom("jeu"), new Set(["A0", "A1"]));
    const answers = game.map((round) => round.item[1]);
    expect(new Set(answers).size).toBe(5);
    expect(answers).not.toContain("A0");
    expect(answers).not.toContain("A1");
  });
});

describe("titres écartés", () => {
  it("un nom de héros, même décliné ou entre virgules", () => {
    for (const title of ["Qui, Quo, Qua e il tesoro", "Donalds julafton", "Onkel Skrues skatt", "Kalles stora dag", "Akun loma"]) expect(playable(title)).toBe(false);
  });
  it("la fin d'une phrase dont l'image tient le début", () => {
    expect(playable("als melkman in de stad")).toBe(false);
    expect(playable("Perdus dans les Andes")).toBe(true);
    expect(playable("¡Que viene el lobo!")).toBe(true);
  });
});

describe("données publiées", () => {
  const files = readdirSync(join(DATA, "days")).sort();
  const editions = files.map((file) => read(`days/${file}`) as Edition);
  it("une édition complète par jour, sans trou, dans toutes les langues", () => {
    expect(files[0]).toBe(`${FIRST_EDITION}.json`);
    editions.forEach((edition, i) => {
      expect(files[i]).toBe(`${edition.day}.json`);
      expect(editionNumber(edition.day)).toBe(i + 1);
      expect([edition.odd.length, edition.line.length, edition.artist.length, Object.keys(edition.title).length]).toEqual([5, 7, 5, 11]);
      for (const rounds of Object.values(edition.title)) expect(rounds).toHaveLength(5);
    });
  });
  it("aucune planche ne sert à deux jeux de la même édition", () => {
    for (const edition of editions) {
      const common = [edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line, ...edition.artist.map((r) => r.item)].map((row) => row[0]);
      expect(new Set(common).size).toBe(common.length);
      for (const rounds of Object.values(edition.title)) for (const round of rounds) expect(common).not.toContain(round.item[0]);
    }
  });
  it("« Qui a dessiné ? » du jour : quatre noms différents, tous connus de l'édition", () => {
    // Pas de comparaison avec la liste actuelle des grands noms : elle peut changer, une édition sortie non.
    for (const edition of editions)
      for (const round of edition.artist) {
        expect(new Set(round.options).size).toBe(4);
        for (const code of round.options) expect(edition.names[code]).toBeTruthy();
      }
  });
  it("les planches montrées après une erreur ont leur titre", () => {
    for (const edition of editions) {
      const faces = edition.artist.flatMap((r) => r.faces);
      expect(faces.filter(([story]) => edition.titles.fr[story] ?? edition.titles.en[story]).length).toBeGreaterThan(faces.length * 0.9);
    }
  });
  it("les réserves sans fin se jouent", () => {
    const odd = read("endless/odd.json");
    expect(odd.easy.length).toBeGreaterThan(50);
    expect(odd.hard.length).toBeGreaterThan(150);
    expect(lineGame(decades(read("endless/line.json") as Row[]), rngFrom("x"), 25)).toHaveLength(25);
    for (const [, , , , title] of read("endless/title-fi.json")) expect(playable(title)).toBe(true);
  });
});

describe("encres et partage", () => {
  const DAY = "2026-12-24";
  beforeEach(() => {
    localStorage.clear();
    store.replaceState(null);
  });
  it("une encre par jeu fini, le noir d'abord, et le jeu suivant proposé", () => {
    expect(nextGame(DAY)).toBe("odd");
    store.saveMini(DAY, "odd", { marks: ["ok", "ko"] });
    expect(inkCount(inksOf(DAY))).toBe(0);
    store.saveMini(DAY, "odd", { marks: ["ok", "ko", "ok", "ok", "ok"] });
    expect(inksOf(DAY)).toEqual({ k: true, c: false, m: false, y: false });
    expect(nextGame(DAY)).toBe("line");
  });
  it("une planche introuvable ne coûte pas de point", () => {
    expect(tally(["ok", "skip", "ok", "ok", "ok"])).toEqual({ n: 4, total: 4 });
    store.saveMini(DAY, "title", { marks: ["ok", "skip", "ok", "ko", "ok"] });
    expect(shareText(DAY)).toBe("Duckdle, édition n°1\nLe bon titre 3/4 🟩⬜🟩🟥🟩");
  });
});

describe("sources des planches", () => {
  const image = "https://outducks.org/webusers/webusers/2010/11/fr_pm_0417p010_001.jpg";
  it("Inducks d'abord, puis deux secours", () => {
    const [first, second, third] = imageSources(image, 0);
    expect(first).toMatch(/^https:\/\/inducks\.org\/hr\.php/);
    expect(second).toMatch(/^https:\/\/duckdatabase\.org\//);
    expect(third).toBe("https://ibb.141-253-117-231.sslip.io/i/webusers/2010/11/fr_pm_0417p010_001.jpg.webp");
  });
  it("Inducks en panne passe en dernier, puis reprend sa place", () => {
    const now = Date.now();
    const inducks = imageSources(image, now)[0];
    reportImage(inducks, false, now);
    reportImage(inducks, false, now);
    expect(imageSources(image, now + 1000)[2]).toBe(inducks);
    reportImage(inducks, true, now);
    expect(imageSources(image, now + 1000)[0]).toBe(inducks);
  });
});
