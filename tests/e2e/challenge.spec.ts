// Défi entre amis : un lien rejoue exactement les mêmes cases, avec le score à battre.
import { readFileSync } from "node:fs";
import { test, expect, open } from "./fixtures";

const mode = JSON.parse(readFileSync(new URL("../../public/data/mode-debutant.json", import.meta.url), "utf8")) as {
  artists: string[];
  items: [string, string, string, ...unknown[]][];
};

// Huit cases de huit dessinateurs différents, plus un nom en trop, comme une vraie partie.
const rounds: [string, string][] = [];
for (const [id, , artist] of mode.items) {
  if (rounds.length < 8 && !rounds.some(([, a]) => a === artist)) rounds.push([id, artist]);
}
const artists = [...rounds.map(([, a]) => a), mode.artists.find((a) => !rounds.some(([, b]) => b === a))!];

function link(payload: object): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

test("un lien de défi rejoue les mêmes cases et compare au score de l'ami", async ({ page }) => {
  const code = link({ v: 1, m: "debutant", a: artists, r: rounds.map(([id]) => id), s: 740 });
  await open(page, `#/defi/${code}`);
  await expect(page.locator(".cover .kicker")).toContainText("Défi entre amis");
  await expect(page.locator(".cover .target")).toContainText("740");
  const go = page.locator(".go button");
  await expect(go).toHaveText(/Relever le défi/);
  await expect(go).toBeEnabled({ timeout: 20_000 });
  await go.click();
  // Les neuf noms du lien sont proposés ; on trouve chaque case.
  await expect(page.locator(".tile")).toHaveCount(9);
  const people = JSON.parse(readFileSync(new URL("../../public/data/artists.json", import.meta.url), "utf8")) as Record<string, { name: string }>;
  for (const [, artist] of rounds) {
    const tile = page.locator(".tile:not(:disabled)", { hasText: people[artist].name.split(" ").at(-1)! });
    await expect(tile.first()).toBeVisible({ timeout: 20_000 });
    await tile.first().click();
    await expect(page.locator(".answer.good")).toBeVisible();
    await page.locator(".next button").click();
  }
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.getByText(/Défi relevé/)).toBeVisible();
});

test("un lien dont les cases ont disparu le dit", async ({ page }) => {
  await open(page, `#/defi/${link({ v: 1, m: "debutant", a: artists, r: ["X 0-00", ...rounds.slice(1).map(([id]) => id)], s: 100 })}`);
  await expect(page.getByText("Les cases de ce défi ne sont plus disponibles.")).toBeVisible();
});
