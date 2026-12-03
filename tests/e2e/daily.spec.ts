// Le défi du jour : une seule tentative, le résultat sur l'accueil, les défis passés rejouables.
import { test, expect, open, playAll, DAILY_NUMBER, YESTERDAY } from "./fixtures";

test("le défi du jour se joue une fois", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "Jouer le défi" }).click();
  await expect(page.locator(".cover .kicker")).toContainText(`n°${DAILY_NUMBER}`);
  await playAll(page);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.getByRole("button", { name: "Partager mon résultat" })).toBeVisible();
  // L'accueil montre le résultat au lieu du bouton de jeu.
  await open(page);
  await expect(page.getByRole("link", { name: "Voir mon résultat" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Jouer le défi" })).toHaveCount(0);
  // Revenir au défi montre le résultat, sans rejouer.
  await page.getByRole("link", { name: "Voir mon résultat" }).click();
  await expect(page.locator(".recap li")).toHaveCount(8);
  await expect(page.locator(".go button")).toHaveCount(0);
  // La liste des défis le marque comme joué, avec ses cases.
  await open(page, "#/defis");
  const today = page.locator(".row.today");
  await expect(today).toContainText("pts");
  await expect(today.locator(".mark")).toHaveCount(8);
});

test("un défi passé se rejoue depuis la liste", async ({ page }) => {
  await open(page, "#/defis");
  await page.locator(`a[href="#/jour/${YESTERDAY}"]`).click();
  await expect(page.getByText("Prêt ?")).toBeVisible();
  await playAll(page);
  await expect(page).toHaveURL(/#\/fin$/);
  await open(page, "#/defis");
  await expect(page.locator(`a[href="#/jour/${YESTERDAY}"]`)).toContainText("pts");
});

test("un défi à venir n'est pas encore ouvert", async ({ page }) => {
  await open(page, "#/jour/2099-01-01");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".go button")).toHaveCount(0);
});
