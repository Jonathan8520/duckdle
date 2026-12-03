// Une partie : huit cases, neuf dessinateurs, quinze secondes par case.
//
// Le moteur ne touche pas au DOM (sauf pour charger les images) : l'écran de jeu lit son
// état réactif et lui transmet les gestes du joueur.

import { imageUrl, type Item } from "./data.svelte";
import type { GameSetup } from "./setup";
import type { RoundResult } from "./store";

export const ROUND_MS = 15000;
export const BONUS_MS = 7500;
const LOAD_TIMEOUT_MS = 15000;
// Images préchargées en même temps : sur un réseau lent, la prochaine case ne partage pas
// la bande passante avec toutes les autres.
const PRELOAD_AT_ONCE = 2;

export type Phase = "idle" | "loading" | "ready" | "playing" | "paused" | "answered" | "done" | "failed" | "gone";

export interface Prepared { item: Item; img: HTMLImageElement }
export interface Result extends RoundResult { item: Item; elapsed: number }

export function scoreFor(correct: boolean, elapsed: number): { base: number; bonus: number } {
  if (!correct) return { base: 0, bonus: 0 };
  const bonus = elapsed < BONUS_MS ? Math.round(100 * (1 - elapsed / BONUS_MS)) : 0;
  return { base: 100, bonus };
}

export function loadImage(src: string, timeout = LOAD_TIMEOUT_MS): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.alt = "";
    const timer = setTimeout(() => {
      // Le téléchargement est abandonné, pour ne pas ralentir les images suivantes.
      img.onload = img.onerror = null;
      img.removeAttribute("src");
      reject(new Error("délai dépassé"));
    }, timeout);
    img.onload = () => {
      clearTimeout(timer);
      if (img.naturalWidth < 120 || img.naturalHeight < 120) reject(new Error("image trop petite"));
      else img.decode().catch(() => {}).then(() => resolve(img));
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error("image introuvable"));
    };
    img.src = src;
  });
}

export interface EngineHooks {
  // Appelé au début de chaque case (avant le chargement).
  onRound?: (index: number) => void;
  // Appelé après chaque réponse (ou case passée), avec tous les résultats.
  onRoundEnd?: (results: Result[]) => void;
  onFinish?: (score: number, results: Result[]) => void;
}

export class Engine {
  phase = $state<Phase>("idle");
  index = $state(-1);
  score = $state(0);
  results = $state.raw<Result[]>([]);
  // Dessinateur -> numéro de la case où il était la réponse.
  used = $state.raw<Record<string, number>>({});
  current = $state.raw<Prepared | null>(null);
  // Réponse donnée à la case en cours (null : temps écoulé).
  lastGuess = $state<string | null>(null);
  loadingSlow = $state(false);

  readonly setup: GameSetup;
  private hooks: EngineHooks;
  private images: (Promise<Prepared> | null)[] = [];
  private preloading = 0;
  private startedAt = 0;
  private pausedAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(setup: GameSetup, hooks: EngineHooks = {}) {
    this.setup = setup;
    this.hooks = hooks;
  }

  get total(): number {
    return this.setup.rounds.length;
  }

  get zen(): boolean {
    return Boolean(this.setup.zen);
  }

  get last(): boolean {
    return this.index === this.total - 1;
  }

  // Partie commencée et pas encore finie : la quitter demande confirmation.
  inProgress(): boolean {
    return this.index >= 0 && !["done", "gone", "failed"].includes(this.phase);
  }

  elapsed(): number {
    if (this.phase === "paused") return this.pausedAt - this.startedAt;
    if (this.phase !== "playing") return 0;
    return performance.now() - this.startedAt;
  }

  // Charge l'image d'une case ; si elle ne vient pas, prend une autre case du même dessinateur.
  private prepare(i: number, attempts = 4): Promise<Prepared> {
    const existing = this.images[i];
    if (existing) return existing;
    const round = this.setup.rounds[i];
    const tried = new Set<string>();
    const attempt = async (item: Item): Promise<Prepared> => {
      tried.add(item.id);
      try {
        return { item, img: await loadImage(imageUrl(item)) };
      } catch (error) {
        const spares = (this.setup.spares.get(item.artist) || []).filter((x) => !tried.has(x.id));
        // Même dessinateur, autre case : la partie reste jouable si une image manque.
        if (spares.length && tried.size < attempts && this.phase !== "gone") return attempt(spares[Math.floor(Math.random() * spares.length)]);
        throw error;
      }
    };
    const promise = attempt(round);
    promise.catch(() => {});
    this.images[i] = promise;
    return promise;
  }

