// Duckdle en ligne (Supabase) : les comptes, qui gardent la progression, et un compteur anonyme de
// parties.
//
// Tout est facultatif : sans réseau, ou si Supabase ne répond pas, le jeu continue en local. La
// bibliothèque (54 Ko) n'est chargée que pour un joueur connecté, ou qui se connecte.

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { lang } from "./i18n.svelte";
import type { GameId } from "./minis";
import { blank, getAccount, setAccount, replaceState, onChange } from "./store";
import { syncProgress } from "./sync";

export const SUPABASE_URL = "https://jzzpyknxuueiynyugiox.supabase.co";
// Clé publique : faite pour être dans le site, elle ne donne accès qu'aux fonctions prévues.
const SUPABASE_KEY = "sb_publishable_nMWd8aKhXrnJjy5JSLam0A_QUnMHVKH";
const SESSION_KEY = "duckdle:auth";
const query = new URLSearchParams(location.search);
// Contrôles automatiques sur le site publié (?test) : leurs parties ne sont pas comptées.
const TEST = query.has("test");
// Sans réseau du tout (tests de bout en bout) : ?offline.
const OFFLINE = query.has("offline");

let clientPromise: Promise<SupabaseClient> | null = null;

export function client(): Promise<SupabaseClient> {
  if (OFFLINE) return Promise.reject(new Error("hors ligne"));
  clientPromise ||= import("@supabase/supabase-js")
    .then(({ createClient }) => {
      const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: SESSION_KEY },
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

// Un joueur déjà connecté : la bibliothèque se charge quand le navigateur souffle, sans retarder
// l'affichage. Les autres n'en ont pas besoin.
export function resumeSession(): void {
  let known = false;
  try {
    known = localStorage.getItem(SESSION_KEY) !== null;
  } catch {
    /* pas de stockage, donc pas de compte */
  }
  if (!known) {
    session.ready = true;
    return;
  }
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

// ------------------------------------------------------------------ compteur

// Un jeu fini ajoute un à un compteur : quel jeu, quel genre de partie, quelle langue, combien de
// bonnes réponses. Rien sur le joueur, et rien n'est relu ici.
export function countPlay(game: GameId, kind: "today" | "past" | "endless", score: number): void {
  if (OFFLINE || TEST) return;
  fetch(`${SUPABASE_URL}/rest/v1/rpc/count_play`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ game, kind, lang: lang(), score }),
  }).catch(() => {});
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

// Tout ce qui a été joué ici est-il dans le compte ?
function allSent(): boolean {
  const account = getAccount();
  return account.owner === session.user?.id && !account.linking && !account.pending.length && !account.dirty;
}

// Oublie la session sur cet appareil. Hors ligne avec une session expirée, Supabase rend une erreur
// et la garde : le compte se serait reconnecté tout seul au retour du réseau.
async function forget(): Promise<void> {
  const sb = await client();
  const failed = await sb.auth.signOut({ scope: "local" }).then((result) => result?.error, (error: unknown) => error);
  if (!failed) return;
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* stockage interdit : rien n'y était */
  }
}

// Déconnexion : la progression reste dans le compte et quitte cet appareil. Si elle n'y est pas
// encore tout entière et que l'envoi échoue, rien ne bouge et la réponse est fausse : effacer
// l'appareil perdrait ces parties pour de bon.
export async function signOut(): Promise<boolean> {
  // Deux essais : un envoi déjà en route peut être parti avant la dernière partie.
  for (let i = 0; i < 2 && !allSent(); i += 1) await sync();
  if (!allSent()) return false;
  await forget();
  setAccount(null);
  replaceState(blank());
  session.user = null;
  session.sync = "idle";
  return true;
}

export async function deleteAccount(): Promise<void> {
  await rpc("delete_account");
  await forget();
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

// Après chaque réponse, une synchronisation un peu plus tard (plusieurs réponses d'affilée = un envoi).
let timer: ReturnType<typeof setTimeout> | undefined;
onChange(() => {
  if (!session.user) return;
  clearTimeout(timer);
  timer = setTimeout(sync, 1500);
});
