// Outils communs : jour fixé, planches factices, erreurs de console relevées.
import { test as base, expect, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import type { Edition, GameId } from "../../src/lib/minis";

const EDITIONS = new URL("../../public/data/edition/", import.meta.url);
const days = readdirSync(EDITIONS).map((file) => file.slice(0, 10)).sort();

// Un jour du calendrier publié, avec des éditions avant lui. Il avance avec le calendrier :
// TEST_DAY=2027-01-10 pour vérifier que les tests ne tiennent pas à un jour précis.
export const TODAY = process.env.TEST_DAY ?? days[days.length - 3];
export const YESTERDAY = days[days.indexOf(TODAY) - 1];
export const FIRST_DAY = days[0];
export const editionOf = (day: string) => JSON.parse(readFileSync(new URL(`${day}.json`, EDITIONS), "utf8")) as Edition;
export const numberOf = (day: string) => days.indexOf(day) + 1;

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

// Les cases des quatre jeux sur l'accueil, et leur bouton.
export const panel = (page: Page, id: GameId) => page.locator(`[data-game="${id}"]`);

// De quoi répondre à chaque jeu, et son nombre de manches.
export const CHOICES = { odd: ".page:not(.answered)", line: ".slot", title: ".option:not(:disabled)", artist: ".option:not(:disabled)" } as const;
export const ADDRESS = { odd: "intrus", line: "frise", title: "titre", artist: "dessinateur" } as const;
const ROUNDS = { odd: 5, line: 6, title: 5, artist: 5 } as const;

// Joue un jeu, jusqu'au bout si rien n'est dit, en répondant un peu n'importe quoi.
export async function play(page: Page, id: GameId, rounds: number = ROUNDS[id]): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await page.locator(CHOICES[id]).nth(i % 2).click();
    await page.locator("footer button").click();
  }
}

// Pose une progression sur l'appareil avant que l'appli s'ouvre.
export async function saved(page: Page, state: object): Promise<void> {
  const full = { v: 1, modes: {}, artists: {}, daily: {}, archives: {}, seen: [], minis: {}, arcade: {}, ...state };
  await page.addInitScript((value) => localStorage.getItem("coup-de-patte:v1") ?? localStorage.setItem("coup-de-patte:v1", value), JSON.stringify(full));
}
export const GOOD = ["ok", "ok", "ok", "ok", "ok"];
export const DONE = { odd: { marks: GOOD }, line: { marks: [...GOOD, "ko"] }, title: { marks: GOOD }, artist: { marks: GOOD } };

// Les images refusées exprès laissent des erreurs réseau dans la console : attendues.
export const forgive = (errors: string[]) => errors.splice(0, errors.length, ...errors.filter((text) => !text.includes("Failed to load resource")));