  // Préchargement des cases suivantes, dans l'ordre et quelques-unes à la fois.
  private preload(): void {
    for (let i = this.index + 1; i < this.total && this.preloading < PRELOAD_AT_ONCE; i++) {
      if (this.phase === "gone") return;
      if (this.images[i]) continue;
      this.preloading += 1;
      this.prepare(i)
        .catch(() => {})
        .finally(() => {
          this.preloading -= 1;
          this.preload();
        });
    }
  }

  // Image d'une case au moment de la jouer. Si le préchargement a échoué, une dernière
  // tentative : le réseau a pu revenir entre-temps.
  private async load(i: number): Promise<Prepared> {
    try {
      return await this.prepare(i);
    } catch {
      if (this.phase === "gone") throw new Error("partie quittée");
      this.images[i] = null;
      return this.prepare(i, 1);
    }
  }

  // Partie quittée pendant une attente (méthode : TypeScript ne doit pas figer l'état).
  private gone(): boolean {
    return this.phase === "gone";
  }

  async start(): Promise<void> {
    this.phase = "loading";
    try {
      await this.prepare(0);
    } catch {
      if (!this.gone()) this.phase = "failed";
      return;
    }
    if (this.gone()) return;
    this.preload();
    this.phase = "ready";
  }

  // Les images de la première case n'arrivaient pas : on retente depuis le début.
  retry(): Promise<void> {
    this.images = [];
    return this.start();
  }

  async round(i: number): Promise<void> {
    if (this.gone() || this.phase === "done") return;
    this.index = i;
    this.lastGuess = null;
    this.phase = "loading";
    this.hooks.onRound?.(i);
    if (this.gone()) return;
    const slow = setTimeout(() => (this.loadingSlow = true), 300);
    this.preload();
    let prepared: Prepared;
    try {
      prepared = await this.load(i);
    } catch {
      clearTimeout(slow);
      this.loadingSlow = false;
      if (this.gone()) return;
      // Case impossible à charger : on passe, sans pénalité, et son dessinateur est retiré.
      const item = this.setup.rounds[i];
      this.results = [...this.results, { itemId: item.id, answer: item.artist, guess: null, correct: false, skipped: true, base: 0, bonus: 0, elapsed: 0, item }];
      this.used = { ...this.used, [item.artist]: i + 1 };
      this.hooks.onRoundEnd?.(this.results);
      if (i + 1 < this.total) return this.round(i + 1);
      return this.finish();
    }
    clearTimeout(slow);
    this.loadingSlow = false;
    if (this.gone()) return;
    this.current = prepared;
    this.phase = "playing";
    this.startedAt = performance.now();
    this.arm();
  }

  // Le temps écoulé déclenche la réponse vide (sauf en entraînement).
  private arm(): void {
    clearTimeout(this.timer);
    if (this.zen) return;
    const left = ROUND_MS - this.elapsed();
    this.timer = setTimeout(() => {
      if (this.phase === "playing" && this.elapsed() >= ROUND_MS - 5) this.guess(null);
      else if (this.phase === "playing") this.arm();
    }, Math.max(0, left));
  }

  guess(code: string | null): Result | null {
    if (this.phase !== "playing" || !this.current) return null;
    if (code && this.used[code]) return null;
    clearTimeout(this.timer);
    // Arrondi à la milliseconde : la base recalcule le score à partir de ce temps.
    const elapsed = Math.round(Math.min(this.elapsed(), ROUND_MS));
    const { item } = this.current;
    const answer = item.artist;
    const correct = code === answer;
    const { base, bonus } = this.zen ? { base: correct ? 100 : 0, bonus: 0 } : scoreFor(correct, elapsed);
    const result: Result = { itemId: item.id, answer, guess: code, correct, timeout: code === null, base, bonus, elapsed, item };
    this.results = [...this.results, result];
    this.used = { ...this.used, [answer]: this.index + 1 };
    this.lastGuess = code;
    if (correct) this.score += base + bonus;
    this.phase = "answered";
    this.hooks.onRoundEnd?.(this.results);
    return result;
  }

  next(): void {
    if (this.phase !== "answered") return;
    if (this.index + 1 < this.total) this.round(this.index + 1);
    else this.finish();
  }

  finish(): void {
    if (this.phase === "gone" || this.phase === "done") return;
    clearTimeout(this.timer);
    this.phase = "done";
    this.hooks.onFinish?.(this.score, this.results);
  }

  pause(): void {
    if (this.phase !== "playing") return;
    this.pausedAt = performance.now();
    this.phase = "paused";
    clearTimeout(this.timer);
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.startedAt += performance.now() - this.pausedAt;
    this.phase = "playing";
    this.arm();
  }

  destroy(): void {
    clearTimeout(this.timer);
    this.phase = "gone";
  }
}
