// Noms et rangement des modes, dans la langue de l'interface.
//
// Les modes par pays et les kiosques sont générés par le pipeline : leur nom vient du nom
// du pays (Intl.DisplayNames), donc il est traduit sans rien écrire à la main.

import type { Meta, ModeInfo, ModeKind } from "./data.svelte";
import { t, has, lang, locale, countryName, listFormat } from "./i18n.svelte";

// Données antérieures aux champs kind et countries.
const LEGACY: Record<string, { kind: ModeKind; countries: string[] }> = {
  us: { kind: "country", countries: ["us"] },
  it: { kind: "country", countries: ["it"] },
  francais: { kind: "country", countries: ["fr"] },
  fr: { kind: "kiosk", countries: ["fr"] },
  egmont: { kind: "production", countries: [] },
  tous: { kind: "selection", countries: [] },
  debutant: { kind: "selection", countries: [] },
  canards: { kind: "universe", countries: [] },
  souris: { kind: "universe", countries: [] },
  classiques: { kind: "era", countries: [] },
  "annees-80-90": { kind: "era", countries: [] },
  modernes: { kind: "era", countries: [] },
};

// Ce que dit l'identifiant d'un mode, même retiré depuis (défis passés, statistiques).
function known(id: string): { kind: ModeKind; countries: string[] } | null {
  if (LEGACY[id]) return LEGACY[id];
  const match = /^(pays|lu)-([a-z]{2})$/.exec(id);
  return match ? { kind: match[1] === "pays" ? "country" : "kiosk", countries: [match[2]] } : null;
}

// Pays « de la maison » pour chaque langue : son mode et son kiosque passent en premier.
const HOME_COUNTRIES: Record<string, string[]> = {
  fr: ["fr"], en: ["us", "gb"], it: ["it"], de: ["de"], es: ["es"], pt: ["br", "pt"],
  nl: ["nl"], da: ["dk"], nb: ["no"], sv: ["se"], fi: ["fi"],
};

export function normalizeMode(mode: ModeInfo): ModeInfo {
  const legacy = known(mode.id);
  return {
    ...mode,
    kind: mode.kind || legacy?.kind || "selection",
    countries: mode.countries?.length ? mode.countries : legacy?.countries || [],
    faces: mode.faces || [],
  };
}

// Un kiosque à plusieurs pays (États-Unis et Royaume-Uni) prend leurs noms courts.
export function countryLabel(codes: string[]): string {
  const style = codes.length > 1 ? "short" : "long";
  return listFormat(codes.map((code) => countryName(code, style) || code.toUpperCase()));
}

// Nom d'un mode partout où il s'affiche : un pays de dessinateurs porte le nom du pays,
// un kiosque le dit (« Kiosque : Italie » n'est pas « Italie »).
export function modeName(mode: ModeInfo | undefined | null): string {
  if (!mode) return "";
  const m = normalizeMode(mode);
  if (m.kind === "country") return countryLabel(m.countries);
  if (m.kind === "kiosk") return t("kiosk.title", { country: countryLabel(m.countries) });
  const key = `mode.${m.id}.name`;
  return has(key) ? t(key) : m.name;
}

// Nom d'un mode d'après son seul identifiant, s'il n'est plus proposé (défi passé, statistiques).
export function modeNameById(meta: Meta | null, id: string): string {
  const found = findMode(meta, id);
  if (found) return modeName(found);
  const guess = known(id);
  if (!guess) return has(`mode.${id}.name`) ? t(`mode.${id}.name`) : "";
  return modeName({ id, ...guess, name: "", blurb: "", artists: 0, items: 0, stories: 0, faces: [] });
}

export function modeBlurb(mode: ModeInfo, meta: Meta | null): string {
  const m = normalizeMode(mode);
  if (m.kind === "kiosk") {
    const year = meta?.recentFrom || (meta?.generated ? Number(meta.generated.slice(0, 4)) - 20 : "");
    return t("kiosk.blurb", { year: String(year) });
  }
  if (m.kind === "country") return t("country.blurb", { country: countryLabel(m.countries) });
  const key = `mode.${m.id}.blurb`;
  return has(key) ? t(key) : m.blurb;
}

