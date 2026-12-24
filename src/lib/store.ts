// Progression du joueur : gardée dans le navigateur, et dans son compte s'il est connecté.
//
// Les clés de stockage gardent l'ancien nom du jeu (« coup-de-patte ») : c'est là que les
// progressions existantes sont enregistrées, il ne faut pas les renommer.

export const KEY = "coup-de-patte:v1";
// Lien avec un compte : propriétaire, version en ligne lue en dernier, parties pas encore envoyées.
export const ACCOUNT_KEY = "coup-de-patte:account";
// Défis du jour joués sur cet appareil, à part de la progression : ils restent après une
// déconnexion ou la suppression du compte, pour qu'on ne puisse pas rejouer le défi du jour.
export const PLAYED_KEY = "duckdle:played";
const PLAYED_DAYS = 7;
const SEEN_LIMIT = 400;

// skip : case passée parce que son image ne se chargeait pas (ni juste ni fausse).
export type Mark = "fast" | "ok" | "ko" | "time" | "skip";
export type GameKind = "mode" | "daily" | "archive" | "challenge";

export interface ModeStats { played: number; best: number; total: number; correct: number; rounds: number; fast: number }
export interface ArtistStats { seen: number; right: number }
// started : dernière case commencée d'un défi en cours (pour le reprendre là où il en était).
export interface DayResult { score: number; mode: string; marks: Mark[]; picks?: (string | null)[]; points?: number[]; partial?: boolean; started?: number }
// Un petit jeu de l'édition du jour. late : rejoué plus tard (il ne compte pas pour la série).
export type MiniKey = "odd" | "line" | "title";
export interface MiniResult { marks: Mark[]; late?: boolean }
export interface State {
  v: 1;
  modes: Record<string, ModeStats>;
  artists: Record<string, ArtistStats>;
  daily: Record<string, DayResult>;
  archives: Record<string, DayResult>;
  seen: string[];
  minis: Record<string, Partial<Record<MiniKey, MiniResult>>>;
  // Records des parties sans fin.
  arcade: Partial<Record<MiniKey, number>>;
}

export interface RoundResult {
  itemId: string;
  answer: string;
  guess: string | null;
  correct: boolean;
  timeout?: boolean;
  skipped?: boolean;
  base: number;
  bonus: number;
  elapsed?: number;
}

export interface GameRecord { kind: GameKind; mode: string; day: string | null; score: number; results: RoundResult[] }

export interface Account { owner: string | null; base: string | null; pending: GameRecord[]; linking: boolean; dirty: number }

// Noms affichés : clés medal.<id> des traductions.
export const MEDALS = [
  { id: "or", need: 100 },
  { id: "argent", need: 40 },
  { id: "bronze", need: 10 },
] as const;
export type Medal = (typeof MEDALS)[number];

export function blank(): State {
  return { v: 1, modes: {}, artists: {}, daily: {}, archives: {}, seen: [], minis: {}, arcade: {} };
}

let state: State | null = null;
// Parties et défis enregistrés ici (la synchronisation les envoie).
const listeners = new Set<(entry: unknown) => void>();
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

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* navigation privée ou stockage plein : la partie reste jouable */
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

