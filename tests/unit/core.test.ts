// Score, défis entre amis, dates et progression : les règles du jeu.
import { beforeEach, describe, expect, it } from "vitest";
import { scoreFor, BONUS_MS } from "../../src/lib/engine.svelte";
import { decodeChallenge, encodeChallenge } from "../../src/lib/challenge";
import { addDays, daysBetween, isDayKey, previousDay, secondsUntilMidnight } from "../../src/lib/dates";
import * as store from "../../src/lib/store";
import { splitName } from "../../src/lib/names";
import type { RoundResult } from "../../src/lib/store";

describe("score d'une case", () => {
  it("rien pour une erreur", () => {
    expect(scoreFor(false, 1000)).toEqual({ base: 0, bonus: 0 });
  });
  it("100 points et un bonus qui fond pendant 7,5 secondes", () => {
    expect(scoreFor(true, 0)).toEqual({ base: 100, bonus: 100 });
    expect(scoreFor(true, BONUS_MS / 2)).toEqual({ base: 100, bonus: 50 });
    expect(scoreFor(true, BONUS_MS)).toEqual({ base: 100, bonus: 0 });
    expect(scoreFor(true, 14_000)).toEqual({ base: 100, bonus: 0 });
  });
});

describe("lien de défi", () => {
  const payload = { v: 1, m: "barks-rosa", a: ["CB", "DR", "RSc"], r: ["I TL 1-A", "W WDC 31-01"], s: 1240, d: "2026-11-30" };

  it("se relit à l'identique, accents compris", () => {
    const text = encodeChallenge(payload);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeChallenge(text)).toEqual(payload);
    const accents = { m: "europe", a: ["Cavazzano", "Àlvarez Ñ"], r: ["x"] };
    expect(decodeChallenge(encodeChallenge(accents))).toEqual(accents);
  });

  it("refuse un lien abîmé ou fabriqué", () => {
    expect(decodeChallenge("pas-un-lien")).toBeNull();
    expect(decodeChallenge("")).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, a: ["CB", "CB"] }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, a: Array.from({ length: 10 }, (_, i) => `A${i}`) }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, r: Array.from({ length: 9 }, (_, i) => `R${i}`) }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, m: "<script>" }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, s: 99_999 }))).toBeNull();
    expect(decodeChallenge(encodeChallenge({ ...payload, s: -1 }))).toBeNull();
  });
});

