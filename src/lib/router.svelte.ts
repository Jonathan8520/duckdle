// Navigation par l'adresse (#/…) : les liens partagés et le bouton retour marchent partout.
//
// Chaque entrée de l'historique porte son rang (history.state.idx). Il sert à trois choses :
// savoir si l'on recule ou avance, revenir exactement à la partie quand le joueur refuse de la
// quitter, et donner une entrée à chaque fenêtre ouverte (feuille, visionneuse) pour que le
// bouton retour la ferme au lieu de changer d'écran dessous.

export type RouteName =
  | "home"
  | "play"
  | "practice"
  | "review"
  | "daily"
  | "challenge"
  | "odd"
  | "line"
  | "title"
  | "edition"
  | "end"
  | "atelier"
  | "archive"
  | "stats"
  | "profile"
  | "help";

export interface Route {
  name: RouteName;
  arg: string;
  // Identifiant de navigation : change à chaque passage, même vers la même adresse.
  id: number;
  // Fin de partie : l'écran de la partie qu'elle termine (pour garder le bon onglet).
  from?: { name: RouteName; arg: string };
}

const SECTIONS: Record<string, RouteName> = {
  "": "home",
  jouer: "play",
  entrainement: "practice",
  revision: "review",
  jour: "daily",
  defi: "challenge",
  // Les petits jeux : ceux du jour, d'un jour passé (#/intrus/2026-12-24) ou sans fin (#/intrus/sans-fin).
  intrus: "odd",
  frise: "line",
  titre: "title",
  edition: "edition",
  fin: "end",
  atelier: "atelier",
  defis: "archive",
  stats: "stats",
  profil: "profile",
  aide: "help",
};

// Écrans de partie : on y arrive toujours en haut de page.
const GAME_ROUTES: RouteName[] = ["play", "practice", "review", "daily", "challenge", "end", "odd", "line", "title"];

export function parse(hash: string): { name: RouteName; arg: string } {
  const path = hash.replace(/^#\/?/, "").replace(/[?].*$/, "");
  const [section, ...rest] = path.split("/");
  const name = SECTIONS[section || ""] ?? "home";
  let arg = rest.join("/");
  try {
    arg = decodeURIComponent(arg);
  } catch {
    /* adresse abîmée : on garde le texte brut */
  }
  return { name: SECTIONS[section || ""] === undefined ? "home" : name, arg };
}

let counter = 0;
export const router = $state<{ route: Route; previous: Route | null; scroll: number }>({
  route: { ...parse(location.hash), id: counter },
  previous: null,
  // Position à retrouver sur le nouvel écran (0 : en haut).
  scroll: 0,
});

// Le jeu peut retenir une navigation (partie en cours : on demande d'abord).
type Guard = (target: string) => Promise<boolean> | boolean;
let guard: Guard | null = null;
export function setGuard(fn: Guard | null): void {
  guard = fn;
}

interface EntryState {
  idx: number;
  overlay?: boolean;
}

function entryIdx(): number | null {
  const state = history.state as EntryState | null;
  return state && typeof state.idx === "number" ? state.idx : null;
}

function isOverlayEntry(): boolean {
  return Boolean((history.state as EntryState | null)?.overlay);
}

// Rang de l'entrée affichée, et adresse correspondante.
let current = 0;
let lastHash = location.hash;

// Dernière position de défilement de chaque adresse, pour la retrouver en y revenant.
const scrolls = new Map<string, number>();
function saveScroll(): void {
  if (!document.documentElement.classList.contains("sheet-open")) scrolls.set(lastHash, window.scrollY);
}

// --- Fenêtres ouvertes (feuilles, visionneuse) -------------------------------------------

interface Overlay {
  idx: number;
  close: () => void;
}
const overlays: Overlay[] = [];
const waiters: (() => void)[] = [];

// Une fenêtre s'ouvre : elle prend une entrée d'historique (même adresse). Le bouton retour
// la ferme. La fonction rendue est à appeler quand elle se ferme autrement (croix, Échap…).
export function holdOverlay(close: () => void): () => void {
  const idx = current + 1;
  history.pushState({ idx, overlay: true } satisfies EntryState, "");
  current = idx;
  const entry: Overlay = { idx, close };
  overlays.push(entry);
  return () => {
    const at = overlays.indexOf(entry);
    if (at < 0) return;
    overlays.splice(at, 1);
    if (entryIdx() === idx) history.back();
  };
}

// Un lien suivi depuis une fenêtre : l'adresse remplace l'entrée de la fenêtre, pour que le
// retour ramène à l'écran d'où elle avait été ouverte.
export function leaveOverlay(hash: string): void {
  const closing = overlays.splice(0, overlays.length);
  if (isOverlayEntry()) {
    history.replaceState({ idx: current } satisfies EntryState, "", hash);
    lastHash = location.hash;
    apply();
  } else {
    go(hash);
  }
  for (const overlay of closing) overlay.close();
}

// Attend que plus aucune fenêtre ne tienne d'entrée (leur fermeture recule d'un cran).
function overlaysSettled(): Promise<void> {
  return new Promise((resolve) => {
    const started = performance.now();
    const check = () => {
      if (!isOverlayEntry() || performance.now() - started > 1500) resolve();
      else {
        waiters.push(check);
        setTimeout(check, 300);
      }
    };
    check();
  });
}

function onPopState(): void {
  const idx = entryIdx();
  // Retour sur une entrée plus ancienne (ou nouvelle adresse) : les fenêtres au-dessus se ferment.
  for (let i = overlays.length - 1; i >= 0; i--) {
    if (idx === null || overlays[i].idx > idx) overlays.splice(i, 1)[0].close();
  }
  if (location.hash === lastHash && idx !== null) current = idx;
  // Entrée d'une fenêtre déjà fermée (atteinte par « suivant ») : on la saute.
  if (isOverlayEntry() && !overlays.some((overlay) => overlay.idx === idx)) history.back();
  waiters.splice(0).forEach((fn) => fn());
}

// --- Écrans -------------------------------------------------------------------------------

let restoring: (() => void) | null = null;

function traverse(delta: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, 800);
    function done(): void {
      clearTimeout(timer);
      restoring = null;
      resolve();
    }
    restoring = done;
    history.go(delta);
  });
}

