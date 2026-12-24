// Accessibilité : aucune violation grave relevée par axe sur les écrans principaux.
import AxeBuilder from "@axe-core/playwright";
import { test, expect, open, start } from "./fixtures";

for (const hash of ["#/", "#/defis", "#/atelier", "#/stats", "#/profil", "#/aide"]) {
  test(`axe : ${hash}`, async ({ page }) => {
    await open(page, hash);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}

for (const hash of ["#/intrus", "#/frise", "#/titre"]) {
  test(`axe : ${hash}, avant et après la réponse`, async ({ page }) => {
    await open(page, hash);
    for (const step of ["avant", "après"]) {
      if (step === "après") await page.locator(".page:not(.answered), .slot, .option").first().click();
      await page.waitForTimeout(700);
      const result = await new AxeBuilder({ page }).analyze();
      const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${step} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`axe : partie en cours (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await open(page, "#/jouer/debutant");
    await start(page);
    await expect(page.locator(".tile:not(:disabled)").first()).toBeVisible();
    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}
