// Hors ligne : le service worker s'installe dès la première visite, quelle que soit la langue,
// et garde de quoi rouvrir l'appli sans réseau. Les cases viennent d'Inducks : sans réseau,
// le défi le dit au lieu de rester bloqué.
import { test, expect } from "./fixtures";

test("une fois ouverte en ligne, l'appli se rouvre sans réseau, en anglais aussi", async ({ page, context, errors }) => {
  await page.goto("./?offline&sw&lang=en#/");
  await expect(page.locator("[data-game]").first()).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15_000 });

  await context.setOffline(true);
  // Les planches factices ne sont plus servies : comme en vrai, Inducks est injoignable.
  await page.unroute(/^https:\/\/inducks\.org\//);
  await page.route(/^https:\/\/inducks\.org\//, (route) => route.abort("internetdisconnected"));
  const before = errors.length;
  await page.reload();
  await expect(page.locator("[data-game]").first()).toBeVisible();
  await page.goto("./?offline&sw&lang=en#/jour");
  await expect(page.getByText("The images won't load.")).toBeVisible({ timeout: 20_000 });
  // Sans réseau, seules les requêtes refusées sont relevées (titres traduits, planches).
  await page.close();
  const offline = errors.splice(before).filter((error) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(error));
  expect(offline).toEqual([]);
});
