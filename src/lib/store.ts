// Progression du joueur : gardée dans le navigateur, et dans son compte s'il est connecté.
//
// Les clés de stockage gardent l'ancien nom du jeu (« coup-de-patte ») : c'est là que les
// progressions existantes sont enregistrées, il ne faut pas les renommer.
//
// Jusqu'en décembre 2026, « Qui a dessiné ? » était un jeu à part, avec des modes, des points et un
// défi par jour. Ses résultats (modes, daily, archives, seen) restent dans la progression : rien
// n'est effacé. Il n'en sert plus que les jours joués, pour la série, et les dessinateurs reconnus.

import { ROUNDS, type GameId } from "./minis";
import { FIRST_EDITION } from "./first";

export const KEY = "coup-de-patte:v1";
// Lien avec un compte : propriétaire, version en ligne lue en dernier, réponses pas encore envoyées.
export const ACCOUNT_KEY = "coup-de-patte:account";
const SEEN_LIMIT = 400;

// skip : planche passée parce que son image ne se chargeait pas (ni juste ni fausse).
// fast et time : trouvée vite, temps écoulé (anciennes parties chronométrées).
export type Mark = "fast" | "ok" | "ko" | "time" | "skip";

export interface ModeStats { played: number; best: number; total: number; correct: number; rounds: number; fast: number }
export interface ArtistStats { seen: number; right: number }
export interface DayResult { score: number; mode: string; marks: Mark[]; picks?: (string | null)[]; points?: number[]; partial?: boolean; started?: number }
// Un jeu de l'édition d'un jour.
export interface MiniResult {
  marks: Mark[];
  // Fini un autre jour que le sien : il ne compte pas pour la série.
  late?: boolean;
  // Réponse donnée à chaque manche (rang de la planche, du titre, du nom, ou place dans la
  // frise). Absent des parties d'avant : on ne sait alors dire que juste ou faux.
  picks?: (number | null)[];
  // Le bon titre : langue des planches jouées, qui ne sont pas les mêmes d'une langue à l'autre.
  lang?: string;
}
export interface State {
  v: 1;
  modes: Record<string, ModeStats>;
  // Combien de fois chaque dessinateur était la réponse, et combien de fois il a été reconnu.
  artists: Record<string, ArtistStats>;
  daily: Record<string, DayResult>;
  archives: Record<string, DayResult>;
  seen: string[];
  minis: Record<string, Partial<Record<GameId, MiniResult>>>;
  // Records des parties sans fin.
  arcade: Partial<Record<GameId, number>>;
}

// Ce qu'un appareil lié à un compte garde jusqu'au prochain envoi, pour l'ajouter à la version en
// ligne sans rien compter deux fois : une réponse à « Qui a dessiné ? »…
export interface Answer { kind: "answer"; artist: string; right: boolean }
// … ou une partie de l'ancien jeu, restée en attente depuis.
export interface OldGame {
  kind: "mode" | "daily" | "archive" | "challenge";
  mode: string;
  day: string | null;
  score: number;
  results: { itemId: string; answer: string; guess: string | null; correct: boolean; timeout?: boolean; skipped?: boolean; base: number; bonus: number }[];
}
export type Pending = Answer | OldGame;

export interface Account { owner: string | null; base: string | null; pending: Pending[]; linking: boolean; dirty: number }

export function blank(): State {
  return { v: 1, modes: {}, artists: {}, daily: {}, archives: {}, seen: [], minis: {}, arcade: {} };
}

let state: State | null = null;
// Ce qui est enregistré ici (la synchronisation l'envoie).
const listeners = new Set<() => void>();
// Tout changement, y compris venu du compte ou d'un autre onglet (les écrans se redessinent).
const watchers = new Set<() => void>();
const changed = () => watchers.forEach((fn) => fn());

