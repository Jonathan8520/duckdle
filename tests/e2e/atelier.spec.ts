// L'atelier : chercher un dessinateur, changer de mode, ouvrir ses planches.
import { test, expect, open } from "./fixtures";

test("chercher, changer de mode et feuilleter", async ({ page }) => {
  await open(page, "#/atelier/debutant");
  const artists = page.locator(".artist:not(.ghost)");
  await expect(artists.first()).toBeVisible();
  const total = await artists.count();
  expect(total).toBeGreaterThan(5);
  await page.getByRole("searchbox").fill("barks");
  await expect(artists).toHaveCount(1);
  await expect(artists.first()).toContainText("Carl Barks");
  await page.getByRole("searchbox").fill("personne de ce nom");
  await expect(page.locator(".none")).toContainText("Personne");
  await page.getByRole("button", { name: "Effacer" }).click();
  await expect(artists).toHaveCount(total);
  // Une planche s'ouvre en grand ; les flèches du clavier passent à la suivante.
  await artists.first().locator(".page-thumb").first().click();
  const viewer = page.locator("dialog.lightbox");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(".count")).toHaveText(/^1 \/ \d+$/);
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator(".count")).toHaveText(/^2 \/ \d+$/);
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  // Autre mode : l'adresse suit.
  await page.locator(".picker").click();
  await page.getByRole("dialog").getByRole("button", { name: /Canards/ }).click();
  await expect(page).toHaveURL(/#\/atelier\/canards$/);
  await expect(page.locator(".picked-name")).toHaveText("Canards");
});
