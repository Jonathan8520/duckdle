// La progression : ce qui se partage, ce qui se garde, et ce qu'un ancien joueur retrouve.
import { test, expect, open, panel, play, saved, numberOf, DONE, FIRST_DAY, GOOD, TODAY, YESTERDAY } from "./fixtures";

test("l'édition finie se partage avec son adresse, sans clé brute", async ({ page, isMobile }) => {
  test.skip(isMobile, "sur téléphone, c'est la feuille de partage du système");
  await saved(page, { minis: { [TODAY]: DONE } });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => void ((window as any).copied = text) } });
  });
  await open(page);
  await page.getByRole("button", { name: "Partager l'édition" }).click();
  await expect(page.getByText("Copié dans le presse-papiers")).toBeVisible();
  const text = (await page.evaluate(() => (window as any).copied)) as string;
  expect(text).toContain(`Duckdle, édition n°${numberOf(TODAY)}`);
  expect(text).toContain("Avant, après 5/6 🟩🟩🟩🟩🟩🟥");
  expect(text).toContain(`#/edition/${TODAY}`);
});

test("le lien d'une édition mène à celle-là, aujourd'hui comme plus tard", async ({ page }) => {
  await open(page, `#/edition/${YESTERDAY}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Édition n°${numberOf(YESTERDAY)}`);
  await open(page, `#/edition/${TODAY}`);
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Édition n°${numberOf(TODAY)}`);
});

test("un ancien joueur retrouve sa série, et rien de sa progression ne disparaît", async ({ page }) => {
  const old = {
    modes: { it: { played: 3, best: 900, total: 2100, correct: 15, rounds: 24, fast: 4 } },
    artists: { CB: { seen: 6, right: 5 }, RSc: { seen: 8, right: 1 } },
    daily: { [YESTERDAY]: { score: 500, mode: "it", marks: ["fast", "ok", "ko", "time", "ok", "ko", "ko", "ok"] } },
    archives: { "2026-12-01": { score: 700, mode: "it", marks: ["ok"] } },
    seen: ["a"],
  };
  await saved(page, old);
  await open(page, "#/moi");
  await expect(page.locator(".figures")).toContainText("jour de suite");
  await expect(page.locator(".figures")).toContainText("1");
  await expect(page.getByText("Carl Barks")).toBeVisible();
  await open(page, "#/frise");
  await play(page, "line");
  const now = await page.evaluate(() => JSON.parse(localStorage.getItem("coup-de-patte:v1")!));
  expect(now).toMatchObject(old);
  expect(now.minis[TODAY].line.marks).toHaveLength(6);
  await open(page, "#/moi");
  await expect(page.locator(".figures")).toContainText("jours de suite");
});

test("Moi compte les séries, les planches imprimées et les jeux", async ({ page }) => {
  await saved(page, { minis: { [YESTERDAY]: DONE, [TODAY]: { odd: { marks: ["ok", "ko", "ok", "ok", "ok"] } } }, arcade: { title: 12 } });
  await open(page, "#/moi");
  const figures = page.locator(".figures");
  await expect(figures).toContainText("2");
  await expect(figures).toContainText("planche imprimée");
  await expect(page.locator("main")).toContainText("9 sur 10");
  await expect(page.locator("main")).toContainText("Sans fin : 12");
});

test("les éditions précédentes : une ligne par jour, et rien d'autre", async ({ page }) => {
  await saved(page, { minis: { [YESTERDAY]: DONE } });
  await open(page, "#/editions");
  await expect(page.locator(".list li")).toHaveCount(numberOf(TODAY) - 1);
  await expect(page.locator(".list a").first()).toHaveAttribute("href", `#/edition/${YESTERDAY}`);
  await expect(page.locator(".list li").first()).toContainText("4 encres sur 4");
  await page.locator(".list a").first().click();
  await expect(page.locator(".sheet .reveal")).toBeVisible();
  await expect(panel(page, "artist")).toContainText("Revoir");
});

test("le tout premier jour, la page des éditions dit quand revenir", async ({ page }) => {
  await page.clock.setSystemTime(new Date(`${FIRST_DAY}T10:00:00`));
  await open(page, "#/editions");
  await expect(page.getByText("Dès demain, tu la retrouveras ici.")).toBeVisible();
  await expect(page.locator(".list li")).toHaveCount(0);
});

test("un record sans fin se garde même en quittant", async ({ page }) => {
  await saved(page, { arcade: { artist: 0 }, minis: { [TODAY]: { odd: { marks: GOOD } } } });
  await open(page, "#/dessinateur/sans-fin");
  await expect(page.locator(".option:not(:disabled)").first()).toBeVisible();
  for (let i = 0; i < 40 && !(await page.locator(".mini .count", { hasText: /^[1-9]/ }).count()); i++) {
    const again = page.getByRole("button", { name: "Rejouer" });
    if (await again.count()) await again.click();
    await page.locator(".option:not(:disabled)").nth(i % 4).click();
    await page.locator("footer button").click();
  }
  await page.reload();
  await open(page);
  await expect(page.locator('a[href="#/dessinateur/sans-fin"]')).toContainText(/Record\s: [1-9]/);
});