describe("jours", () => {
  it("compte les jours, même au changement d'heure", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2028-03-01")).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
  it("reconnaît une clé de jour", () => {
    expect(isDayKey("2026-12-03")).toBe(true);
    expect(isDayKey("2026-12-3")).toBe(false);
    expect(isDayKey(20261203)).toBe(false);
  });
  it("donne le temps restant avant minuit", () => {
    expect(secondsUntilMidnight(new Date(2026, 11, 3, 23, 59, 30))).toBe(30);
    expect(secondsUntilMidnight(new Date(2026, 11, 3, 0, 0, 0))).toBe(86_400);
  });
});

function round(itemId: string, answer: string, correct: boolean, bonus = 0, timeout = false): RoundResult {
  return { itemId, answer, guess: correct ? answer : timeout ? null : "XX", correct, timeout, base: correct ? 100 : 0, bonus };
}

describe("progression", () => {
  beforeEach(() => localStorage.clear());

  it("marque chaque case", () => {
    expect(store.markOf({ correct: true, bonus: 80, timeout: false })).toBe("fast");
    expect(store.markOf({ correct: true, bonus: 49, timeout: false })).toBe("ok");
    expect(store.markOf({ correct: false, bonus: 0, timeout: false })).toBe("ko");
    expect(store.markOf({ correct: false, bonus: 0, timeout: true })).toBe("time");
  });

  it("additionne les parties par mode et par dessinateur", () => {
    const s = store.blank();
    store.applyGame(s, { kind: "mode", mode: "barks", day: null, score: 280, results: [round("a", "CB", true, 80), round("b", "DR", false)] });
    store.applyGame(s, { kind: "mode", mode: "barks", day: null, score: 100, results: [round("c", "CB", true, 0)] });
    expect(s.modes.barks).toEqual({ played: 2, best: 280, total: 380, correct: 2, rounds: 3, fast: 1 });
    expect(s.artists.CB).toEqual({ seen: 2, right: 2 });
    expect(s.artists.DR).toEqual({ seen: 1, right: 0 });
    expect(s.seen).toEqual(["a", "b", "c"]);
  });

  it("garde le premier défi du jour terminé, et le meilleur défi passé rejoué", () => {
    const s = store.blank();
    const day = "2026-12-01";
    store.applyGame(s, { kind: "daily", mode: "m", day, score: 150, results: [round("a", "CB", true, 50)] });
    store.applyGame(s, { kind: "daily", mode: "m", day, score: 900, results: [round("a", "CB", true, 100)] });
    expect(s.daily[day].score).toBe(150);
    expect(s.daily[day].marks).toEqual(["fast"]);
    store.applyGame(s, { kind: "archive", mode: "m", day, score: 100, results: [round("a", "CB", true)] });
    store.applyGame(s, { kind: "archive", mode: "m", day, score: 60, results: [round("a", "CB", false)] });
    expect(s.archives[day].score).toBe(100);
  });

  it("enregistre un défi commencé, puis le termine", () => {
    const day = "2026-12-02";
    store.saveDailyProgress(day, { mode: "m", results: [round("a", "CB", true, 40)], started: 1 });
    expect(store.dailyResult(day)).toMatchObject({ score: 140, partial: true, marks: ["ok"] });
    store.recordGame({ kind: "daily", mode: "m", day, score: 240, results: [round("a", "CB", true, 40), round("b", "DR", true, 0)] });
    expect(store.dailyResult(day)).toMatchObject({ score: 240, marks: ["ok", "ok"] });
    expect(store.dailyResult(day)?.partial).toBeUndefined();
    // Une fois terminé, plus rien ne le remplace.
    store.saveDailyProgress(day, { mode: "m", results: [], started: 0 });
    expect(store.dailyResult(day)?.score).toBe(240);
  });

  it("compte la série en cours et la meilleure série", () => {
    for (const day of ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-30", "2026-12-01", "2026-12-02"]) {
      store.recordGame({ kind: "daily", mode: "m", day, score: 100, results: [round(day, "CB", true)] });
    }
    // Aujourd'hui pas encore joué : la série d'hier compte toujours.
    expect(store.dailyStreak("2026-12-03", previousDay)).toBe(3);
    expect(store.dailyStreak("2026-12-02", previousDay)).toBe(3);
    expect(store.dailyStreak("2026-12-05", previousDay)).toBe(0);
    expect(store.bestStreak(previousDay)).toBe(3);
  });
});

describe("noms sur les tuiles", () => {
  it("coupe le prénom et le nom comme on les cite", () => {
    expect(splitName("Carl Barks")).toEqual(["Carl", "Barks"]);
    expect(splitName("Vicar")).toEqual(["", "Vicar"]);
    expect(splitName("Massimo De Vita")).toEqual(["Massimo", "De Vita"]);
    expect(splitName("Pier Lorenzo De Vita")).toEqual(["Pier Lorenzo", "De Vita"]);
    expect(splitName("Robert van der Kroft")).toEqual(["Robert", "van der Kroft"]);
    expect(splitName("Giovan Battista Carpi")).toEqual(["Giovan Battista", "Carpi"]);
    expect(splitName("Euclides K. Miyaura")).toEqual(["Euclides K.", "Miyaura"]);
    expect(splitName("Cèsar Ferioli Pelaez")).toEqual(["Cèsar", "Ferioli Pelaez"]);
    expect(splitName("José Maria Millet Lopez")).toEqual(["José Maria", "Millet Lopez"]);
    expect(splitName("Paulo Renato da Costa Noely")).toEqual(["Paulo Renato", "da Costa Noely"]);
  });
});

describe("dates en français", () => {
  it("écrit le premier du mois « 1er »", async () => {
    const { formatDate } = await import("../../src/lib/i18n.svelte");
    expect(formatDate("2026-12-01", { weekday: "long", day: "numeric", month: "long" })).toBe("mardi 1er décembre");
    expect(formatDate("2026-12-02", { day: "numeric", month: "long" })).toBe("2 décembre");
  });
});

describe("défi du jour interrompu", () => {
  it("compte la case laissée ouverte comme ratée", () => {
    expect(store.shownMarks({ marks: ["ok", "ko"], partial: true, started: 2 })).toEqual(["ok", "ko", "time"]);
    expect(store.shownMarks({ marks: ["ok", "ko"], partial: true, started: 1 })).toEqual(["ok", "ko"]);
    expect(store.shownMarks({ marks: ["ok", "ko"], started: 5 })).toEqual(["ok", "ko"]);
  });

  it("garde la case ouverte sur l'autre appareil à la fusion", () => {
    const here = store.blank();
    const there = store.blank();
    here.daily["2026-12-03"] = { score: 100, mode: "m", marks: ["ok"], partial: true, started: 0 };
    there.daily["2026-12-03"] = { score: 100, mode: "m", marks: ["ok"], partial: true, started: 1 };
    store.mergeMaps(here, there);
    expect(here.daily["2026-12-03"].started).toBe(1);
  });
});

describe("modes renommés", () => {
  it("retrouve le mode proposé sous un ancien identifiant", async () => {
    const { currentMode } = await import("../../src/lib/modes");
    const base = { name: "", blurb: "", artists: 0, items: 0, stories: 0, faces: [] };
    const meta = {
      modes: [
        { ...base, id: "it", kind: "country", countries: ["it"] },
        { ...base, id: "lu-it", kind: "kiosk", countries: ["it"] },
        { ...base, id: "canards", kind: "universe", countries: [] },
      ],
    } as unknown as Parameters<typeof currentMode>[0];
    expect(currentMode(meta, "pays-it")?.id).toBe("it");
    expect(currentMode(meta, "lu-it")?.id).toBe("lu-it");
    expect(currentMode(meta, "francais")).toBeNull();
    expect(currentMode(meta, "souris")).toBeNull();
  });
});
