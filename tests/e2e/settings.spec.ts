// Langue et apparence : choisies une fois, gardées au rechargement.
import { test, expect, open } from "./fixtures";

test("changer de langue traduit l'appli et reste au rechargement", async ({ page }) => {
  await page.goto("./?offline#/profil");
  await page.getByRole("button", { name: /Langue/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /English/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  await expect(page).toHaveTitle(/Duckdle/);
  const title = await page.title();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");
  expect(await page.title()).toBe(title);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
});

for (const lang of ["en", "it", "de", "es", "pt", "nl", "da", "nb", "sv", "fi"]) {
  test(`l'accueil s'affiche en ${lang} sans clé brute`, async ({ page }) => {
    await open(page, "#/", lang);
    await expect(page.locator("[data-game]")).toHaveCount(4);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/\b[a-z]+\.[a-z_]+(\.[a-z_]+)?\b(?![a-z])/);
  });
}

test("l'apparence sombre s'applique et se garde", async ({ page }) => {
  await open(page, "#/profil");
  await page.getByRole("radio", { name: "Sombre" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Auto" }).check();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});
