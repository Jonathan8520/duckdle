// Traductions de l'interface.
//
// Les textes vivent dans src/i18n/<langue>.json. Le français est la langue source et sert
// de repli pour toute clé absente. Un message peut être une chaîne ou un objet de pluriels
// ({ one, other, few, many… }) choisi avec Intl.PluralRules selon {n}.

import source from "../i18n/fr.json";

export const LANGS = [
  { code: "fr", name: "Français", locale: "fr-FR" },
  { code: "en", name: "English", locale: "en-GB" },
  { code: "it", name: "Italiano", locale: "it-IT" },
  { code: "de", name: "Deutsch", locale: "de-DE" },
  { code: "es", name: "Español", locale: "es-ES" },
  { code: "pt", name: "Português", locale: "pt-BR" },
  { code: "nl", name: "Nederlands", locale: "nl-NL" },
  { code: "da", name: "Dansk", locale: "da-DK" },
  { code: "nb", name: "Norsk", locale: "nb-NO" },
  { code: "sv", name: "Svenska", locale: "sv-SE" },
  { code: "fi", name: "Suomi", locale: "fi-FI" },
] as const;

export type Lang = (typeof LANGS)[number];
export type LangCode = Lang["code"];
type Message = string | Record<string, string>;
type Dict = Record<string, Message>;
export type Vars = Record<string, string | number>;

const STORAGE_KEY = "coup-de-patte:lang";
// Codes de navigateur rattachés à une langue proposée.
const ALIASES: Record<string, LangCode> = { no: "nb", nn: "nb", "pt-br": "pt", "pt-pt": "pt" };
const loaders = import.meta.glob<{ default: Dict }>(["../i18n/*.json", "!../i18n/fr.json"]);

const FR = source as Dict;

const i18n = $state({ lang: LANGS[0] as Lang, messages: FR as Dict });
let rules = new Intl.PluralRules(LANGS[0].locale);
let numbers = new Intl.NumberFormat(LANGS[0].locale);

export function findLang(code: string | null | undefined): Lang | null {
  if (!code) return null;
  const lower = code.toLowerCase();
  const short = ALIASES[lower] || ALIASES[lower.split("-")[0]] || lower.split("-")[0];
  return LANGS.find((l) => l.code === lower) || LANGS.find((l) => l.code === short) || null;
}

function detect(): Lang {
  const fromUrl = findLang(new URLSearchParams(location.search).get("lang"));
  if (fromUrl) return fromUrl;
  try {
    const saved = findLang(localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch {
    /* stockage indisponible */
  }
  for (const code of navigator.languages || [navigator.language]) {
    const lang = findLang(code);
    if (lang) return lang;
  }
  return findLang("en")!;
}

async function fetchMessages(code: LangCode): Promise<Dict> {
  if (code === "fr") return FR;
  const load = loaders[`../i18n/${code}.json`];
  if (!load) return FR;
  return (await load()).default;
}

function use(lang: Lang, dict: Dict): void {
  rules = new Intl.PluralRules(lang.locale);
  numbers = new Intl.NumberFormat(lang.locale);
  i18n.lang = lang;
  i18n.messages = dict;
  document.documentElement.lang = lang.code;
  document.title = t("app.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("app.description"));
}

export async function initI18n(): Promise<void> {
  const lang = detect();
  use(lang, await fetchMessages(lang.code).catch(() => FR));
}

export async function setLang(code: string): Promise<void> {
  const lang = findLang(code) || LANGS[0];
  const dict = await fetchMessages(lang.code);
  use(lang, dict);
  try {
    localStorage.setItem(STORAGE_KEY, lang.code);
  } catch {
    /* le choix ne sera pas retenu */
  }
}

export const lang = (): LangCode => i18n.lang.code;
export const langName = (): string => i18n.lang.name;
export const locale = (): string => i18n.lang.locale;
export const formatNumber = (n: number): string => (i18n.lang, numbers.format(n));
export const has = (key: string): boolean => key in i18n.messages || key in FR;

function pickPlural(message: Message, n: unknown): string {
  if (typeof message !== "object" || message === null) return message;
  const category = typeof n === "number" ? rules.select(n) : "other";
  return message[category] ?? message.other ?? Object.values(message)[0];
}

function raw(key: string, vars?: Vars): string {
  const message = i18n.messages[key] ?? FR[key];
  if (message === undefined) {
    if (import.meta.env.DEV) console.warn(`Traduction manquante : ${key}`);
    return key;
  }
  return pickPlural(message, vars?.n);
}

function show(value: unknown): string {
  return typeof value === "number" ? numbers.format(value) : String(value ?? "");
}

// Typographie française : espace insécable avant « : ; ! ? » et à l'intérieur des guillemets.
export function typography(text: string): string {
  if (i18n.lang.code !== "fr") return text;
  return text.replace(/ ([:;!?»])/g, " $1").replace(/« /g, "« ");
}

// Texte simple : t("home.record", { n: 1240 })
export function t(key: string, vars: Vars = {}): string {
  return typography(raw(key, vars).replace(/\{(\w+)\}/g, (_, name: string) => show(vars[name])));
}

// Texte mêlé d'éléments (liens, gras) : morceaux de texte et noms de variables, que le
// composant <Rich> remplace par des extraits Svelte.
export type Part = { text: string } | { slot: string };
export function parts(key: string, vars: Vars = {}): Part[] {
  const out: Part[] = [];
  const text = raw(key, vars);
  let last = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    const offset = match.index ?? 0;
    if (offset > last) out.push({ text: typography(text.slice(last, offset)) });
    const name = match[1];
    if (name in vars) out.push({ text: show(vars[name]) });
    else out.push({ slot: name });
    last = offset + match[0].length;
  }
  if (last < text.length) out.push({ text: typography(text.slice(last)) });
  return out;
}

// Titre entre guillemets, à la façon de chaque langue.
// Certains titres d'Inducks portent déjà leurs guillemets : on les retire pour ne pas les doubler.
export function quote(text: string): string {
  const bare = String(text).trim().replace(/^["“”„«»]\s*(.*?)\s*["“”«»]$/, "$1");
  return t("quote", { text: bare });
}

export function countryName(code: string | null | undefined, style: "long" | "short" = "long"): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale()], { type: "region", style }).of(code.toUpperCase()) || "";
  } catch {
    return code.toUpperCase();
  }
}

export function listFormat(items: string[]): string {
  try {
    return new Intl.ListFormat(locale(), { type: "conjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function formatDate(key: string, options: Intl.DateTimeFormatOptions): string {
  const id = `${locale()}|${JSON.stringify(options)}`;
  if (!dateFormats.has(id)) dateFormats.set(id, new Intl.DateTimeFormat(locale(), options));
  const [y, m, d] = key.split("-").map(Number);
  const format = dateFormats.get(id)!;
  const date = new Date(y, m - 1, d);
  // En français, le premier du mois s'écrit « 1er ».
  if (d === 1 && options.day === "numeric" && locale().startsWith("fr")) {
    return format
      .formatToParts(date)
      .map((part) => (part.type === "day" ? `${part.value}er` : part.value))
      .join("");
  }
  return format.format(date);
}

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
}

// Les données ne se chargent pas : sans réseau, on le dit plutôt qu'un message de préparation.
export function orOffline(text: string): string {
  return typeof navigator !== "undefined" && navigator.onLine === false ? t("problem.offline") : text;
}
