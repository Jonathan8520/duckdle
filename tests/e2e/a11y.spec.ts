// Accessibilité : aucune violation grave relevée par axe sur les écrans principaux, en clair et en sombre.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, open, saved, ADDRESS, CHOICES, DONE, TODAY, YESTERDAY } from "./fixtures";

async function check(page: Page, step = ""): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${step} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
}

for (const hash of ["#/", "#/editions", "#/atelier", "#/moi", "#/aide"]) {
  test(`axe : ${hash}`, async ({ page }) => {
    await open(page, hash);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    await check(page);
  });
}

for (const id of ["odd", "line", "title", "artist"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`axe : ${ADDRESS[id]}, avant et après la réponse (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await open(page, `#/${ADDRESS[id]}`);
      await expect(page.locator(CHOICES[id]).first()).toBeEnabled();
      await page.waitForTimeout(500);
      await check(page, "avant");
      await page.locator(CHOICES[id]).first().click();
      await page.waitForTimeout(700);
      await check(page, "après");
    });
  }
}

for (const theme of ["light", "dark"] as const) {
  test(`axe : édition finie, accueil et résultats (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const done = Object.fromEntries(Object.entries(DONE).map(([id, result]) => [id, { ...result, picks: result.marks.map(() => 0) }]));
    await saved(page, { minis: { [TODAY]: done, [YESTERDAY]: done }, artists: { CB: { seen: 8, right: 7 }, RSc: { seen: 8, right: 1 } } });
    for (const hash of ["#/", "#/intrus", "#/dessinateur", "#/moi", "#/editions"]) {
      await open(page, hash);
      await page.waitForTimeout(700);
      await check(page, hash);
    }
  });
}
