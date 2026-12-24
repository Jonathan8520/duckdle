// L'édition du jour : les quatre jeux se jouent, impriment leur encre, se reprennent, et les
// parties sans fin s'arrêtent au bout de trois vies.
import type { Page } from "@playwright/test";
import { test, expect, open, panel, play, saved, editionOf, forgive, ADDRESS, GOOD, TODAY, YESTERDAY } from "./fixtures";

test("les quatre jeux impriment chacun leur encre, et la planche se découvre", async ({ page }) => {
  await open(page, "#/intrus");
  await play(page, "odd");
  await expect(page.getByRole("heading", { name: "Encre noire" })).toBeVisible();
  // La suite se propose toute seule.
  await page.getByRole("link", { name: "Avant, après" }).click();
  await play(page, "line");
  await expect(page.getByRole("heading", { name: "Encre cyan" })).toBeVisible();
  await page.getByRole("link", { name: "Le bon titre" }).click();
  await play(page, "title");
  await expect(page.getByRole("heading", { name: "Encre magenta" })).toBeVisible();
  await open(page);
  for (const id of ["odd", "line", "title"] as const) await expect(panel(page, id)).toContainText("Revoir");
  await expect(panel(page, "artist")).toContainText("Jouer");
  await expect(page.getByText("Encore 1 jeu, et la planche sera en couleurs.")).toBeVisible();
  await expect(page.locator(".sheet .marks .on")).toHaveCount(3);
  await panel(page, "artist").click();
  await play(page, "artist");
  await expect(page.getByRole("heading", { name: "Imprimée !" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Partager l'édition" })).toBeVisible();
  // Le lien vers l'autre site parle la langue du joueur.
  await expect(page.getByRole("link", { name: "Dans quels magazines ?" })).toHaveAttribute("href", /\/stories\/.+\?lang=fr$/);
});

test("la bonne réponse se dit bonne, la mauvaise montre la vraie", async ({ page }) => {
  await open(page, "#/intrus");
  await page.locator(".page").first().click();
  await expect(page.locator(".page.stranger")).toHaveCount(1);
  await expect(page.locator(".explain")).toContainText("Les trois autres");
  await open(page, "#/titre");
  await page.locator(".option").first().click();
  await expect(page.locator(".option.right")).toHaveCount(1);
  await open(page, "#/frise");
  await page.locator(".slot").first().click();
  // La planche rejoint sa vraie place : la frise reste rangée.
  const years = (await page.locator(".tag").allInnerTexts()).map(Number);
  expect(years).toEqual([...years].sort((a, b) => a - b));
});

test("Qui a dessiné ? : après une erreur, une planche de chacun pour les distinguer", async ({ page }) => {
  const [round] = editionOf(TODAY).artist;
  await open(page, "#/dessinateur");
  await expect(page.locator(".option")).toHaveCount(4);
  await expect(page.locator(".compare")).toHaveCount(0);
  await page.locator(".option").nth((round.answer + 1) % 4).click();
  await expect(page.locator(".option.right")).toHaveCount(1);
  await expect(page.locator(".compare button")).toHaveCount(2);
  await page.locator(".compare button").last().click();
  await expect(page.locator(".lightbox img.ready")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.lightbox")).toBeHidden();
  await expect(page.locator(".option.right")).toHaveCount(1);
  // Une bonne réponse, elle, n'a rien à comparer.
  await page.locator("footer button").click();
  await page.locator(".option").nth(editionOf(TODAY).artist[1].answer).click();
  await expect(page.locator("header .mark:not(.none)")).toHaveCount(2);
  await expect(page.locator(".compare")).toHaveCount(0);
});

test("le résultat montre toutes les planches, avec ce qu'on avait répondu", async ({ page }) => {
  await open(page, "#/dessinateur");
  await play(page, "artist");
  const recap = page.locator(".recap > ol > li");
  await expect(recap).toHaveCount(5);
  const wrong = await page.locator(".score .mark.ko").count();
  await expect(page.locator(".recap .yours")).toHaveCount(wrong);
  await recap.first().locator("button").first().click();
  await expect(page.locator(".lightbox img.ready")).toBeVisible();
  await page.goBack();
  await expect(page.locator("dialog.lightbox")).toBeHidden();
  // Toujours là quand on revient voir.
  await page.reload();
  await expect(recap).toHaveCount(5);
  await open(page, "#/intrus");
  await play(page, "odd");
  await expect(page.locator(".recap .thumb")).toHaveCount(20);
});

test("un jeu quitté se reprend à la manche suivante", async ({ page }) => {
  await open(page, "#/frise");
  await play(page, "line", 2);
  await page.reload();
  await expect(page.locator("header .mark:not(.none)")).toHaveCount(2);
  await expect(page.locator(".strip .done")).toHaveCount(3);
  await open(page);
  await expect(panel(page, "line")).toContainText("Reprendre");
});

test("la planche se glisse jusqu'à sa place, sans la cacher", async ({ page }) => {
  await open(page, "#/frise");
  await expect(page.locator(".slot").first()).toBeEnabled();
  const card = await page.locator(".card").boundingBox();
  const slot = await page.locator(".slot").last().boundingBox();
  await page.mouse.move(card!.x + card!.width / 2, card!.y + card!.height / 2);
  await page.mouse.down();
  await page.mouse.move(slot!.x + slot!.width / 2, slot!.y + slot!.height / 2, { steps: 8 });
  await expect(page.locator(".slot.over")).toHaveCount(1);
  // Tenue, la planche se place au-dessus du doigt.
  await expect.poll(async () => { const held = (await page.locator(".card").boundingBox())!; return held.y + held.height; }).toBeLessThan(slot!.y + slot!.height / 2);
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
  await open(page, "#/editions");
  await page.locator(`a[href="#/edition/${YESTERDAY}"]`).click();
  await panel(page, "odd").click();
  await expect(page).toHaveURL(new RegExp(`#/intrus/${YESTERDAY}$`));
  await play(page, "odd");
  await open(page, "#/editions");
  await expect(page.locator(`a[href="#/edition/${YESTERDAY}"]`)).toContainText("1 encre sur 4");
  await open(page, "#/moi");
  await expect(page.getByText("Finis un jeu du jour pour lancer ta série.")).toBeVisible();
});

test("une édition passée se rejoue, et le meilleur résultat reste", async ({ page }) => {
  await saved(page, { minis: { [YESTERDAY]: { artist: { marks: GOOD } } } });
  const { artist } = editionOf(YESTERDAY);
  await open(page, `#/dessinateur/${YESTERDAY}`);
  await page.getByRole("button", { name: "Rejouer" }).click();
  for (const { answer } of artist) {
    await page.locator(".option:not(:disabled)").nth((answer + 1) % 4).click();
    await page.locator("footer button").click();
  }
  await expect(page.locator(".score")).toContainText("0 sur 5");
  await open(page, `#/edition/${YESTERDAY}`);
  await expect(panel(page, "artist")).toContainText("5 sur 5");
});

test("les jeux du jour ne se rejouent pas, mais mènent sans fin", async ({ page }) => {
  await saved(page, { minis: { [TODAY]: { title: { marks: GOOD } } } });
  await open(page, "#/titre");
  await expect(page.locator(".score")).toContainText("5 sur 5");
  await expect(page.getByRole("button", { name: "Rejouer" })).toHaveCount(0);
  await page.getByRole("link", { name: "Jouer sans fin" }).click();
  await expect(page.locator(".lives .full")).toHaveCount(3);
});

test("Inducks en panne : les planches viennent du premier secours", async ({ page, errors }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="277" height="400"><rect width="277" height="400" fill="#f6d35b"/></svg>`;
  await page.route(/^https:\/\/inducks\.org\//, (route) => route.abort());
  await page.route(/^https:\/\/duckdatabase\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg }));
  await open(page, "#/intrus");
  await expect(page.locator(".page .plate.ready")).toHaveCount(4, { timeout: 20_000 });
  forgive(errors);
});

const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const COPY = `<svg xmlns="http://www.w3.org/2000/svg" width="277" height="400"><rect width="277" height="400" fill="#f6d35b"/></svg>`;
const inducksDown = (page: Page) => page.route(/^https:\/\/inducks\.org\//, (route) => route.abort());
const allDown = (page: Page) => page.route(/^https:\/\/(inducks|duckdatabase|ibb)\./, (route) => route.abort());

test("la frise défile, la page ne s'élargit jamais", async ({ page }) => {
  await open(page, "#/frise");
  for (let i = 0; i < 6; i++) {
    await expect(page.locator(".slot").first()).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    const card = (await page.locator(".card").boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.locator(".slot").nth(i % 2).click();
    await page.locator("footer button").click();
  }
});

for (const [width, height] of [[320, 568], [375, 553], [844, 390]]) for (const id of ["title", "artist"] as const) {
  test(`petit écran ${width} × ${height} : les quatre réponses se touchent (${id})`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "au doigt");
    await page.setViewportSize({ width, height });
    await open(page, `#/${ADDRESS[id]}`);
    for (let i = 0; i < 4; i++) {
      const option = page.locator(".option").nth(i);
      await expect(option).toBeEnabled();
      // Rien ne recouvre le titre, avant comme après la réponse.
      const free = () => option.evaluate((node) => {
        const r = node.getBoundingClientRect();
        return [0.15, 0.5, 0.85].every((k) => node.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * k)));
      });
      expect(await free()).toBe(true);
      await option.tap();
      await expect(page.locator(".option.right")).toHaveCount(1);
      if (id === "title") expect(await free()).toBe(true);
      await page.locator("footer button").tap();
    }
  });
}

test("planches introuvables : on réessaie, et le retour du réseau relance la manche", async ({ page, errors }) => {
  await allDown(page);
  await open(page, "#/intrus");
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
  await page.unroute(/^https:\/\/(inducks|duckdatabase|ibb)\./);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".page .plate.ready")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0);
  await expect(page.locator("header .mark:not(.none)")).toHaveCount(0);
  forgive(errors);
});

