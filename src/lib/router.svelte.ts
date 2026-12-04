// Navigation par l'adresse (#/…) : les liens partagés et le bouton retour marchent partout.

export type RouteName =
  | "home"
  | "play"
  | "practice"
  | "review"
  | "daily"
  | "challenge"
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
}

const SECTIONS: Record<string, RouteName> = {
  "": "home",
  jouer: "play",
  entrainement: "practice",
  revision: "review",
  jour: "daily",
  defi: "challenge",
  fin: "end",
  atelier: "atelier",
  defis: "archive",
  stats: "stats",
  profil: "profile",
  aide: "help",
};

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
export const router = $state<{ route: Route; previous: Route | null }>({
  route: { ...parse(location.hash), id: counter },
  previous: null,
});

// Le jeu peut retenir une navigation (partie en cours : on demande d'abord).
type Guard = (target: string) => Promise<boolean> | boolean;
let guard: Guard | null = null;
export function setGuard(fn: Guard | null): void {
  guard = fn;
}

async function onHashChange(event: HashChangeEvent): Promise<void> {
  if (guard) {
    const target = location.hash;
    // On revient d'abord à l'écran de la partie, le temps de demander.
    if (event.oldURL) {
      history.replaceState(null, "", event.oldURL);
    }
    const ok = await guard(target);
    if (!ok) return;
    guard = null;
    history.replaceState(null, "", target || "#/");
  }
  apply();
}

// Adresse inconnue : l'accueil s'affiche, et l'adresse le dit aussi.
function tidy(): void {
  const section = location.hash.replace(/^#\/?/, "").replace(/[?].*$/, "").split("/")[0];
  if (section && SECTIONS[section] === undefined) history.replaceState(null, "", "#/");
}

function apply(): void {
  tidy();
  router.previous = router.route;
  router.route = { ...parse(location.hash), id: ++counter };
}

export function startRouter(): void {
  tidy();
  window.addEventListener("hashchange", onHashChange);
}

export function go(hash: string, { replace = false } = {}): void {
  const target = hash.startsWith("#") ? hash : `#${hash}`;
  if (replace) {
    history.replaceState(null, "", target);
    apply();
    return;
  }
  if (location.hash === target) {
    apply();
    return;
  }
  location.hash = target;
}

// Remplace l'adresse sans changer d'écran (fin de partie : #/fin).
export function silentReplace(hash: string): void {
  history.replaceState(null, "", hash);
  router.route = { ...parse(hash), id: router.route.id };
}

export function href(name: RouteName, arg = ""): string {
  const section = Object.keys(SECTIONS).find((key) => SECTIONS[key] === name) ?? "";
  return `#/${section}${arg ? `/${encodeURIComponent(arg)}` : ""}`;
}