// Prévient (synchronisation, écrans) qu'une partie vient d'être enregistrée.
export function onChange(fn: (entry: unknown) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState(): State {
  return load();
}

export function seenSet(): Set<string> {
  return new Set(load().seen);
}

export function markOf(result: Pick<RoundResult, "correct" | "timeout" | "bonus" | "skipped">): Mark {
  if (result.skipped) return "skip";
  if (!result.correct) return result.timeout ? "time" : "ko";
  return result.bonus >= 50 ? "fast" : "ok";
}

// Ce qu'une partie terminée garde : de quoi la rejouer sur un autre état (synchronisation).
function compact({ kind, mode, day, score, results }: GameRecord): GameRecord {
  return {
    kind,
    mode,
    day: day || null,
    score,
    results: results.map((r) => ({
      itemId: r.itemId,
      answer: r.answer,
      guess: r.guess || null,
      correct: !!r.correct,
      timeout: !!r.timeout,
      ...(r.skipped ? { skipped: true } : {}),
      base: r.base || 0,
      bonus: r.bonus || 0,
    })),
  };
}

// Ce qu'on garde d'un défi pour le revoir : la marque, la réponse et les points de chaque case.
function details(results: RoundResult[]) {
  return {
    marks: results.map(markOf),
    picks: results.map((r) => r.guess || null),
    points: results.map((r) => (r.correct ? (r.base || 100) + (r.bonus || 0) : 0)),
  };
}

// Ajoute une partie à un état donné.
export function applyGame(s: State, { kind, mode, day, score, results }: GameRecord): State {
  const m = (s.modes[mode] ||= { played: 0, best: 0, total: 0, correct: 0, rounds: 0, fast: 0 });
  m.played += 1;
  m.best = Math.max(m.best, score);
  m.total += score;
  for (const r of results) {
    // Case passée (image introuvable) : ni vue, ni comptée.
    if (r.skipped) continue;
    m.rounds += 1;
    if (r.correct) m.correct += 1;
    if (r.bonus >= 50) m.fast += 1;
    const a = (s.artists[r.answer] ||= { seen: 0, right: 0 });
    a.seen += 1;
    if (r.correct) a.right += 1;
    s.seen.push(r.itemId);
  }
  if (s.seen.length > SEEN_LIMIT) s.seen = s.seen.slice(-SEEN_LIMIT);
  if (kind === "daily" && day && (!s.daily[day] || s.daily[day].partial)) {
    s.daily[day] = { score, mode, ...details(results) };
  }
  // Défi passé rejoué : on garde le meilleur score, sans toucher à la série.
  if (kind === "archive" && day) {
    if (!s.archives[day] || s.archives[day].score < score) s.archives[day] = { score, mode, ...details(results) };
  }
  return s;
}

export function recordGame(game: GameRecord): void {
  const s = load();
  const entry = compact(game);
  applyGame(s, entry);
  save();
  if (entry.kind === "daily" && entry.day) markPlayed(entry.day, s.daily[entry.day]);
  const account = getAccount();
  if (account.owner) {
    account.pending.push(entry);
    setAccount(account);
  }
  listeners.forEach((fn) => fn(entry));
  changed();
}

// Partie d'entraînement (sans chrono) : rien n'est compté, mais ses cases sont « déjà vues ».
export function markSeen(ids: string[]): void {
  const s = load();
  s.seen.push(...ids);
  if (s.seen.length > SEEN_LIMIT) s.seen = s.seen.slice(-SEEN_LIMIT);
  save();
}

// Progression du défi du jour, enregistrée case par case.
export function saveDailyProgress(day: string, { mode, results, started }: { mode: string; results: RoundResult[]; started: number }): void {
  const s = load();
  if (!day || (s.daily[day] && !s.daily[day].partial)) return;
  const score = results.reduce((total, r) => total + (r.correct ? r.base + r.bonus : 0), 0);
  s.daily[day] = { score, mode, ...details(results), partial: true, started };
  save();
  markPlayed(day, s.daily[day]);
  // Le compte doit l'apprendre tout de suite : un défi commencé ici puis abandonné ne doit
  // pas pouvoir se rejouer sur un autre appareil.
  const account = getAccount();
  if (account.owner) {
    account.dirty = (account.dirty || 0) + 1;
    setAccount(account);
  }
  listeners.forEach((fn) => fn({ kind: "daily", day, partial: true }));
  changed();
}

// Un petit jeu avance d'une manche : enregistré aussitôt, pour le reprendre là où il en était.
export function saveMini(day: string, id: MiniKey, marks: Mark[], late: boolean): void {
  const s = load();
  const known = s.minis[day]?.[id];
  if (known && known.marks.length >= marks.length) return;
  // Commencé le jour même, fini le lendemain : le jour reste joué.
  s.minis[day] = { ...s.minis[day], [id]: { marks: [...marks], ...((known ? known.late : late) ? { late: true } : {}) } };
  touched();
}

// Record d'une partie sans fin ; rend le précédent.
export function saveArcade(id: MiniKey, score: number): number {
  const s = load();
  const before = s.arcade[id] ?? 0;
  if (score > before) {
    s.arcade[id] = score;
    touched();
  }
  return before;
}

// Changement qui n'est pas une partie de mode : le compte l'apprend à la prochaine synchronisation.
function touched(): void {
  save();
  const account = getAccount();
  if (account.owner) {
    account.dirty = (account.dirty || 0) + 1;
    setAccount(account);
  }
  listeners.forEach((fn) => fn({ kind: "mini" }));
  changed();
}

// Un jour compte pour la série dès qu'un des jeux de son édition a été joué ce jour-là.
export function playedOn(s: State, day: string): boolean {
  return Boolean(s.daily[day]) || Object.values(s.minis[day] ?? {}).some((r) => r && !r.late && r.marks.length > 0);
}

// Cases d'un défi à afficher : celle laissée ouverte d'un défi interrompu compte déjà comme ratée.
export function shownMarks(result: Pick<DayResult, "marks" | "partial" | "started">): Mark[] {
  const marks = result.marks || [];
  return result.partial && (result.started ?? -1) >= marks.length ? [...marks, "time"] : marks;
}

export function dailyResult(day: string): DayResult | null {
  return load().daily[day] || playedHere(day);
}

// Le défi d'un jour a-t-il déjà été joué sur cet appareil ? Oui pour un invité, et pour le
// compte qui l'a joué ; un autre compte, sur un appareil partagé, garde son propre défi.
function playedHere(day: string): DayResult | null {
  const entry = read<Record<string, { result?: DayResult; owner?: string | null }>>(PLAYED_KEY, {})?.[day];
  if (!entry?.result) return null;
  const me = getAccount().owner;
  if (entry.owner && me && entry.owner !== me) return null;
  return entry.result;
}

function markPlayed(day: string, result: DayResult | undefined): void {
  if (!day || !result) return;
  const played = read<Record<string, { result: DayResult; owner: string | null }>>(PLAYED_KEY, {}) || {};
  const known = played[day]?.result;
  if (known && !known.partial && result.partial) return;
  played[day] = { result, owner: getAccount().owner };
  const kept = Object.keys(played).sort().slice(-PLAYED_DAYS);
  write(PLAYED_KEY, Object.fromEntries(kept.map((key) => [key, played[key]])));
}

// Avant de vider l'appareil (déconnexion), noter les derniers défis du jour joués.
export function rememberPlayed(): void {
  const days = Object.keys(load().daily).sort().slice(-PLAYED_DAYS);
  for (const day of days) markPlayed(day, load().daily[day]);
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

export function medalFor(correct: number): Medal | null {
  return MEDALS.find((medal) => correct >= medal.need) || null;
}

export function nextMedal(correct: number): Medal | null {
  return [...MEDALS].reverse().find((medal) => correct < medal.need) || null;
}

export function archiveResult(day: string): DayResult | null {
  return load().archives?.[day] || null;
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

// Réunit les défis joués et les cases déjà vues, sans rien compter deux fois.
export function mergeMaps(target: State, source: State): State {
  for (const [day, result] of Object.entries(source.daily)) {
    const known = target.daily[day];
    // Un défi fini l'emporte sur un défi interrompu ; entre deux interrompus, le plus avancé.
    const further = (result.marks?.length || 0) > (known?.marks?.length || 0);
    if (!known || (known.partial && (!result.partial || further))) target.daily[day] = result;
    // À égalité, une case ouverte sur l'autre appareil reste ouverte : elle comptera comme ratée.
    else if (known.partial && result.partial && !further && (result.started ?? -1) > (known.started ?? -1)) known.started = result.started;
  }
  for (const [day, result] of Object.entries(source.archives)) {
    const known = target.archives[day];
    if (!known || known.score < result.score) target.archives[day] = result;
  }
  for (const [day, games] of Object.entries(source.minis)) {
    for (const [id, result] of Object.entries(games) as [MiniKey, MiniResult][]) {
      const known = target.minis[day]?.[id];
      // Le plus avancé des deux ; un jeu commencé le jour même sur un appareil le reste.
      const best = known && known.marks.length >= result.marks.length ? known : result;
      const late = [known, result].every((r) => !r || r.late || !r.marks.length);
      target.minis[day] = { ...target.minis[day], [id]: { marks: best.marks, ...(late ? { late: true } : {}) } };
    }
  }
  for (const [id, best] of Object.entries(source.arcade) as [MiniKey, number][]) target.arcade[id] = Math.max(target.arcade[id] ?? 0, best || 0);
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

export function getAccount(): Account {
  const a = read<Partial<Account> | null>(ACCOUNT_KEY, null);
  // dirty : changements locaux qui ne sont pas des parties (défi du jour en cours) à envoyer.
  return { owner: a?.owner || null, base: a?.base || null, pending: Array.isArray(a?.pending) ? a.pending : [], linking: !!a?.linking, dirty: a?.dirty || 0 };
}

export function setAccount(account: Partial<Account> | null): void {
  if (!account?.owner) {
    try {
      localStorage.removeItem(ACCOUNT_KEY);
    } catch {
      /* rien à faire */
    }
    return;
  }
  write(ACCOUNT_KEY, account);
}
