// Le grand défi : une seule tentative, le résultat sur l'accueil, les défis passés rejouables.
import { test, expect, open, panel, playAll, DAILY_NUMBER, OLD_DAY } from "./fixtures";

test("le défi du jour se joue une fois", async ({ page }) => {
  await open(page);
  await panel(page, "daily").click();
  await expect(page.locator(".cover .kicker")).toContainText(`n°${DAILY_NUMBER}`);
  await playAll(page);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.getByRole("button", { name: "Partager l'édition" })).toBeVisible();
  // L'accueil montre le résultat au lieu du bouton de jeu.
  await open(page);
  await expect(panel(page, "daily")).toContainText("Revoir");
  await expect(panel(page, "daily").locator(".mark")).toHaveCount(8);
  // Revenir au défi montre le résultat, sans rejouer.
  await panel(page, "daily").click();
  await expect(page.locator(".recap li")).toHaveCount(8);
  await expect(page.locator(".go button")).toHaveCount(0);
  // La liste des éditions montre l'encre noire passée.
  await open(page, "#/defis");
  await expect(page.locator(".row.today .inks .on")).toHaveCount(1);
});

test("un grand défi d'avant les éditions se rejoue depuis la liste", async ({ page }) => {
  await open(page, "#/defis");
  await page.locator(`a[href="#/jour/${OLD_DAY}"]`).click();
  await expect(page.getByText("Prêt ?")).toBeVisible();
  await playAll(page);
  await expect(page).toHaveURL(/#\/fin$/);
  await open(page, "#/defis");
  await expect(page.locator(`a[href="#/jour/${OLD_DAY}"]`)).toContainText("pts");
});

test("un défi à venir n'est pas encore ouvert", async ({ page }) => {
  await open(page, "#/jour/2099-01-01");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".go button")).toHaveCount(0);
});
