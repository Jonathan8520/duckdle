// Duckdle en ligne (Supabase) : statistiques communes, joueurs en ligne, comptes et
// synchronisation de la progression.
//
// Tout est facultatif : sans réseau, ou si Supabase ne répond pas, le jeu continue en local
// et rien ne s'affiche. La bibliothèque n'est chargée qu'après le premier affichage.

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { lang } from "./i18n.svelte";
import { blank, getAccount, setAccount, replaceState, rememberPlayed, onChange, type GameKind, type RoundResult } from "./store";
import { syncProgress } from "./sync";

export const SUPABASE_URL = "https://jzzpyknxuueiynyugiox.supabase.co";
// Clé publique : faite pour être dans le site, elle ne donne accès qu'aux fonctions prévues.
const SUPABASE_KEY = "sb_publishable_nMWd8aKhXrnJjy5JSLam0A_QUnMHVKH";
// Parties des contrôles automatiques (adresse avec ?test) : envoyées mais jamais comptées.
const TEST = new URLSearchParams(location.search).has("test");
// Sans réseau du tout (tests de bout en bout) : ?offline.
const OFFLINE = new URLSearchParams(location.search).has("offline");
// En dessous, un pourcentage ne veut pas dire grand-chose.
export const MIN_PANEL_ATTEMPTS = 5;
export const MIN_ARTIST_ATTEMPTS = 20;

let clientPromise: Promise<SupabaseClient> | null = null;

export function client(): Promise<SupabaseClient> {
  if (OFFLINE) return Promise.reject(new Error("hors ligne"));
  clientPromise ||= import("@supabase/supabase-js")
    .then(({ createClient }) => {
      const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: "duckdle:auth" },
      });
      watchAuth(sb);
      return sb;
    })
    .catch((error) => {
      clientPromise = null;
      throw error;
    });
  return clientPromise;
}

// Charge la bibliothèque quand le navigateur souffle, sans retarder l'affichage.
export function warmUp(): void {
  const go = () => client().catch(() => {});
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 2500 });
  else setTimeout(go, 800);
}

async function rpc(name: string, args: Record<string, unknown> = {}): Promise<any> {
  const sb = await client();
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

function quietly<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((error) => {
    if (!OFFLINE) console.info("Duckdle en ligne :", error?.message || error);
    return fallback;
  });
}

// ------------------------------------------------------------------ parties et statistiques

export function submitGame({ kind, modeId, day, score, results }: { kind: GameKind; modeId: string; day: string | null; score: number; results: (RoundResult & { elapsed?: number })[] }): Promise<number | null> {
  const answers = results
    .filter((r) => !r.skipped)
    .map((r) => ({ item: r.itemId, artist: r.answer, guess: r.guess || null, correct: !!r.correct, elapsed: Math.round(r.elapsed || 0) }));
  if (!answers.length) return Promise.resolve(null);
  const game = { kind, mode: modeId, day: kind === "daily" || kind === "archive" ? day : null, score, lang: lang(), test: TEST, answers };
  return quietly(rpc("submit_game", { game }), null);
}

export interface LiveStats { games_24h: number; games_total: number; daily_players: number }
export interface DailyStats { players: number; average: number; correct: number[]; better_than: number | null }
export interface PanelStat { item: string; attempts: number; found: number }

export const liveStats = (day: string) => quietly<LiveStats | null>(rpc("live_stats", { day_key: day }), null);
export const dailyStats = (day: string, score: number | null = null) => quietly<DailyStats | null>(rpc("daily_stats", { day_key: day, my_score: score }), null);

export function panelStats(ids: string[]): Promise<Map<string, PanelStat>> {
  return quietly(
    rpc("panel_stats", { items: ids.slice(0, 50) }).then((rows: PanelStat[] | null) => new Map((rows || []).map((r) => [r.item, r]))),
    new Map(),
  );
}

let artistCache: Promise<Map<string, { attempts: number; found: number }>> | null = null;
export function artistStats(): Promise<Map<string, { attempts: number; found: number }>> {
  artistCache ||= quietly(
    rpc("artist_stats").then((rows: { artist: string; attempts: number; found: number }[] | null) => new Map((rows || []).map((r) => [r.artist, r]))),
    null,
  ).then((map) => {
    if (!map) artistCache = null;
    return map || new Map();
  });
  return artistCache;
}

// Part des joueurs qui ont trouvé une case, quand assez de monde l'a vue (0 à 100).
export function panelShare(stat: PanelStat | undefined | null): number | null {
  if (!stat || stat.attempts < MIN_PANEL_ATTEMPTS) return null;
  return Math.round((100 * stat.found) / stat.attempts);
}

// ------------------------------------------------------------------ joueurs en ligne

export const live = $state({ online: 0 });
let presence: Promise<unknown> | null = null;

// Chaque onglet ouvert compte pour un, sans identifiant gardé : une clé tirée au hasard
// à chaque visite, oubliée à la fermeture.
export function watchOnline(): void {
  if (presence || OFFLINE) return;
  presence = client()
    .then((sb) => {
      const key = Math.random().toString(36).slice(2);
      const channel = sb.channel("duckdle-online", { config: { presence: { key } } });
      channel.on("presence", { event: "sync" }, () => {
        live.online = Object.keys(channel.presenceState()).length;
      });
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED" && !document.hidden) channel.track({});
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) channel.untrack();
        else channel.track({});
      });
      return channel;
    })
    .catch(() => {
      presence = null;
    });
}

