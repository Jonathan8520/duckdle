// Outils communs : jour fixé, planches factices, erreurs de console relevées.
import { test as base, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const daily = JSON.parse(readFileSync(new URL("../../public/data/daily.json", import.meta.url), "utf8")) as {
  launch: string;
  days: Record<string, { mode: string; rounds: string[] }>;
};
const days = Object.keys(daily.days).sort();

// Un jour du calendrier publié, avec des éditions à quatre jeux avant lui. Il avance avec le
// calendrier : TEST_DAY=2027-01-10 pour vérifier que les tests ne tiennent pas à un jour précis.
export const TODAY = process.env.TEST_DAY ?? days[days.length - 3];
export const YESTERDAY = days[days.indexOf(TODAY) - 1];
// Un jour d'avant les éditions : seulement le grand défi.
export const OLD_DAY = "2026-12-20";
export const DAILY_NUMBER = Math.round((Date.parse(TODAY) - Date.parse(daily.launch)) / 86_400_000) + 1;

// Une planche factice à la taille de celles d'Inducks (277 × 400), dessinée en SVG.
const PAGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="277" height="400" viewBox="0 0 277 400">
<rect width="277" height="400" fill="#fffdf6"/>
<g fill="#f6d35b" stroke="#16130e" stroke-width="3">
<rect x="12" y="12" width="253" height="120"/><rect x="12" y="142" width="120" height="120"/>
<rect x="142" y="142" width="123" height="120"/><rect x="12" y="272" width="253" height="116"/>
</g><circle cx="80" cy="70" r="30" fill="#1f4e8c"/><circle cx="200" cy="330" r="34" fill="#b3372b"/></svg>`;

async function prepare(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route(/^https:\/\/inducks\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: PAGE_SVG }));
  // Rien d'autre ne sort du site pendant les tests.
  await page.route(/^https:\/\/(?!inducks\.org)[^/]+\//, (route) => (route.request().url().startsWith("http://localhost") ? route.continue() : route.abort()));
  await page.clock.install({ time: new Date(`${TODAY}T10:00:00`) });
  return errors;
}

// Préparé pour chaque test, qu'il demande `errors` ou non.
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors = await prepare(page);
      await use(errors);
      expect(errors, "erreurs dans la console").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

// Ouvre une adresse du site, hors ligne, dans une langue donnée.
export async function open(page: Page, hash = "#/", lang = "fr"): Promise<void> {
  // Sans attendre les images : certains tests les retiennent exprès.
  await page.goto(`./?offline&lang=${lang}${hash}`, { waitUntil: "domcontentloaded" });
}

// Lance la partie depuis l'écran d'accueil de la partie.
export async function start(page: Page): Promise<void> {
  const go = page.locator(".go button");
  await expect(go).toBeEnabled({ timeout: 20_000 });
  await go.click();
}

// Répond à une case (le dessinateur n° k parmi ceux encore proposés), puis passe à la suite.
export async function answer(page: Page, k = 0): Promise<void> {
  const tiles = page.locator(".tile:not(:disabled)");
  await expect(tiles.first()).toBeVisible({ timeout: 20_000 });
  const count = await tiles.count();
  await tiles.nth(k % count).click();
  await page.locator(".next button").click();
}

export async function playAll(page: Page, rounds = 8): Promise<void> {
  await start(page);
  for (let i = 0; i < rounds; i++) await answer(page, i);
}

// Les cases des quatre jeux sur l'accueil, et leur bouton.
export const panel = (page: Page, id: "odd" | "line" | "title" | "daily") => page.locator(`[data-game="${id}"]`);

// Joue un petit jeu jusqu'au bout, au hasard.
export async function playMini(page: Page, choice: string, rounds: number): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await page.locator(choice).nth(i % 2).click();
    await page.locator("footer button").click();
  }
}
