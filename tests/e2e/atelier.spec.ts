// L'atelier : chercher un dessinateur, ouvrir ses planches, aller voir sa fiche.
import { test, expect, open } from "./fixtures";

test("chercher un dessinateur et feuilleter ses planches", async ({ page }) => {
  await open(page, "#/atelier");
  const artists = page.locator(".artist:not(.ghost)");
  await expect(artists.first()).toBeVisible();
  const total = await artists.count();
  expect(total).toBeGreaterThan(20);
  await page.getByRole("searchbox").fill("barks");
  await expect(artists).toHaveCount(1);
  await expect(artists.first()).toContainText("Carl Barks");
  await expect(artists.first().getByRole("link")).toHaveAttribute("href", /\/creators\/CB\?lang=fr$/);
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
});

test("la liste continue en descendant", async ({ page }) => {
  await open(page, "#/atelier");
  const artists = page.locator(".artist:not(.ghost)");
  await expect(artists.first()).toBeVisible();
  const before = await artists.count();
  await artists.last().scrollIntoViewIfNeeded();
  await expect.poll(() => artists.count()).toBeGreaterThan(before);
});