// ------------------------------------------------------------------ comptes

// Comptes par pseudo et mot de passe, sans e-mail : Supabase demande une adresse, alors
// chaque pseudo devient une adresse fictive en « .invalid » (domaine réservé, qui ne reçoit
// jamais rien). Il faut que « Confirm email » soit désactivé dans Supabase.
const ACCOUNT_DOMAIN = "duckdle.invalid";
export const PASSWORD_MIN = 6;

// Clé d'un pseudo : sans accents ni majuscules, lettres latines, chiffres, _ et -.
export function pseudoKey(pseudo: string): string | null {
  const key = String(pseudo || "").trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return /^[a-z0-9_-]{3,20}$/.test(key) ? key : null;
}

let settingsPromise: Promise<boolean> | null = null;
export function accountsOpen(): Promise<boolean> {
  if (OFFLINE) return Promise.resolve(false);
  settingsPromise ||= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((settings) => Boolean(settings.external?.email && settings.mailer_autoconfirm && !settings.disable_signup))
    .catch(() => {
      settingsPromise = null;
      return false;
    });
  return settingsPromise;
}

// Erreurs de Supabase traduites en ce que le joueur peut corriger.
function reason(error: { code?: string; message?: string } | null): string {
  const code = error?.code || "";
  const text = String(error?.message || "").toLowerCase();
  if (code === "user_already_exists" || text.includes("already registered")) return "taken";
  if (code === "weak_password" || text.includes("password should")) return "short_password";
  if (code === "invalid_credentials" || text.includes("invalid login")) return "wrong";
  if (code.includes("rate_limit") || text.includes("rate limit")) return "busy";
  return "error";
}

export async function signUp(pseudo: string, password: string): Promise<void> {
  const key = pseudoKey(pseudo);
  if (!key) throw new Error("bad_pseudo");
  if (password.length < PASSWORD_MIN) throw new Error("short_password");
  const sb = await client();
  const { data, error } = await sb.auth.signUp({ email: `${key}@${ACCOUNT_DOMAIN}`, password, options: { data: { pseudo: pseudo.trim() } } });
  if (error) throw new Error(reason(error));
  // Sans session, Supabase attend une confirmation par e-mail : les comptes ne sont pas prêts.
  if (!data.session) throw new Error("error");
}

export async function signIn(pseudo: string, password: string): Promise<void> {
  const key = pseudoKey(pseudo);
  if (!key) throw new Error("wrong");
  const sb = await client();
  const { error } = await sb.auth.signInWithPassword({ email: `${key}@${ACCOUNT_DOMAIN}`, password });
  if (error) throw new Error(reason(error));
}

export type SyncState = "idle" | "syncing" | "synced" | "error";
export const session = $state({ user: null as User | null, sync: "idle" as SyncState, ready: false });

export function pseudoOf(user: User | null): string {
  if (!user) return "";
  const meta = (user.user_metadata || {}) as { pseudo?: string };
  return meta.pseudo || String(user.email || "?").split("@")[0];
}

let welcomed: string | null = null;
function watchAuth(sb: SupabaseClient): void {
  sb.auth.onAuthStateChange((event, current) => {
    const before = session.user?.id;
    session.user = current?.user || null;
    session.ready = true;
    const user = session.user;
    if (user && user.id !== before) {
      // Attendre la fin du traitement interne de Supabase avant de l'appeler à nouveau.
      setTimeout(() => {
        sync().then((ok) => {
          if (ok && event === "SIGNED_IN" && welcomed !== user.id) {
            welcomed = user.id;
            window.dispatchEvent(new CustomEvent("duckdle:signed-in"));
          }
        });
      }, 0);
    }
    if (!user) session.sync = "idle";
  });
}

// Déconnexion : la progression reste dans le compte et quitte cet appareil. Seuls les
// derniers défis du jour restent notés, pour qu'on ne puisse pas les rejouer en invité.
export async function signOut(): Promise<void> {
  const account = getAccount();
  if (account.pending.length || account.dirty) await sync();
  const sb = await client();
  await sb.auth.signOut({ scope: "local" });
  rememberPlayed();
  setAccount(null);
  replaceState(blank());
  session.user = null;
  session.sync = "idle";
}

export async function deleteAccount(): Promise<void> {
  await rpc("delete_account");
  const sb = await client();
  await sb.auth.signOut({ scope: "local" });
  // La progression de cet appareil reste, comme celle d'un joueur sans compte.
  setAccount(null);
  session.user = null;
  session.sync = "idle";
}

// ------------------------------------------------------------------ synchronisation

let syncing: Promise<boolean> | null = null;
let again = false;

export function sync(): Promise<boolean> {
  if (!session.user) return Promise.resolve(false);
  if (syncing) {
    again = true;
    return syncing;
  }
  session.sync = "syncing";
  syncing = syncProgress(() => session.user?.id || null, rpc)
    .then(() => {
      session.sync = "synced";
      return true;
    })
    .catch((error) => {
      console.info("Synchronisation :", error?.message || error);
      session.sync = "error";
      return false;
    })
    .finally(() => {
      syncing = null;
      if (again) {
        again = false;
        sync();
      }
    });
  return syncing;
}

// Après chaque partie, une synchronisation un peu plus tard (plusieurs parties d'affilée = un envoi).
let timer: ReturnType<typeof setTimeout> | undefined;
onChange(() => {
  if (!session.user) return;
  clearTimeout(timer);
  timer = setTimeout(sync, 1500);
});
