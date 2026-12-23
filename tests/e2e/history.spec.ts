// Le bouton retour (navigateur, Android) ferme d'abord ce qui est ouvert, garde la partie
// en cours et retrouve l'endroit où l'on était.
import { test, expect, open, start, answer, playAll } from "./fixtures";

test("retour ferme la fiche d'un mode sans quitter l'accueil", async ({ page }) => {
  await open(page);
  await page.locator(".shelf li button").first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /Édition/ })).toBeVisible();
  // Jouer depuis la fiche, puis revenir : l'accueil, pas la fiche.
  await page.locator(".shelf li button").first().click();
  await sheet.getByRole("link", { name: "Jouer", exact: true }).click();
  await expect(page.getByText("Prêt ?")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: /Édition/ })).toBeVisible();
  await expect(sheet).toBeHidden();
});

test("retour, continuer, retour : la partie est toujours gardée", async ({ page }) => {
  await open(page);
  await page.goto("./?offline&lang=fr#/jouer/debutant");
  await start(page);
  await answer(page, 0);
  const dialog = page.getByRole("dialog", { name: "Quitter la partie ?" });
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Continuer" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#\/jouer\/debutant$/);
    await expect(page.locator(".tile").first()).toBeVisible();
  }
  await page.goBack();
  await dialog.getByRole("button", { name: "Quitter", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Édition/ })).toBeVisible();
});

test("retour ferme la planche en grand, en partie comme sur le résultat", async ({ page }) => {
  await open(page);
  await page.goto("./?offline&lang=fr#/jouer/debutant");
  await start(page);
  await page.locator(".tile").first().click();
  const lightbox = page.locator("dialog.lightbox");
  await page.getByRole("button", { name: "Planche complète" }).click();
  await expect(lightbox).toBeVisible();
  await page.goBack();
  await expect(lightbox).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Quitter la partie ?" })).toBeHidden();
  await expect(page).toHaveURL(/#\/jouer\/debutant$/);
  await page.locator(".next button").click();
  for (let i = 1; i < 8; i++) await answer(page, i);
  await expect(page).toHaveURL(/#\/fin$/);
  await page.locator(".recap li").first().locator("button").first().click();
  await expect(lightbox).toBeVisible();
  await page.goBack();
  await expect(lightbox).toBeHidden();
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.locator(".recap li")).toHaveCount(8);
});

test("revenir d'un mode retrouve le rayon et la position sur l'accueil", async ({ page, isMobile }) => {
  test.skip(!isMobile, "la page d'accueil tient sur un grand écran");
  await open(page);
  await page.getByRole("tab", { name: "Par pays" }).click();
  await page.getByRole("heading", { name: "Qui a dessiné ?" }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await page.locator(".shelf li button").first().click();
  await page.getByRole("dialog").getByRole("link", { name: "Jouer", exact: true }).click();
  await expect(page.getByText("Prêt ?")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("tab", { name: "Par pays" })).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});

test("le résultat d'une partie se partage sans clé brute", async ({ page }) => {
  await open(page, "#/jouer/debutant");
  await playAll(page);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.locator("main")).not.toContainText(/\b(end|game|share)\.[a-z_]+/);
});
