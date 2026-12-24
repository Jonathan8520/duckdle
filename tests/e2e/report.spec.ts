// « Une erreur, une idée ? » : un message sans compte. Le service est celui d'InducksButBetter,
// remplacé ici : aucun message ne part pour de vrai.
import { test, expect, open } from "./fixtures";

const API = "https://inducksbutbetter-demo.pages.dev/api/report";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" };

test("un message part avec la page et le jeu d'avant, sans compte", async ({ page }) => {
  const sent: Record<string, string>[] = [];
  await page.route(API, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true, url: "https://github.com/jonathan8520/duckdle/issues/7" }, headers: CORS });
  });
  // ?offline n'envoie jamais rien : la page s'ouvre ici sans lui, tout le reste du réseau coupé.
  await page.route(/supabase\.co/, (route) => route.abort());
  await page.goto("/#/atelier");
  await page.goto("/#/aide");
  await page.locator(".contact button").click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("button", { name: "Envoyer" })).toBeDisabled();
  await dialog.getByText("Une idée", { exact: true }).click();
  await dialog.getByLabel("Ton message").fill("Un jeu sur les couvertures");
  await dialog.getByRole("button", { name: "Envoyer" }).click();
  await expect(dialog.getByText("Merci, ton message est bien arrivé.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Voir le message" })).toHaveAttribute("href", /issues\/7$/);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kind: "idea", text: "Un jeu sur les couvertures", website: "", lang: "fr" });
  expect(sent[0].page).toMatch(/#\/aide$/);
  expect(sent[0].from).toMatch(/#\/atelier$/);
});

test("si l'envoi échoue, le texte reste et peut finir sur GitHub", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Une erreur, une idée ?" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByLabel("Ton message").fill("La planche 3 est à l'envers");
  await dialog.getByRole("button", { name: "Envoyer" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Le message n'est pas parti.");
  await expect(dialog.getByLabel("Ton message")).toHaveValue("La planche 3 est à l'envers");
  await expect(dialog.getByRole("alert").getByRole("link")).toHaveAttribute("href", /github\.com\/jonathan8520\/duckdle\/issues\/new\?body=La\+planche\+3/);
});
