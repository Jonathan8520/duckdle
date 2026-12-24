// Langue et apparence : choisies une fois, gardées au rechargement.
import { test, expect, open } from "./fixtures";

test("changer de langue traduit l'appli et reste au rechargement", async ({ page }) => {
  await page.goto("./?offline#/moi");
  await page.getByRole("button", { name: /Langue/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /English/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Me");
  await expect(page).toHaveTitle(/Duckdle/);
  const title = await page.title();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Me");
  expect(await page.title()).toBe(title);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
});

for (const lang of ["en", "it", "de", "es", "pt", "nl", "da", "nb", "sv", "fi"]) {
  test(`l'appli s'affiche en ${lang} sans clé brute`, async ({ page }) => {
    for (const hash of ["#/", "#/moi", "#/aide", "#/titre"]) {
      await open(page, hash, lang);
      await expect(page.locator("h1")).toBeVisible();
      const text = await page.locator("body").innerText();
      expect(text).not.toMatch(/\b[a-z]+\.[a-z_]+(\.[a-z_]+)?\b(?![a-z])/);
    }
  });
}

test("l'apparence sombre s'applique et se garde", async ({ page }) => {
  await open(page, "#/moi");
  await page.getByRole("radio", { name: "Sombre" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Auto" }).check();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});

test("sauvegarder sa progression : créer un compte d'abord, et les erreurs s'expliquent", async ({ page }) => {
  await page.route("**/auth/v1/settings", (route) => route.fulfill({ json: { external: { email: true }, mailer_autoconfirm: true, disable_signup: false }, headers: { "access-control-allow-origin": "*" } }));
  await page.goto("./?lang=fr#/moi");
  await expect(page.getByRole("heading", { name: "Sauvegarder ma progression" })).toBeVisible();
  await expect(page.locator("form button[type=submit]").first()).toHaveText("Créer un compte");
  await page.getByLabel("Pseudo").fill("a b");
  await page.getByLabel("Mot de passe").fill("secret");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Ce pseudo n'est pas valable")).toBeVisible();
  await page.getByLabel("Pseudo").fill("riri");
  await page.getByLabel("Mot de passe").fill("abc");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page.getByText("Mot de passe trop court : 6 caractères minimum.")).toBeVisible();
});
