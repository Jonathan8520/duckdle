// Dates, progression et série : ce qui se garde d'un jour à l'autre, et d'une version à l'autre.
import { beforeEach, describe, expect, it } from "vitest";
import { daysBetween, isDayKey, previousDay, secondsUntilMidnight } from "../../src/lib/dates";
import { parse } from "../../src/lib/router.svelte";
import * as store from "../../src/lib/store";

describe("jours", () => {
  it("compte les jours, même au changement d'heure", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2028-03-01")).toBe("2028-02-29");
    expect(previousDay("2027-01-01")).toBe("2026-12-31");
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
  it("écrit le premier du mois « 1er » en français", async () => {
    const { formatDate } = await import("../../src/lib/i18n.svelte");
    expect(formatDate("2026-12-01", { weekday: "long", day: "numeric", month: "long" })).toBe("mardi 1er décembre");
    expect(formatDate("2026-12-02", { day: "numeric", month: "long" })).toBe("2 décembre");
  });
});

describe("adresses", () => {
  it("mène les anciennes au bon endroit", () => {
    expect(parse("#/intrus/2026-12-24")).toEqual({ name: "odd", arg: "2026-12-24" });
    expect(parse("#/jour/2026-12-25")).toEqual({ name: "artist", arg: "2026-12-25" });
    expect(parse("#/defis").name).toBe("archive");
    expect(parse("#/stats").name).toBe("me");
    expect(parse("#/profil").name).toBe("me");
    for (const gone of ["#/jouer/debutant", "#/entrainement/it", "#/revision/it", "#/defi/abc", "#/fin", "#/nimporte"]) expect(parse(gone)).toEqual({ name: "home", arg: "" });
  });
});

describe("progression", () => {
  const DAY = "2026-12-24";
  const marks = (text: string): store.Mark[] => [...text].map((c) => (c === "+" ? "ok" : c === "-" ? "ko" : "skip"));
  beforeEach(() => {
    localStorage.clear();
    store.replaceState(null);
  });

  // Un appareil qui a joué avec la version précédente, comme il l'a laissé.
  const OLD = {
    v: 1,
    modes: { it: { played: 3, best: 900, total: 2100, correct: 15, rounds: 24, fast: 4 } },
    artists: { CB: { seen: 6, right: 5 }, RSc: { seen: 4, right: 1 } },
    daily: {
      "2026-12-21": { score: 500, mode: "it", marks: ["fast", "ok", "ko", "time", "ok", "ko", "ko", "ok"] },
      "2026-12-22": { score: 100, mode: "souris", marks: ["ok"], partial: true, started: 1 },
      "2026-12-23": { score: 300, mode: "us", marks: ["ok", "ok", "ok", "ko", "ko", "ko", "ko", "ko"] },
    },
    archives: { "2026-12-01": { score: 700, mode: "it", marks: ["ok"] } },
    seen: ["a", "b"],
    minis: { "2026-12-24": { odd: { marks: ["ok", "ko", "ok", "ok", "ok"] } } },
    arcade: { odd: 7 },
  };
  it("relit une ancienne progression sans rien en perdre", () => {
    localStorage.setItem(store.KEY, JSON.stringify(OLD));
    store.replaceState(JSON.parse(localStorage.getItem(store.KEY)!));
    store.saveMini(DAY, "line", { marks: marks("++++++"), picks: [0, 1, 0, 2, 0, 1] });
    store.recordAnswer("CB", true);
    const saved = JSON.parse(localStorage.getItem(store.KEY)!);
    expect(saved).toEqual({
      ...OLD,
      artists: { ...OLD.artists, CB: { seen: 7, right: 6 } },
      minis: { [DAY]: { ...OLD.minis[DAY], line: { marks: marks("++++++"), picks: [0, 1, 0, 2, 0, 1] } } },
    });
    // Les défis d'alors comptent toujours pour la série, même le 22, abandonné : c'était la règle.
    expect(store.dailyStreak(DAY, previousDay)).toBe(4);
  });
  it("supporte une progression abîmée", () => {
    store.replaceState({ minis: [], arcade: null, daily: "x" });
    expect(store.getState()).toEqual(store.blank());
  });

  it("un jeu fini fait un jour de série, une manche seule non", () => {
    store.saveMini("2026-12-25", "odd", { marks: marks("+++++") });
    store.saveMini("2026-12-26", "title", { marks: marks("-----") });
    store.saveMini("2026-12-27", "line", { marks: marks("+++++") });
    expect(store.dailyStreak("2026-12-27", previousDay)).toBe(2);
    store.saveMini("2026-12-27", "line", { marks: marks("+++++-") });
    expect(store.dailyStreak("2026-12-27", previousDay)).toBe(3);
    expect(store.bestStreak(previousDay)).toBe(3);
    // Rejoué plus tard : il ne compte pas.
    store.saveMini(DAY, "odd", { marks: marks("+++++"), late: true });
    expect(store.dailyStreak("2026-12-27", previousDay)).toBe(3);
  });
  it("un jeu compte pour le jour où il est fini, même sur deux appareils", () => {
    store.saveMini(DAY, "odd", { marks: marks("+-") });
    store.saveMini(DAY, "odd", { marks: marks("+-+++"), late: true });
    expect(store.playedOn(store.getState(), DAY)).toBe(false);
    // Fini le jour même ici, rejoué mieux plus tard ailleurs : le jour reste joué, dans les deux sens.
    const a = store.blank();
    const b = store.blank();
    a.minis[DAY] = { odd: { marks: marks("+-+++") } };
    b.minis[DAY] = { odd: { marks: marks("+++++"), late: true } };
    expect(store.playedOn(store.mergeMaps(structuredClone(a), structuredClone(b)), DAY)).toBe(true);
    expect(store.playedOn(store.mergeMaps(structuredClone(b), structuredClone(a)), DAY)).toBe(true);
    // Commencé ici, fini plus tard ailleurs : il ne compte pas.
    a.minis[DAY] = { odd: { marks: marks("+") } };
    expect(store.playedOn(store.mergeMaps(structuredClone(a), structuredClone(b)), DAY)).toBe(false);
  });
  it("les séries d'avant les éditions restent ce qu'elles étaient : un jeu commencé suffisait", () => {
    store.saveMini("2026-12-22", "odd", { marks: marks("+") });
    store.saveMini("2026-12-23", "line", { marks: marks("+") });
    expect(store.dailyStreak("2026-12-23", previousDay)).toBe(2);
  });
  it("à résultat égal, garde celui qui a les réponses données", () => {
    const a = store.blank();
    const b = store.blank();
    a.minis[DAY] = { odd: { marks: marks("+-+++") } };
    b.minis[DAY] = { odd: { marks: marks("+-+++"), picks: [0, 1, 2, 3, 0] } };
    expect(store.mergeMaps(structuredClone(a), structuredClone(b)).minis[DAY].odd?.picks).toHaveLength(5);
    expect(store.mergeMaps(structuredClone(b), structuredClone(a)).minis[DAY].odd?.picks).toHaveLength(5);
  });
  it("garde le meilleur résultat d'un jeu rejoué, jamais un moins avancé", () => {
    const got = () => store.getState().minis[DAY].title?.marks.join("");
    store.saveMini(DAY, "title", { marks: marks("++-++") });
    store.saveMini(DAY, "title", { marks: marks("+") });
    expect(got()).toBe(marks("++-++").join(""));
    store.saveMini(DAY, "title", { marks: marks("+--++"), late: true });
    expect(got()).toBe(marks("++-++").join(""));
    store.saveMini(DAY, "title", { marks: marks("+++++"), late: true });
    expect(got()).toBe(marks("+++++").join(""));
    expect(store.getState().minis[DAY].title?.late).toBeUndefined();
  });
  it("réunit deux appareils : le plus avancé des deux, puis le meilleur, et le meilleur record", () => {
    const a = store.blank();
    const b = store.blank();
    a.minis[DAY] = { odd: { marks: marks("+") }, title: { marks: marks("++++-") } };
    b.minis[DAY] = { odd: { marks: marks("-++") }, line: { marks: marks("+") }, title: { marks: marks("+----") } };
    a.arcade = { odd: 4 };
    b.arcade = { odd: 9, artist: 2 };
    const merged = store.mergeMaps(a, b);
    expect(merged.minis[DAY].odd?.marks).toHaveLength(3);
    expect(merged.minis[DAY].line?.marks).toHaveLength(1);
    expect(merged.minis[DAY].title?.marks).toEqual(marks("++++-"));
    expect(merged.arcade).toEqual({ odd: 9, artist: 2 });
  });
});
