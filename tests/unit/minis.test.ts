/// <reference types="node" />
// Les petits jeux de l'édition du jour : manches justes, encres, série et fusion entre appareils.
import { beforeEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ItemRow } from "../../src/lib/data.svelte";
import { frenchTitle, goodTitle, lineGame, makePool, namesHero, oddGame, playableTitle, rightSlots, scanCountry, titleGame, type Edition } from "../../src/lib/minis";
import { rngFrom } from "../../src/lib/rng";
import { challengeResult, inksOf, inkCount, nextGame, shareText } from "../../src/lib/edition";
import { imageSources, reportImage } from "../../src/lib/images";
import * as store from "../../src/lib/store";
import { previousDay } from "../../src/lib/dates";

const DATA = join(process.cwd(), "public/data");
const read = (name: string) => JSON.parse(readFileSync(join(DATA, name), "utf8"));
const mode = read("mode-canards.json") as { artists: string[]; weights: number[]; items: ItemRow[] };
const pool = makePool(mode.items, new Map(mode.artists.map((code, i) => [code, mode.weights[i]])));

describe("L'intrus", () => {
  it("trois planches de la même main, une d'une autre, toutes du même pays de parution", () => {
    for (let seed = 0; seed < 30; seed++) {
      for (const round of oddGame(pool, rngFrom(`t${seed}`))) {
        const artists = round.items.map((row) => row[2]);
        const others = artists.filter((_, i) => i !== round.odd);
        expect(round.items).toHaveLength(4);
        expect(new Set(others).size).toBe(1);
        expect(artists[round.odd]).not.toBe(others[0]);
        expect(new Set(round.items.map(scanCountry)).size).toBe(1);
        expect(new Set(round.items.map((row) => row[1])).size).toBe(4);
      }
    }
  });
});

describe("Avant, après", () => {
  it("ne tire jamais deux planches de la même année", () => {
    for (let seed = 0; seed < 30; seed++) {
      const years = lineGame(pool, rngFrom(`l${seed}`)).map((row) => row[6]);
      expect(years).toHaveLength(7);
      expect(new Set(years).size).toBe(7);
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
  it("ne prend pas un titre italien pour un titre français", () => {
    const row = (story: string, title: string, original: string): ItemRow => ["x", story, "A", "i", title, original, 1990, "n"];
    expect(frenchTitle(row("I TL 1", "La grande fiera", ""))).toBe("");
    expect(frenchTitle(row("I TL 1", "La grande foire", "La grande fiera"))).toBe("La grande foire");
    expect(frenchTitle(row("fr/JM 1", "Le pont perdu", ""))).toBe("Le pont perdu");
  });
  it("propose quatre titres différents, dont le vrai", () => {
    for (const round of titleGame(pool, rngFrom("titres"), (row) => playableTitle(row, "fr", {}))) {
      expect(new Set(round.options.map((o) => o[1])).size).toBe(4);
      expect(round.options[round.answer][0]).toBe(round.item[1]);
    }
  });
});

describe("éditions publiées", () => {
  const files = readdirSync(join(DATA, "edition")).sort();
  it("sont complètes, dans toutes les langues", () => {
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const edition = read(`edition/${file}`) as Edition;
      expect(file).toBe(`${edition.day}.json`);
      expect([edition.odd.length, edition.line.length, Object.keys(edition.title).length]).toEqual([5, 7, 11]);
      for (const rounds of Object.values(edition.title)) expect(rounds).toHaveLength(5);
    }
  });
  it("ne dévoilent pas les réponses du grand défi", () => {
    const daily = read("daily.json");
    for (const file of files) {
      const edition = read(`edition/${file}`) as Edition;
      const shown = new Set([edition.poster, ...edition.odd.flatMap((r) => r.items), ...edition.line].map((row) => row[0]));
      for (const id of daily.days[edition.day].rounds) expect(shown.has(id)).toBe(false);
    }
  });
});

describe("encres et série", () => {
  const DAY = "2026-12-24";
  beforeEach(() => {
    localStorage.clear();
    store.replaceState(null);
  });
  it("une encre par jeu fini, et le jeu suivant proposé", () => {
    expect(nextGame(DAY)).toBe("odd");
    store.saveMini(DAY, "odd", ["ok", "ko"], false);
    expect(inkCount(inksOf(DAY))).toBe(0);
    store.saveMini(DAY, "odd", ["ok", "ko", "ok", "ok", "ok"], false);
    expect(inksOf(DAY).y).toBe(true);
    expect(nextGame(DAY)).toBe("line");
    expect(shareText(DAY, 77)).toContain("🟩🟥🟩🟩🟩");
  });
  it("n'efface jamais un résultat par un moins avancé", () => {
    store.saveMini(DAY, "title", ["ok", "ok", "ok", "ok", "ok"], false);
    store.saveMini(DAY, "title", ["ko"], false);
    expect(store.getState().minis[DAY].title?.marks).toHaveLength(5);
  });
  it("un petit jeu suffit pour la série, sauf s'il est rejoué plus tard", () => {
    store.saveMini("2026-12-23", "odd", ["ok"], false);
    store.saveMini(DAY, "line", ["ok"], false);
    expect(store.dailyStreak(DAY, previousDay)).toBe(2);
    expect(store.bestStreak(previousDay)).toBe(2);
    store.saveMini("2026-12-22", "odd", ["ok"], true);
    expect(store.dailyStreak(DAY, previousDay)).toBe(2);
  });
  it("un jeu commencé le jour même et fini le lendemain garde son jour dans la série", () => {
    store.saveMini("2026-12-23", "odd", ["ok", "ko"], false);
    store.saveMini(DAY, "line", ["ok"], false);
    store.saveMini("2026-12-23", "odd", ["ok", "ko", "ok"], true);
    expect(store.dailyStreak(DAY, previousDay)).toBe(2);
    // Même chose quand la suite vient d'un autre appareil, dans les deux sens.
    const a = store.blank();
    const b = store.blank();
    a.minis[DAY] = { odd: { marks: ["ok"] } };
    b.minis[DAY] = { odd: { marks: ["ok", "ok"], late: true } };
    expect(store.playedOn(store.mergeMaps(structuredClone(a), structuredClone(b)), DAY)).toBe(true);
    expect(store.playedOn(store.mergeMaps(structuredClone(b), structuredClone(a)), DAY)).toBe(true);
  });
  it("un grand défi abandonné puis rejoué montre la partie finie", () => {
    const item = (id: string) => ({ itemId: id, answer: "CB", guess: "CB", correct: true, base: 100, bonus: 0 });
    store.saveDailyProgress(DAY, { mode: "debutant", results: [item("a")], started: 1 });
    store.recordGame({ kind: "archive", mode: "debutant", day: DAY, score: 800, results: Array.from({ length: 8 }, (_, i) => item(String(i))) });
    expect(challengeResult(DAY)?.score).toBe(800);
    expect(shareText(DAY, 77)).toContain("800");
  });
  it("réunit deux appareils : le plus avancé des deux, et le meilleur record", () => {
    const a = store.blank();
    const b = store.blank();
    a.minis[DAY] = { odd: { marks: ["ok"] } };
    b.minis[DAY] = { odd: { marks: ["ko", "ok", "ok"] }, line: { marks: ["ok"] } };
    a.arcade = { odd: 4 };
    b.arcade = { odd: 9, title: 2 };
    const merged = store.mergeMaps(a, b);
    expect(merged.minis[DAY].odd?.marks).toHaveLength(3);
    expect(merged.minis[DAY].line?.marks).toHaveLength(1);
    expect(merged.arcade).toEqual({ odd: 9, title: 2 });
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
