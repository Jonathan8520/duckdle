// Le bouton retour (navigateur, Android) ferme d'abord ce qui est ouvert, puis revient où l'on était.
import { test, expect, open, panel, play } from "./fixtures";

test("retour ferme la planche en grand, en partie comme sur le résultat", async ({ page }) => {
  await open(page);
  await panel(page, "artist").click();
  await page.locator(".option:not(:disabled)").first().click();
  const lightbox = page.locator("dialog.lightbox");
  await page.getByRole("button", { name: "Voir la planche en grand" }).click();
  await expect(lightbox).toBeVisible();
  await page.goBack();
  await expect(lightbox).toBeHidden();
  await expect(page).toHaveURL(/#\/dessinateur$/);
  await page.locator("footer button").click();
  await play(page, "artist", 4);
  await page.locator(".recap button").first().click();
  await expect(lightbox).toBeVisible();
  await page.goBack();
  await expect(lightbox).toBeHidden();
  await expect(page.locator(".recap > ol > li")).toHaveCount(5);
});

test("retour quitte un jeu du jour sans rien demander : il se reprendra", async ({ page }) => {
  await open(page);
  await panel(page, "title").click();
  await play(page, "title", 2);
  await page.goBack();
  await expect(page.locator(".board")).toBeVisible();
  await expect(panel(page, "title").locator(".mark:not(.none)")).toHaveCount(2);
  await panel(page, "title").click();
  await play(page, "title", 3);
  await expect(page.locator(".end")).toBeVisible();
});

test("revenir d'un jeu retrouve la position sur l'accueil", async ({ page, isMobile }) => {
  test.skip(!isMobile, "l'accueil tient sur un grand écran");
  await open(page);
  await page.locator('a[href="#/titre/sans-fin"]').scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await page.locator('a[href="#/titre/sans-fin"]').click();
  await expect(page.locator(".mini")).toBeVisible();
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("retour referme le choix de la langue sans quitter l'accueil", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /Langue/ }).last().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#\/$/);
});
