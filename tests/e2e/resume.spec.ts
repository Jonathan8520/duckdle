// Défi du jour interrompu : il se reprend où il en était, la case quittée compte comme ratée.
// Une case dont l'image ne vient pas se réessaie ou se passe, sans pénalité.
import { readFileSync } from "node:fs";
import { test, expect, open, start, answer, TODAY } from "./fixtures";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../public/data/${name}`, import.meta.url), "utf8"));
const daily = read("daily.json") as { days: Record<string, { mode: string; rounds: string[] }> };

// Dessinateur de chaque planche (adresse de l'image), dans toutes les données.
function artistsByImage(): Map<string, string> {
  const map = new Map<string, string>();
  const files = ["archive.json", ...JSON.parse(JSON.stringify(read("meta.json").modes.map((m: { id: string }) => `mode-${m.id}.json`)))];
  for (const file of files) {
    let data: { items: unknown[][] };
    try {
      data = read(file);
    } catch {
      continue;
    }
    for (const item of data.items) map.set(String(item[3]), String(item[2]));
  }
  return map;
}

test("un défi du jour quitté se reprend, la case ouverte compte comme ratée", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "Jouer le défi" }).click();
  await start(page);
  await answer(page, 0);
  await answer(page, 1);
  // Troisième case à l'écran, sans réponse : on quitte.
  await expect(page.locator(".tile").first()).toBeEnabled();
  await page.getByRole("button", { name: "Quitter la partie" }).click();
  const dialog = page.getByRole("dialog", { name: "Quitter la partie ?" });
  await expect(dialog).toContainText("comptera comme ratée");
  await dialog.getByRole("button", { name: "Quitter", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Défi du jour" })).toBeVisible();

  // L'accueil propose de reprendre, avec les trois cases déjà comptées.
  const resume = page.getByRole("link", { name: "Reprendre le défi" });
  await expect(resume).toBeVisible();
  await expect(page.locator(".daily .mark:not(.none)")).toHaveCount(3);
  await resume.click();
  await expect(page.getByText("On reprend ?")).toBeVisible();
  await page.locator(".go button").click();
  await expect(page.locator(".steps li").nth(3)).toHaveClass(/now/);

  // Recharger en pleine case la compte aussi : on reprend à la suivante.
  await expect(page.locator(".tile").first()).toBeEnabled();
  await page.reload();
  await expect(page.getByText("On reprend ?")).toBeVisible();
  await page.locator(".go button").click();
  await expect(page.locator(".steps li").nth(4)).toHaveClass(/now/);
  for (let i = 4; i < 8; i++) await answer(page, i);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.locator("ol.marks li.time")).toHaveCount(2);
  // Fini : plus de reprise possible.
  await open(page);
  await expect(page.getByRole("link", { name: "Voir mon résultat" })).toBeVisible();
});

test("une case dont l'image ne vient pas se réessaie ou se passe", async ({ page, errors }) => {
  const day = daily.days[TODAY];
  const byImage = artistsByImage();
  const archive = read("archive.json") as { items: unknown[][] };
  const second = archive.items.find((item) => item[0] === day.rounds[1]);
  const third = archive.items.find((item) => item[0] === day.rounds[2]);
  expect(second && third).toBeTruthy();
  // Plus aucune planche des dessinateurs des cases 2 et 3, tant que le réseau ne revient pas.
  const broken = new Set([String(second![2]), String(third![2])]);
  let healthy = false;
  await page.route(/^https:\/\/inducks\.org\/hr\.php/, (route) => {
    const image = new URL(route.request().url()).searchParams.get("image") || "";
    if (!healthy && broken.has(byImage.get(decodeURI(image)) || "")) return route.abort();
    return route.fallback();
  });

  await open(page, "#/jour");
  await start(page);
  await answer(page, 0);
  const stalled = page.getByText("Les images ne se chargent pas.");
  await expect(stalled).toBeVisible();
  await page.getByRole("button", { name: "Passer la case" }).click();
  await expect(stalled).toBeVisible();
  await expect(page.locator(".steps li").nth(2)).toHaveClass(/now/);
  healthy = true;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.locator(".tile").first()).toBeEnabled();
  for (let i = 2; i < 8; i++) await answer(page, i);
  await expect(page).toHaveURL(/#\/fin$/);
  await expect(page.locator("ol.marks li.skip")).toHaveCount(1);
  await expect(page.locator(".recap")).toContainText("Case indisponible, ignorée");

  // Les images refusées laissent des erreurs réseau dans la console : attendues ici.
  const others = errors.filter((text) => !text.includes("Failed to load resource"));
  errors.length = 0;
  errors.push(...others);
});
