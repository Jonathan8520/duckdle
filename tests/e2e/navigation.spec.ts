// L'appli se parcourt : accueil, onglets, retour, et aucun écran ne déborde en largeur.
import { test, expect, open, DAILY_NUMBER } from "./fixtures";

test("l'accueil montre le défi du jour et les modes", async ({ page, errors }) => {
  await open(page);
  await expect(page.getByRole("heading", { name: "Défi du jour" })).toBeVisible();
  await expect(page.locator(".daily")).toContainText(String(DAILY_NUMBER));
  await expect(page.getByRole("link", { name: "Jouer le défi" })).toHaveAttribute("href", "#/jour");
  await expect(page.getByRole("heading", { name: "Modes" })).toBeVisible();
  await expect(page.locator(".shelf li").first()).toBeVisible();
  // Les rayons changent la liste des modes.
  await page.getByRole("tab", { name: "Par pays" }).click();
  await expect(page.getByRole("tab", { name: "Par pays" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".shelf li").first()).toContainText("Dessinateurs");
  expect(errors).toEqual([]);
});

test("chaque onglet ouvre son écran, et le retour revient", async ({ page, isMobile }) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Menu" });
  const screens: [string, RegExp][] = [
    ["Défis", /Défis précédents/],
    ["Atelier", /L'atelier/],
    ["Stats", /Mes statistiques/],
  ];
  for (const [label, title] of screens) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  if (isMobile) {
    await nav.getByRole("link", { name: "Profil" }).click();
  } else {
    await page.getByRole("link", { name: /Profil/ }).click();
  }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profil");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Mes statistiques/);
  await page.getByRole("link", { name: "Duckdle, accueil" }).click();
  await expect(page.getByRole("heading", { name: "Défi du jour" })).toBeVisible();
});

for (const hash of ["#/", "#/defis", "#/atelier", "#/stats", "#/profil", "#/aide", "#/jouer/debutant"]) {
  test(`pas de défilement horizontal sur ${hash} (320 px)`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, hash);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("une adresse inconnue ramène à l'accueil", async ({ page }) => {
  await open(page, "#/nulle-part");
  await expect(page.getByRole("heading", { name: "Défi du jour" })).toBeVisible();
});
