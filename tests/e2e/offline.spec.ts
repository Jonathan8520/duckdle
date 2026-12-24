// Hors ligne : le service worker s'installe dès la première visite, quelle que soit la langue,
// et garde de quoi rouvrir l'appli sans réseau, édition du jour comprise. Les planches viennent
// d'Inducks : sans réseau, le jeu propose de réessayer au lieu de rester bloqué.
import { test, expect, TODAY } from "./fixtures";

test("une fois ouverte en ligne, l'appli se rouvre sans réseau, en anglais aussi", async ({ page, context, errors }) => {
  await page.goto("./?offline&sw&lang=en#/");
  await expect(page.locator("[data-game]").first()).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15_000 });

  // Il garde l'édition de la vraie date dès l'installation ; celle d'un jour d'essai, à la deuxième ouverture.
  if (TODAY !== new Date().toLocaleDateString("sv")) {
    await page.reload();
    await expect(page.locator("[data-game]").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
  }

  await context.setOffline(true);
  // Les planches factices ne sont plus servies : comme en vrai, Inducks est injoignable.
  await page.unroute(/^https:\/\/inducks\.org\//);
  await page.route(/^https:\/\/inducks\.org\//, (route) => route.abort("internetdisconnected"));
  const before = errors.length;
  await page.reload();
  await expect(page.locator("[data-game]").first()).toBeVisible();
  await page.goto("./?offline&sw&lang=en#/dessinateur");
  // L'édition est là (la règle du jeu s'affiche) ; ce sont les planches qui manquent.
  await expect(page.getByText("One page, four names.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20_000 });
  // Sans réseau, seules les requêtes refusées sont relevées (titres traduits, planches).
  await page.close();
  const offline = errors.splice(before).filter((error) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(error));
  expect(offline).toEqual([]);
});