test("on ne répond pas avant de voir les planches", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/^https:\/\/inducks\.org\//, async (route) => {
    await held;
    await route.fallback();
  });
  await open(page, "#/intrus");
  await expect(page.locator(".page")).toHaveCount(4);
  await expect(page.locator(".page:disabled")).toHaveCount(4);
  await page.keyboard.press("1");
  await expect(page.locator("footer button")).toHaveCount(0);
  release();
  await expect(page.locator(".page:disabled")).toHaveCount(0);
});

test("une planche prise au secours s'ouvre aussi en grand", async ({ page, errors }) => {
  await inducksDown(page);
  await page.route(/^https:\/\/duckdatabase\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: COPY }));
  await open(page, "#/intrus");
  await page.locator(".page").first().click();
  await page.locator(".page").first().click();
  await expect(page.locator(".lightbox img.ready")).toBeVisible();
  forgive(errors);
});

for (const [what, silent] of [["reste muet", true], ["rend un pixel", false]] as const) {
  test(`la planche du jour change de source quand Inducks ${what}`, async ({ page, errors }) => {
    // Un jeu déjà fini, sans passer par les écrans : aucune planche n'est en mémoire.
    await saved(page, { minis: { [TODAY]: { odd: { marks: GOOD } } } });
    await page.route(/^https:\/\/duckdatabase\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: COPY }));
    await page.route(/^https:\/\/inducks\.org\//, (route) => (silent ? undefined : route.fulfill({ status: 200, contentType: "image/gif", body: PIXEL })));
    await open(page);
    const poster = page.locator(".sheet .poster");
    if (silent) {
      await expect(poster.locator("img.now")).toHaveAttribute("src", /inducks\.org/);
      await page.clock.fastForward(12_000);
    }
    await expect(poster.locator("img.now")).toHaveAttribute("src", /duckdatabase\.org/);
    await expect(page.locator(".sheet .poster.loaded")).toHaveCount(1);
    forgive(errors);
  });
}

