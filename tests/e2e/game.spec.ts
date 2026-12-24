// Une partie libre de bout en bout, l'abandon, l'entraînement et la révision.
import { test, expect, open, start, answer, playAll } from "./fixtures";

test("une partie complète se termine sur le résultat et compte dans les stats", async ({ page }) => {
  await open(page, "#/jouer/debutant");
  await expect(page.getByText("Prêt ?")).toBeVisible();
  await start(page);
  // Le chrono tourne et les neuf dessinateurs sont proposés.
  await expect(page.getByRole("progressbar")).toBeVisible();
  await expect(page.locator(".tile")).toHaveCount(9);
  await answer(page, 0);
  // Un dessinateur déjà réponse d'une case porte son numéro.
  await expect(page.locator(".tile .seal")).toHaveCount(1);
  for (let i = 1; i < 8; i++) await answer(page, i);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.locator(".score")).toBeVisible();
  await expect(page.locator(".recap li")).toHaveCount(8);
  await expect(page.getByRole("link", { name: "Rejouer" })).toBeVisible();
  // Une planche du récapitulatif s'ouvre en grand.
  await page.locator(".recap li").first().locator("button").first().click();
  await expect(page.locator("dialog.lightbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.lightbox")).toBeHidden();
  await open(page, "#/stats");
  await expect(page.locator(".figures").first()).toContainText("1");
  await expect(page.locator(".mode-name", { hasText: "Débutant" })).toBeVisible();
});

test("le clavier joue : chiffres pour répondre, Entrée pour continuer", async ({ page, isMobile }) => {
  test.skip(isMobile, "clavier physique");
  await open(page, "#/jouer/debutant");
  await start(page);
  await expect(page.locator(".tile:not(:disabled)").first()).toBeVisible();
  await page.keyboard.press("Digit3");
  await expect(page.locator(".next button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".steps li").nth(1)).toHaveClass(/now/);
});

test("quitter une partie demande confirmation", async ({ page }) => {
  await open(page, "#/");
  await page.goto("./?offline&lang=fr#/jouer/debutant");
  await start(page);
  await answer(page, 0);
  await page.getByRole("button", { name: "Quitter la partie" }).click();
  const dialog = page.getByRole("dialog", { name: "Quitter la partie ?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Continuer" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".tile").first()).toBeVisible();
  // Le bouton retour du navigateur pose la même question.
  await page.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Quitter", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Édition/ })).toBeVisible();
});

test("l'entraînement se joue sans chrono ni points", async ({ page }) => {
  await open(page, "#/entrainement/debutant");
  await expect(page.getByText("sans chrono")).toBeVisible();
  await start(page);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await answer(page, 0);
  for (let i = 1; i < 8; i++) await answer(page, i);
  await expect(page.getByRole("link", { name: "Jouer avec le chrono" })).toBeVisible();
});

test("la révision attend quelques parties", async ({ page }) => {
  await open(page, "#/revision/debutant");
  await expect(page.getByRole("heading", { name: "Révision" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Jouer ce mode" })).toHaveAttribute("href", "#/jouer/debutant");
});

test("deux parties suffisent à ouvrir la révision", async ({ page }) => {
  for (let k = 0; k < 2; k++) {
    await open(page, "#/jouer/debutant");
    await playAll(page);
    await expect(page).toHaveURL(/#\/fin$/);
  }
  await open(page, "#/revision/debutant");
  await expect(page.getByText("Prêt ?")).toBeVisible();
});

test("un lien de défi abîmé s'explique", async ({ page }) => {
  await open(page, "#/defi/nimportequoi");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Retour à l'accueil" })).toBeVisible();
});
