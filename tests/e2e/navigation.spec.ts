// L'appli se parcourt : accueil, onglets, retour, et aucun écran ne déborde en largeur.
import { test, expect, open, panel, numberOf, ADDRESS, TODAY, YESTERDAY } from "./fixtures";

const HOME = { level: 1, name: /Édition/ } as const;

test("l'accueil montre l'édition du jour, les parties sans fin et le site voisin", async ({ page, errors }) => {
  await open(page);
  await expect(page.getByRole("heading", HOME)).toHaveText(`Édition n°${numberOf(TODAY)}`);
  await expect(page.locator("[data-game]")).toHaveCount(4);
  for (const id of ["odd", "line", "title", "artist"] as const) {
    await expect(panel(page, id)).toHaveAttribute("href", `#/${ADDRESS[id]}`);
    await expect(page.locator(`.endless a[href="#/${ADDRESS[id]}/sans-fin"]`)).toBeVisible();
  }
  // L'autre site s'ouvre dans la langue du joueur, ou en anglais s'il ne la parle pas.
  const other = page.getByRole("link", { name: "InducksButBetter" });
  await expect(other).toHaveAttribute("href", /^https:\/\/inducksbutbetter-demo\.pages\.dev\/\?lang=fr$/);
  await open(page, "#/", "fi");
  await expect(other).toHaveAttribute("href", /\?lang=en$/);
  expect(errors).toEqual([]);
});

test("les anciennes adresses mènent au bon endroit", async ({ page }) => {
  await open(page, `#/jour/${YESTERDAY}`);
  await expect(page.locator(".mini h1")).toHaveText("Qui a dessiné ?");
  await open(page, "#/defis");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Éditions précédentes");
  for (const old of ["#/stats", "#/profil"]) {
    await open(page, old);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moi");
  }
  for (const old of ["#/jouer/debutant", "#/entrainement/it", "#/revision/it", "#/defi/eyJ2IjoxfQ"]) {
    await open(page, old);
    await expect(page.getByRole("heading", HOME)).toBeVisible();
  }
});

test("Comment jouer se referme, d'où qu'on y arrive", async ({ page }) => {
  await open(page, "#/moi");
  await page.getByRole("link", { name: "Comment jouer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Comment jouer");
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moi");
  // Ouverte directement par son adresse, elle ramène à la même page.
  await open(page, "#/aide");
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moi");
});

test("chaque onglet ouvre son écran, et le retour revient", async ({ page, isMobile }) => {
  await open(page);
  const nav = page.getByRole("navigation", { name: "Menu" });
  const screens: [string, RegExp][] = [
    ["Éditions", /Éditions précédentes/],
    ["Atelier", /L'atelier/],
    ["Moi", /^Moi$/],
  ];
  for (const [label, title] of screens) {
    // Sur grand écran, « Moi » est à droite, à côté de la langue.
    await (label === "Moi" && !isMobile ? page.getByRole("banner") : nav).getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/L'atelier/);
  await page.getByRole("link", { name: "Duckdle, accueil" }).click();
  await expect(page.getByRole("heading", HOME)).toBeVisible();
});

for (const hash of ["#/", "#/editions", "#/atelier", "#/moi", "#/aide", "#/intrus", "#/frise", "#/titre", "#/dessinateur", "#/dessinateur/sans-fin"]) {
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