test("au clavier : répondre, enchaîner, sans repartir du haut de la page", async ({ page, isMobile }) => {
  test.skip(isMobile, "au clavier");
  await open(page, "#/frise");
  for (let i = 0; i < 6; i++) {
    await expect(page.locator(".slot").first()).toBeEnabled();
    await page.keyboard.press("1");
    await expect(page.locator("footer button")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(i < 5 ? ".stage" : ".end h1")).toBeFocused();
  }
});

test("une partie sans fin commencée ne se quitte pas sans le demander", async ({ page }) => {
  await open(page);
  await page.locator('a[href="#/titre/sans-fin"]').click();
  await expect(page.locator(".mini")).toBeVisible();
  // Jusqu'à la première bonne réponse.
  for (let i = 0; i < 40 && !(await page.locator(".mini .count", { hasText: /^[1-9]/ }).count()); i++) {
    const again = page.getByRole("button", { name: "Rejouer" });
    if (await again.count()) await again.click();
    await page.locator(".option:not(:disabled)").nth(i % 4).click();
    await page.locator("footer button").click();
  }
  await page.getByRole("button", { name: "Quitter" }).click();
  await expect(page.getByText("Quitter la partie ?")).toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(".mini")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Quitter la partie ?")).toBeVisible();
  await page.locator("dialog[open]").getByRole("button", { name: "Continuer" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  // Échap demande aussi, et la même frappe ne referme pas la question.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await expect(page.getByText("Quitter la partie ?")).toBeVisible();
  await page.locator("dialog[open]").getByRole("button", { name: "Quitter" }).click();
  await expect(page.locator(".board")).toBeVisible();
});

test("sans édition, l'accueil le dit au lieu de rester vide", async ({ page, errors }) => {
  await page.route(/\/data\/days\//, (route) => route.fulfill({ status: 404, body: "" }));
  await open(page);
  await panel(page, "odd").click();
  await expect(page.getByText("Il n'y a pas d'édition ce jour-là.")).toBeVisible();
  await page.getByRole("link", { name: "Retour à l'accueil" }).click();
  await expect(page.locator(".board")).toBeVisible();
  forgive(errors);
});

test("la réponse tardive d'une source abandonnée ne vide pas la planche en grand", async ({ page, errors }) => {
  await open(page, "#/intrus");
  await page.locator(".page:not(:disabled)").first().click();
  // Inducks tarde pour la planche en grand, et Duck Database prend la suite.
  let late = () => {};
  const slow = new Promise<void>((resolve) => (late = resolve));
  await page.route(/^https:\/\/inducks\.org\//, async (route) => {
    await slow;
    await route.abort();
  });
  await page.route(/^https:\/\/duckdatabase\.org\//, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: COPY }));
  await page.locator(".page").nth(1).click();
  await expect(page.locator(".lightbox img")).toHaveAttribute("src", /inducks\.org/);
  await page.clock.fastForward(10_000);
  late();
  await expect(page.locator(".lightbox img.ready")).toBeVisible();
  expect(await page.locator(".lightbox img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(60);
  forgive(errors);
});

test("une manche passée ne débloque pas la suivante", async ({ page, errors }) => {
  // Une planche introuvable, les autres lentes : « Passer » puis leurs réponses tardives.
  let n = 0;
  const waiting: (() => void)[] = [];
  await page.route(/^https:\/\/(inducks|duckdatabase)\.org\/|sslip\.io/, async (route) => {
    const mine = n++;
    if (mine === 0) return route.abort();
    await new Promise<void>((resolve) => waiting.push(resolve));
    await route.fulfill({ status: 200, contentType: "image/svg+xml", body: COPY }).catch(() => {});
  });
  await open(page, "#/intrus");
  await expect(page.locator(".page:disabled")).toHaveCount(4);
  await page.waitForTimeout(300);
  await page.clock.fastForward(30_000);
  await page.getByRole("button", { name: "Passer" }).click();
  await expect(page.locator("header .mark:not(.none)")).toHaveCount(1);
  waiting.slice(0, 3).forEach((go) => go());
  await page.waitForTimeout(500);
  await expect(page.locator(".page:disabled")).toHaveCount(4);
  forgive(errors);
});

test("une planche introuvable se passe, sans coûter de point", async ({ page, errors }) => {
  const { artist } = editionOf(TODAY);
  const lost = artist[1].item[2];
  await page.route(/^https:\/\/(inducks|duckdatabase|ibb)\./, (route) => {
    const url = decodeURIComponent(route.request().url());
    return url.includes(lost.split("/").slice(-1)[0]) || !url.includes("inducks.org") ? route.abort() : route.fallback();
  });
  await open(page, "#/dessinateur");
  for (const { answer, item } of artist) {
    if (item[2] === lost) {
      await page.getByRole("button", { name: "Passer" }).click();
      continue;
    }
    await page.locator(".option:not(:disabled)").nth(answer).click();
    await page.locator("footer button").click();
  }
  await expect(page.locator(".score")).toContainText("4 sur 4");
  await expect(page.locator(".score")).toContainText("Sans faute !");
  forgive(errors);
});

test("une planche introuvable bloque les réponses et le dit", async ({ page, errors }) => {
  await page.route(/^https:\/\/(inducks|duckdatabase)\.org\/|weserv|wsrv/, (route) => route.abort());
  await open(page, "#/titre");
  await expect(page.getByText("Cette planche ne se charge pas.")).toBeVisible({ timeout: 40_000 });
  await expect(page.locator(".option").first()).toBeDisabled();
  await expect(page.getByRole("button", { name: "Passer" })).toBeVisible();
  forgive(errors);
});

test("Avant, après : un toucher agrandit la planche à dater, un autre la repose", async ({ page }) => {
  await open(page, "#/frise");
  const card = page.locator(".card");
  await expect(page.locator(".slot").first()).toBeEnabled();
  const before = await card.evaluate((node: HTMLElement) => node.offsetWidth);
  await card.click();
  await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(before * 1.2);
  await card.click();
  await expect.poll(async () => Math.round((await card.boundingBox())!.width)).toBe(before);
});

test("d'un jeu au suivant, un seul retour ramène à l'accueil", async ({ page }) => {
  await open(page);
  await panel(page, "odd").click();
  await play(page, "odd");
  await page.locator(".acts .btn").first().click();
  await expect(page).toHaveURL(/#\/frise$/);
  await page.goBack();
  await expect(page.locator(".board")).toBeVisible();
});

test("Avant, après : une planche passée n'entre pas dans la frise en revenant", async ({ page }) => {
  await saved(page, { minis: { [TODAY]: { line: { marks: ["skip", "ok"], picks: [null, 0] } } } });
  await open(page, "#/frise");
  await expect(page.locator(".strip .done")).toHaveCount(2);
});