export function watchState(fn: () => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Rend faux si rien n'a pu être écrit (navigation privée, stockage plein) : la partie reste jouable.
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

// Un état venu d'ailleurs (ancienne version, compte en ligne) complété des champs manquants.
export function normalize(raw: unknown): State {
  const s = { ...blank(), ...(isObject(raw) ? raw : {}) } as State;
  for (const key of ["modes", "artists", "daily", "archives", "minis", "arcade"] as const) if (!isObject(s[key])) (s as unknown as Record<string, unknown>)[key] = {};
  if (!Array.isArray(s.seen)) s.seen = [];
  s.v = 1;
  return s;
}

function load(): State {
  if (!state) state = normalize(read(KEY, null));
  return state;
}

// Un autre onglet vient d'écrire : on relira au prochain accès, plutôt que d'écraser sa
// progression avec la version gardée en mémoire ici.
globalThis.addEventListener?.("storage", (event: StorageEvent) => {
  if (event.key === KEY || event.key === null) {
    state = null;
    changed();
  }
});

function save(): void {
  write(KEY, state);
}

// Prévient la synchronisation que la progression vient d'avancer ici.
export function onChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState(): State {
  return load();
}

// ------------------------------------------------------------------ jouer

// Tout changement local : enregistré, noté pour le compte, annoncé aux écrans.
function touched(entry?: Pending): void {
  save();
  const account = getAccount();
  if (account.owner) {
    if (entry) account.pending.push(entry);
    else account.dirty += 1;
    setAccount(account);
  }
  listeners.forEach((fn) => fn());
  changed();
}

const found = (result: MiniResult): number => result.marks.filter((m) => m === "ok" || m === "fast").length;
// Le résultat à garder entre deux : le plus avancé, puis celui qui a le plus de bonnes réponses, puis
// celui qui a gardé les réponses données (un appareil resté sur l'ancienne version les perd).
const better = (a: MiniResult, b: MiniResult): boolean =>
  a.marks.length > b.marks.length || (a.marks.length === b.marks.length && (found(a) > found(b) || (found(a) === found(b) && !!a.picks && !b.picks)));

const finished = (id: GameId, r: MiniResult | undefined): boolean => !!r && r.marks.length >= ROUNDS[id];

// Un jeu avance d'une manche : enregistré aussitôt, pour le reprendre là où il en était. Une édition
// passée se rejoue : le meilleur résultat reste. Un jeu fini le jour même le reste, rejoué ou non.
export function saveMini(day: string, id: GameId, result: MiniResult): void {
  const s = load();
  const known = s.minis[day]?.[id];
  if (known && !better(result, known)) return;
  const { late, ...rest } = structuredClone(result);
  s.minis[day] = { ...s.minis[day], [id]: { ...rest, ...((finished(id, known) ? known!.late : late) ? { late: true } : {}) } };
  touched();
}

// Record d'une partie sans fin ; rend le précédent.
export function saveArcade(id: GameId, score: number): number {
  const s = load();
  const before = s.arcade[id] ?? 0;
  if (score > before) {
    s.arcade[id] = score;
    touched();
  }
  return before;
}

// Une réponse à « Qui a dessiné ? », pour savoir qui l'on reconnaît.
export function recordAnswer(artist: string, right: boolean): void {
  const entry: Answer = { kind: "answer", artist, right };
  applyPending(load(), entry);
  touched(entry);
}

function countArtist(s: State, code: string, right: boolean): void {
  const a = (s.artists[code] ||= { seen: 0, right: 0 });
  a.seen += 1;
  if (right) a.right += 1;
}

// Ajoute à un état ce qui attendait d'être envoyé.
export function applyPending(s: State, entry: Pending): State {
  if (entry.kind === "answer") {
    countArtist(s, entry.artist, entry.right);
    return s;
  }
  const { kind, mode, day, score, results } = entry;
  const m = (s.modes[mode] ||= { played: 0, best: 0, total: 0, correct: 0, rounds: 0, fast: 0 });
  m.played += 1;
  m.best = Math.max(m.best, score);
  m.total += score;
  for (const r of results) {
    if (r.skipped) continue;
    m.rounds += 1;
    if (r.correct) m.correct += 1;
    if (r.bonus >= 50) m.fast += 1;
    countArtist(s, r.answer, r.correct);
    s.seen.push(r.itemId);
  }
  s.seen = s.seen.slice(-SEEN_LIMIT);
  const result: DayResult = {
    score,
    mode,
    marks: results.map((r) => (r.skipped ? "skip" : !r.correct ? (r.timeout ? "time" : "ko") : r.bonus >= 50 ? "fast" : "ok")),
    picks: results.map((r) => r.guess || null),
    points: results.map((r) => (r.correct ? (r.base || 100) + (r.bonus || 0) : 0)),
  };
  if (kind === "daily" && day && (!s.daily[day] || s.daily[day].partial)) s.daily[day] = result;
  if (kind === "archive" && day && (s.archives[day]?.score ?? -1) < score) s.archives[day] = result;
  return s;
}

// ------------------------------------------------------------------ série

// Un jour compte pour la série dès qu'un des jeux de son édition a été fini ce jour-là. Avant les
// éditions, il suffisait d'en commencer un : les séries d'alors restent ce qu'elles étaient.
export function playedOn(s: State, day: string): boolean {
  const minis = Object.entries(s.minis[day] ?? {}) as [GameId, MiniResult][];
  if (day < FIRST_EDITION) return Boolean(s.daily[day]) || minis.some(([, r]) => !r.late && r.marks.length > 0);
  // Un défi fini sur l'ancienne version, encore ouverte quelque part, compte aussi.
  return Boolean(s.daily[day] && !s.daily[day].partial) || minis.some(([id, r]) => !r.late && finished(id, r));
}

export function dailyStreak(todayKey: string, previousKey: (key: string) => string): number {
  const s = load();
  let streak = 0;
  let key: string | null = playedOn(s, todayKey) ? todayKey : previousKey(todayKey);
  while (key && playedOn(s, key)) {
    streak += 1;
    key = previousKey(key);
  }
  return streak;
}

export function bestStreak(previousKey: (key: string) => string): number {
  const s = load();
  const days = [...new Set([...Object.keys(s.daily), ...Object.keys(s.minis)])].filter((day) => playedOn(s, day)).sort();
  let best = 0;
  let run = 0;
  days.forEach((day, i) => {
    run = i > 0 && previousKey(day) === days[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

// ------------------------------------------------------------------ fusion et compte

// Additionne les compteurs de source dans target (progression invitée rattachée à un compte).
export function addCounters(target: State, source: State): State {
  for (const [id, m] of Object.entries(source.modes)) {
    const t = (target.modes[id] ||= { played: 0, best: 0, total: 0, correct: 0, rounds: 0, fast: 0 });
    for (const key of ["played", "total", "correct", "rounds", "fast"] as const) t[key] += m[key] || 0;
    t.best = Math.max(t.best, m.best || 0);
  }
  for (const [code, a] of Object.entries(source.artists)) {
    const t = (target.artists[code] ||= { seen: 0, right: 0 });
    t.seen += a.seen || 0;
    t.right += a.right || 0;
  }
  return target;
}

// Réunit les jeux joués et les records, sans rien compter deux fois.
export function mergeMaps(target: State, source: State): State {
  for (const [day, result] of Object.entries(source.daily)) {
    const known = target.daily[day];
    // Un défi fini l'emporte sur un défi interrompu ; entre deux interrompus, le plus avancé.
    const further = (result.marks?.length || 0) > (known?.marks?.length || 0);
    if (!known || (known.partial && (!result.partial || further))) target.daily[day] = result;
  }
  for (const [day, result] of Object.entries(source.archives)) {
    const known = target.archives[day];
    if (!known || known.score < result.score) target.archives[day] = result;
  }
  for (const [day, games] of Object.entries(source.minis)) {
    for (const [id, result] of Object.entries(games) as [GameId, MiniResult][]) {
      const known = target.minis[day]?.[id];
      const { late: _, ...best } = known && !better(result, known) ? known : result;
      // Un jeu fini le jour même sur un des deux appareils le reste.
      const late = finished(id, best) ? ![known, result].some((r) => finished(id, r) && !r!.late) : (known && best.marks === known.marks ? known : result).late;
      target.minis[day] = { ...target.minis[day], [id]: { ...best, ...(late ? { late: true } : {}) } };
    }
  }
  for (const [id, best] of Object.entries(source.arcade) as [GameId, number][]) target.arcade[id] = Math.max(target.arcade[id] ?? 0, best || 0);
  const seen = new Set(target.seen);
  for (const id of source.seen) if (!seen.has(id)) target.seen.push(id);
  if (target.seen.length > SEEN_LIMIT) target.seen = target.seen.slice(-SEEN_LIMIT);
  return target;
}

export function replaceState(next: unknown): void {
  state = normalize(next);
  save();
  changed();
}

// Le lien avec le compte quand il n'a pas pu être écrit : sans lui, chaque envoi se croirait le
// premier et rajouterait toute la progression au compte.
let link: Partial<Account> | null = null;

export function getAccount(): Account {
  const a = link ?? read<Partial<Account> | null>(ACCOUNT_KEY, null);
  // dirty : changements locaux qui se réunissent sans se compter (jeux du jour, records).
  return { owner: a?.owner || null, base: a?.base || null, pending: Array.isArray(a?.pending) ? a.pending : [], linking: !!a?.linking, dirty: a?.dirty || 0 };
}

export function setAccount(account: Partial<Account> | null): void {
  link = null;
  if (!account?.owner) {
    try {
      localStorage.removeItem(ACCOUNT_KEY);
    } catch {
      /* rien à faire */
    }
    return;
  }
  if (!write(ACCOUNT_KEY, account)) link = structuredClone(account);
}
