// L'édition du jour : les trois petits jeux se jouent, impriment leur encre, se reprennent, et
// les parties sans fin s'arrêtent au bout de trois vies.
import { test, expect, open, panel, playMini, YESTERDAY } from "./fixtures";

test("les trois petits jeux impriment chacun leur encre", async ({ page }) => {
  await open(page, "#/intrus");
  await playMini(page, ".page:not(.answered)", 5);
  await expect(page.getByRole("heading", { name: "Encre jaune" })).toBeVisible();
  // La suite se propose toute seule.
  await page.getByRole("link", { name: "Avant, après" }).click();
  await playMini(page, ".slot", 6);
  await expect(page.getByRole("heading", { name: "Encre cyan" })).toBeVisible();
  await page.getByRole("link", { name: "Le bon titre" }).click();
  await playMini(page, ".option:not(:disabled)", 5);
  await expect(page.getByRole("heading", { name: "Encre magenta" })).toBeVisible();
  await open(page);
  for (const id of ["odd", "line", "title"] as const) await expect(panel(page, id)).toContainText("Revoir");
  await expect(panel(page, "daily")).toContainText("Jouer");
  await expect(page.locator(".sheet .marks .on")).toHaveCount(3);
});

test("la bonne réponse se dit bonne, la mauvaise montre la vraie", async ({ page }) => {
  await open(page, "#/intrus");
  await page.locator(".page").first().click();
  await expect(page.locator(".page.stranger")).toHaveCount(1);
  await expect(page.locator(".explain")).toContainText("L'intrus est de");
  await open(page, "#/titre");
  await page.locator(".option").first().click();
  await expect(page.locator(".option.right")).toHaveCount(1);
  await open(page, "#/frise");
  await page.locator(".slot").first().click();
  // La planche rejoint sa vraie place : la frise reste rangée.
  const years = (await page.locator(".tag").allInnerTexts()).map(Number);
  expect(years).toEqual([...years].sort((a, b) => a - b));
});

test("un petit jeu quitté se reprend à la manche suivante", async ({ page }) => {
  await open(page, "#/frise");
  await playMini(page, ".slot", 2);
  await page.reload();
  await expect(page.locator("header .mark:not(.none)")).toHaveCount(2);
  await expect(page.locator(".strip .done")).toHaveCount(3);
});

test("la planche se glisse jusqu'à sa place", async ({ page, isMobile }) => {
  test.skip(isMobile, "à la souris");
  await open(page, "#/frise");
  const card = await page.locator(".card").boundingBox();
  const slot = await page.locator(".slot").last().boundingBox();
  await page.mouse.move(card!.x + card!.width / 2, card!.y + card!.height / 2);
  await page.mouse.down();
  await page.mouse.move(slot!.x + slot!.width / 2, slot!.y + slot!.height / 2, { steps: 8 });
  await expect(page.locator(".slot.over")).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator(".strip .done")).toHaveCount(2);
});

test("sans fin : trois erreurs et c'est fini, le record reste", async ({ page }) => {
  await open(page, "#/titre/sans-fin");
  await expect(page.locator(".option").first()).toBeVisible();
  for (let i = 0; i < 60 && (await page.locator(".mini").count()); i++) {
    await page.locator(".option:not(:disabled)").first().click();
    await page.locator("footer button").click();
  }
  await expect(page.getByRole("button", { name: "Rejouer" })).toBeVisible();
  await page.getByRole("button", { name: "Rejouer" }).click();
  await expect(page.locator(".lives .full")).toHaveCount(3);
});

test("une édition passée se joue, sans compter pour la série", async ({ page }) => {
  await open(page, "#/defis");
  await page.locator(`a[href="#/edition/${YESTERDAY}"]`).click();
  await panel(page, "odd").click();
  await expect(page).toHaveURL(new RegExp(`#/intrus/${YESTERDAY}$`));
  await playMini(page, ".page:not(.answered)", 5);
  await open(page, "#/defis");
  await expect(page.locator(`a[href="#/edition/${YESTERDAY}"] .inks .on`)).toHaveCount(1);
  await open(page);
  await expect(page.getByText("Joue à un des jeux du jour")).toBeVisible();
});

test("Inducks en panne : les planches viennent du premier secours", async ({ page, errors }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="277" height="400"><rect width="277" height="400" fill="#f6d35b"/></svg>`;
  await page.route(/^https:\/\/inducks\.org\//, (route) => route.abort());
  await page.route(/^https:\/\/duckdatabase\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg }));
  await open(page, "#/intrus");
  await expect(page.locator(".page .comic.ready")).toHaveCount(4, { timeout: 20_000 });
  const others = errors.filter((text) => !text.includes("Failed to load resource"));
  errors.length = 0;
  errors.push(...others);
});
