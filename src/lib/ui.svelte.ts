// État de l'interface partagé entre les écrans : messages éphémères, thème, plein écran du jeu.

export type Tone = "info" | "good" | "bad";
export interface Toast { id: number; text: string; tone: Tone }

export const toasts = $state<Toast[]>([]);
let counter = 0;

export function toast(text: string, { tone = "info" as Tone, ms = 2800 } = {}): void {
  const id = ++counter;
  // Un seul message à la fois : le nouveau remplace l'ancien.
  toasts.splice(0, toasts.length, { id, text, tone });
  setTimeout(() => {
    const index = toasts.findIndex((item) => item.id === id);
    if (index >= 0) toasts.splice(index, 1);
  }, ms);
}

// Le jeu prend tout l'écran : ni en-tête ni barre d'onglets.
export const shell = $state({ immersive: false });

// Ce que les onglets retrouvent en y revenant pendant la visite (mode ouvert dans l'atelier).
export const recall = $state({ atelier: "" });

// Défilement de la page bloqué tant qu'une feuille ou la visionneuse est ouverte (elles peuvent
// s'empiler). La barre de défilement disparaît : une marge de même largeur la remplace, pour
// que la page ne bouge pas dessous.
let locks = 0;
export function lockPage(lock: boolean): void {
  const root = document.documentElement;
  if (lock && locks === 0) {
    const bar = window.innerWidth - root.clientWidth;
    root.style.paddingRight = bar > 0 ? `${bar}px` : "";
  }
  locks = Math.max(0, locks + (lock ? 1 : -1));
  root.classList.toggle("sheet-open", locks > 0);
  if (locks === 0) root.style.paddingRight = "";
}

export type Theme = "auto" | "light" | "dark";
const THEME_KEY = "duckdle:theme";

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "auto";
  } catch {
    return "auto";
  }
}

export const appearance = $state({ theme: readTheme() });

export function setTheme(theme: Theme): void {
  appearance.theme = theme;
  const root = document.documentElement;
  if (theme === "auto") delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    if (theme === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* choix non retenu */
  }
  syncThemeColor();
}

// Couleur de la barre du navigateur : celle du papier.
export function syncThemeColor(): void {
  const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();
  if (!paper) return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = paper;
    meta.removeAttribute("media");
  }
}

export function reducedMotion(): boolean {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// Petite vibration sur les téléphones qui le permettent (bonne ou mauvaise réponse).
export function haptic(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* pas de vibreur */
  }
}

// Partage natif quand il existe, sinon copie dans le presse-papiers.
// Fermer la feuille de partage sans rien choisir n'est pas une erreur : rien ne s'affiche.
export async function shareOrCopy(text: string, url = ""): Promise<"shared" | "copied" | "failed" | "cancelled"> {
  const full = url ? `${text}\n${url}` : text;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share(url ? { text, url } : { text });
      return "shared";
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(full);
    return "copied";
  } catch {
    return "failed";
  }
}

// Demande de confirmation (quitter une partie, se déconnecter…), affichée par <ConfirmHost>.
export interface ConfirmRequest { title: string; text: string; confirm: string; cancel: string; danger?: boolean }
export const confirmState = $state({ open: false, request: null as ConfirmRequest | null });
let resolveConfirm: ((ok: boolean) => void) | null = null;

export function askConfirm(request: ConfirmRequest): Promise<boolean> {
  resolveConfirm?.(false);
  confirmState.request = request;
  confirmState.open = true;
  return new Promise((resolve) => {
    resolveConfirm = resolve;
  });
}

export function answerConfirm(ok: boolean): void {
  confirmState.open = false;
  const resolve = resolveConfirm;
  resolveConfirm = null;
  resolve?.(ok);
}

// Planches en grand (fin de partie, atelier, case révélée), affichées par <Lightbox>.
export interface Slide {
  // Planche, au sens d'images.ts (pas une adresse : la visionneuse choisit la source).
  image: string;
  title: string;
  meta: string;
  link: string;
  note?: string;
  tone?: "good" | "bad" | null;
}
export const gallery = $state({ open: false, slides: [] as Slide[], index: 0 });

export function openGallery(slides: Slide[], index = 0): void {
  if (!slides.length) return;
  gallery.slides = slides;
  gallery.index = Math.max(0, Math.min(index, slides.length - 1));
  gallery.open = true;
}

// Clavier et souris : les touches de réponse s'affichent sur les choix.
export const showKeys = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