function homeFirst(modes: ModeInfo[]): ModeInfo[] {
  const mine = HOME_COUNTRIES[lang()] || [];
  const score = (m: ModeInfo) => (m.countries.some((c) => mine.includes(c)) ? 0 : 1);
  // Ensuite les pays les plus fournis (histoires jouables), à défaut le nombre de dessinateurs.
  const size = (m: ModeInfo) => m.stories || m.artists;
  return [...modes].sort((a, b) => score(a) - score(b) || size(b) - size(a) || modeName(a).localeCompare(modeName(b), locale()));
}

const order = (ids: string[]) => (a: ModeInfo, b: ModeInfo) => ((ids.indexOf(a.id) + 99) % 99) - ((ids.indexOf(b.id) + 99) % 99);

export interface ModeGroups {
  selection: ModeInfo[];
  universe: ModeInfo[];
  era: ModeInfo[];
  country: ModeInfo[];
  kiosk: ModeInfo[];
  production: ModeInfo[];
}

// Les modes répartis par famille, dans l'ordre d'affichage.
export function groupModes(meta: Meta): ModeGroups {
  const modes = meta.modes.map(normalizeMode);
  const of = (kind: ModeKind) => modes.filter((m) => m.kind === kind);
  return {
    selection: of("selection").sort(order(["debutant", "tous"])),
    universe: of("universe").sort(order(["canards", "souris"])),
    era: of("era").sort(order(["classiques", "annees-80-90", "modernes"])),
    country: homeFirst(of("country")),
    kiosk: homeFirst(of("kiosk")),
    production: of("production"),
  };
}

export function findMode(meta: Meta | null, id: string): ModeInfo | null {
  const m = meta?.modes.find((mode) => mode.id === id);
  return m ? normalizeMode(m) : null;
}

// Le mode proposé aujourd'hui sous un ancien identifiant (« pays-it » devenu « it ») : même
// genre, mêmes pays. Les sélections sans pays ne se devinent pas.
export function currentMode(meta: Meta | null, id: string): ModeInfo | null {
  const found = findMode(meta, id);
  if (found || !meta) return found;
  const guess = known(id);
  if (!guess?.countries.length) return null;
  const same = (codes: string[]) => [...codes].sort().join() === [...guess.countries].sort().join();
  const match = meta.modes.map(normalizeMode).find((m) => m.kind === guess.kind && same(m.countries));
  return match || null;
}

export interface Shelf { key: string; label: string; modes: ModeInfo[] }

// Le kiosque du joueur : celui du pays de sa langue. Les autres restent jouables par leur
// adresse et gardent leurs statistiques, sans encombrer l'accueil de onze kiosques voisins.
export function homeKiosk(meta: Meta | null): ModeInfo | null {
  if (!meta) return null;
  const mine = HOME_COUNTRIES[lang()] || [];
  return groupModes(meta).kiosk.find((m) => m.countries.some((c) => mine.includes(c))) ?? null;
}

// Les rayons de l'accueil (et du choix d'un mode) : pour commencer, époques, pays, autrement.
export function modeShelves(meta: Meta | null): Shelf[] {
  if (!meta) return [];
  const g = groupModes(meta);
  const kiosk = homeKiosk(meta);
  return [
    { key: "start", label: t("home.group.start"), modes: [...g.selection.slice(0, 1), ...g.universe, ...g.selection.slice(1)] },
    { key: "era", label: t("home.group.era"), modes: g.era },
    { key: "country", label: t("home.group.countries"), modes: g.country },
    { key: "other", label: t("home.group.other"), modes: [...(kiosk ? [kiosk] : []), ...g.production] },
  ].filter((shelf) => shelf.modes.length);
}
