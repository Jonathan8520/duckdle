import "@fontsource-variable/atkinson-hyperlegible-next/wght";
import "@fontsource-variable/big-shoulders-display/wght";
import "@fontsource-variable/newsreader/wght-italic";
import "./styles/tokens.css";
import "./styles/base.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { initI18n } from "./lib/i18n.svelte";
import { startRouter } from "./lib/router.svelte";
import { loadTitles } from "./lib/data.svelte";
import { syncThemeColor, toast } from "./lib/ui.svelte";
import { t } from "./lib/i18n.svelte";
import { warmUp } from "./lib/online.svelte";

// Hors ligne : l'appli s'ouvre depuis le cache. Pas en développement ni pendant les tests,
// sauf celui qui le vérifie (?sw). Inscrit avant tout chargement : attendre la langue
// ferait parfois rater l'événement load.
const params = new URLSearchParams(location.search);
const withWorker = params.has("sw") || (!params.has("test") && !params.has("offline"));
if ("serviceWorker" in navigator && import.meta.env.PROD && withWorker) {
  const register = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "complete") register();
  else addEventListener("load", register, { once: true });
}
// Après une mise à jour, un onglet resté ouvert peut demander un fichier de l'ancienne
// version, qui n'existe plus : on recharge la page, une fois.
addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("duckdle:reloaded") || 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem("duckdle:reloaded", String(Date.now()));
  event.preventDefault();
  location.reload();
});

await initI18n();
loadTitles();
startRouter();
mount(App, { target: document.getElementById("app")! });
syncThemeColor();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncThemeColor);
warmUp();
addEventListener("duckdle:signed-in", () => toast(t("account.welcome"), { tone: "good" }));
// Réseau coupé au milieu d'un chargement : on le dit, sans plus.
addEventListener("unhandledrejection", (event) => {
  const error = event.reason;
  if (error instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(error.message)) toast(t("common.connection_lost"), { tone: "bad" });
});
