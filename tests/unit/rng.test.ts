import { describe, expect, it } from "vitest";
import { hashString, mulberry32, pick, rngFrom, shuffle, weightedSample } from "../../src/lib/rng";
import { addDays, dayKey, daysBetween, isDayKey, parseDay, previousDay, secondsUntilMidnight } from "../../src/lib/dates";

// Valeurs de l'ancienne version du site : les liens de défi déjà partagés et les parties
// tirées d'une graine doivent donner exactement les mêmes cases.
describe("rng", () => {
  it("garde les valeurs de l'ancienne version", () => {
    expect(hashString("coup-de-patte")).toBe(2136428714);
    const a = rngFrom("defi/abc");
    expect([a(), a(), a()]).toEqual([0.9637122375424951, 0.9518236266449094, 0.3662167761940509]);
    expect(shuffle([1, 2, 3, 4, 5, 6, 7, 8], rngFrom("jour/2026-12-03"))).toEqual([3, 5, 7, 4, 6, 8, 1, 2]);
    expect(weightedSample(["a", "b", "c", "d", "e", "f"], [1, 2, 3, 4, 5, 6], 4, rngFrom("x"))).toEqual(["e", "d", "b", "f"]);
  });

  it("mélange sans perdre ni doubler", () => {
    const list = Array.from({ length: 50 }, (_, i) => i);
    const out = shuffle(list, mulberry32(42));
    expect(out).toHaveLength(50);
    expect([...out].sort((x, y) => x - y)).toEqual(list);
    expect(list[0]).toBe(0);
    expect(pick(["a"], mulberry32(1))).toBe("a");
  });

  it("tire sans remise selon les poids", () => {
    const codes = ["a", "b", "c", "d", "e"];
    const got = weightedSample(codes, [1, 1, 1, 1, 1000], 3, mulberry32(7));
    expect(new Set(got).size).toBe(3);
    expect(got).toContain("e");
    expect(weightedSample(codes, [1, 1, 1, 1, 1], 10, mulberry32(7))).toHaveLength(5);
  });
});

describe("dates", () => {
  it("compte en jours UTC", () => {
    expect(isDayKey("2026-12-03")).toBe(true);
    expect(isDayKey("2026-12-3")).toBe(false);
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-10-09", "2026-12-03")).toBe(55);
    expect(dayKey(parseDay("2026-06-15"))).toBe("2026-06-15");
    const s = secondsUntilMidnight(new Date(2026, 11, 3, 23, 59, 30));
    expect(s).toBe(30);
  });
});
