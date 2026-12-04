// Hors ligne : le service worker s'installe dès la première visite, quelle que soit la langue,
// et garde de quoi rouvrir l'appli et jouer le défi du jour sans réseau.
import { test, expect } from "./fixtures";

test("une fois ouverte en ligne, l'appli se rouvre et se joue sans réseau, en anglais aussi", async ({ page, context, errors }) => {
  await page.goto("./?offline&sw&lang=en#/");
  await expect(page.locator(".daily")).toBeVisible();
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15_000 });

  await context.setOffline(true);
  const before = errors.length;
  await page.reload();
  await expect(page.locator(".daily .issue")).toBeVisible();
  await page.goto("./?offline&sw&lang=en#/jour");
  await expect(page.locator(".go button")).toBeEnabled({ timeout: 20_000 });
  // Sans réseau, seules les requêtes refusées sont relevées (titres traduits, planches).
  await page.close();
  const offline = errors.splice(before).filter((error) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(error));
  expect(offline).toEqual([]);
});