async function onHashChange(): Promise<void> {
  const from = current;
  let to = entryIdx();
  if (to === null) {
    // Lien suivi : nouvelle entrée juste après la précédente.
    to = from + 1;
    history.replaceState({ idx: to } satisfies EntryState, "");
  }
  current = to;
  const target = location.hash;
  lastHash = target;
  if (restoring) {
    restoring();
    return;
  }
  if (guard) {
    // On revient d'abord à l'écran de la partie (sans effacer l'historique), puis on demande.
    await traverse(from - to);
    const ok = await guard(target);
    if (!ok) return;
    guard = null;
    await overlaysSettled();
    if (to > from) location.hash = target;
    else history.go(to - from);
    return;
  }
  apply();
}

// Adresse inconnue : l'accueil s'affiche, et l'adresse le dit aussi.
function tidy(): void {
  const section = location.hash.replace(/^#\/?/, "").replace(/[?].*$/, "").split("/")[0];
  if (section && SECTIONS[section] === undefined) history.replaceState(history.state, "", "#/");
}

function apply(): void {
  tidy();
  lastHash = location.hash;
  const next = { ...parse(location.hash), id: ++counter };
  router.scroll = GAME_ROUTES.includes(next.name) ? 0 : (scrolls.get(lastHash) ?? 0);
  router.previous = router.route;
  router.route = next;
}

export function startRouter(): void {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  tidy();
  // Une fenêtre était ouverte avant le rechargement : son entrée redevient une entrée normale.
  const idx = entryIdx();
  history.replaceState({ idx: idx ?? 0 } satisfies EntryState, "");
  current = idx ?? 0;
  lastHash = location.hash;
  window.addEventListener("hashchange", onHashChange);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("scroll", saveScroll, { passive: true });
}

export function go(hash: string, { replace = false } = {}): void {
  const target = hash.startsWith("#") ? hash : `#${hash}`;
  if (replace) {
    history.replaceState({ idx: current } satisfies EntryState, "", target);
    apply();
    return;
  }
  if (location.hash === target) {
    apply();
    return;
  }
  location.hash = target;
}

// Retour à l'écran précédent de l'appli, sinon à `fallback`. Attend que les fenêtres ouvertes
// (la demande de confirmation, par exemple) aient rendu leur entrée.
export async function goBack(fallback = "#/"): Promise<void> {
  await overlaysSettled();
  if (router.previous) history.back();
  else go(fallback, { replace: true });
}

// Toucher l'onglet de l'écran affiché : retour en haut de la page.
export function toTop(): void {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Remplace l'adresse sans changer d'écran (fin de partie : #/fin).
export function silentReplace(hash: string): void {
  history.replaceState({ idx: current } satisfies EntryState, "", hash);
  lastHash = location.hash;
  const { name, arg, from } = router.route;
  router.route = { ...parse(hash), id: router.route.id, from: from ?? { name, arg } };
}

export function href(name: RouteName, arg = ""): string {
  const section = Object.keys(SECTIONS).find((key) => SECTIONS[key] === name) ?? "";
  return `#/${section}${arg ? `/${encodeURIComponent(arg)}` : ""}`;
}
