// L'appli se parcourt : accueil, onglets, retour, et aucun écran ne déborde en largeur.
import { test, expect, open, panel, DAILY_NUMBER } from "./fixtures";

const HOME = { level: 1, name: /Édition/ } as const;

test("l'accueil montre l'édition du jour et les modes", async ({ page, errors }) => {
  await open(page);
  await expect(page.getByRole("heading", HOME)).toContainText(String(DAILY_NUMBER));
  await expect(page.locator("[data-game]")).toHaveCount(4);
  await expect(panel(page, "daily")).toHaveAttribute("href", "#/jour");
  await expect(panel(page, "odd")).toHaveAttribute("href", "#/intrus");
  await expect(page.getByRole("link", { name: /InducksButBetter/ })).toHaveAttribute("href", "https://inducksbutbetter-demo.pages.dev");
  await expect(page.getByRole("heading", { name: "Qui a dessiné ?" })).toBeVisible();
  await expect(page.locator(".shelf li").first()).toBeVisible();
  // Les rayons changent la liste des modes. Un pays porte son seul nom, sans préfixe répété.
  await page.getByRole("tab", { name: "Par pays" }).click();
  await expect(page.getByRole("tab", { name: "Par pays" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".shelf .name").first()).toHaveText("Italie");
  await expect(page.locator(".shelf")).not.toContainText("Dessinateurs :");
  // Un seul kiosque : celui du pays de la langue.
  await page.getByRole("tab", { name: "Publications" }).click();
  await expect(page.locator(".shelf .name")).toHaveText(["Kiosque : France", "Les histoires Egmont"]);
  expect(errors).toEqual([]);
});

test("Comment jouer se referme, d'où qu'on y arrive", async ({ page }) => {
  await open(page, "#/profil");
  await page.getByRole("link", { name: "Comment jouer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Comment jouer");
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profil");
  // Ouverte directement par son adresse, elle ramène au profil.
  await open(page, "#/aide");
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profil");
});

test("un mode retiré le dit, sans proposer de réessayer", async ({ page }) => {
  await open(page, "#/jouer/francais");
  await expect(page.getByText("Ce mode n'est plus proposé, ou l'adresse est incomplète.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0);
  await page.getByRole("link", { name: "Retour à l'accueil" }).click();
  await expect(page.getByRole("heading", HOME)).toBeVisible();
});

test("chaque onglet ouvre son écran, et le retour revient", async ({ page, isMobile }) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Menu" });
  const screens: [string, RegExp][] = [
    ["Éditions", /Éditions précédentes/],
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
  await expect(page.getByRole("heading", HOME)).toBeVisible();
});

for (const hash of ["#/", "#/defis", "#/atelier", "#/stats", "#/profil", "#/aide", "#/jouer/debutant", "#/intrus", "#/frise", "#/titre"]) {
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
  await expect(page.getByRole("heading", HOME)).toBeVisible();
});
