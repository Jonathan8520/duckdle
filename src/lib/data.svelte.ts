// Données générées chaque semaine à partir d'Inducks (public/data).

import { lang } from "./i18n.svelte";
import { byArtist, type OddRound, type Row, type TitlePage } from "./minis";

export interface Artist {
  name: string;
  aka?: string[];
  country?: string;
  born?: number | null;
  died?: number | null;
  photo?: string | null;
}
export type People = Record<string, Artist>;

const cache = new Map<string, Promise<any>>();

function getJSON<T>(name: string): Promise<T> {
  if (!cache.has(name)) {
    const promise = fetch(`data/${name}`, { cache: "no-cache" }).then((response) => {
      if (!response.ok) throw new Error(`${name} : HTTP ${response.status}`);
      return response.json();
    });
    cache.set(name, promise);
    promise.catch(() => cache.delete(name));
  }
  return cache.get(name)!;
}

export const loadMeta = () => getJSON<{ generated: string }>("meta.json");
export const loadArtists = () => getJSON<People>("artists.json");

// Les planches de chaque dessinateur, grands noms d'abord, puis du plus publié au moins publié.
export interface Gallery {
  codes: string[];
  known: string[];
  pages: Map<string, Row[]>;
}
export async function loadGallery(): Promise<Gallery> {
  const data = await getJSON<{ known: number; artists: [string, [string, string, number][]][] }>("pages.json");
  const codes = data.artists.map(([code]) => code);
  return {
    codes,
    known: codes.slice(0, data.known),
    pages: new Map(data.artists.map(([code, rows]) => [code, rows.map(([story, image, year]): Row => [story, code, image, year])])),
  };
}

// Réserves des parties sans fin.
export const loadOdd = () => getJSON<{ easy: OddRound[]; hard: OddRound[] }>("endless/odd.json");
export const loadLine = () => getJSON<Row[]>("endless/line.json");
export const loadTitlePages = async (code: string): Promise<TitlePage[]> =>
  (await getJSON<[string, string, string, number, string][]>(`endless/title-${code}.json`)).map(([story, artist, image, year, title]) => ({ row: [story, artist, image, year], title }));
export { byArtist };

// Titres des planches de l'atelier et des parties sans fin, dans la langue du joueur. (Une édition
// porte les siens.) Réactifs : un écran affiché se met à jour quand ils arrivent, ou quand la
// langue change.
let titles = $state.raw<{ lang: string; map: Record<string, string> }>({ lang: "", map: {} });

export function loadTitles(): Promise<void> {
  const code = lang();
  if (titles.lang === code) return Promise.resolve();
  return getJSON<Record<string, string>>(`titles/${code}.json`)
    .then((map) => {
      if (lang() === code) titles = { lang: code, map };
    })
    .catch(() => {});
}
export const titleOf = (story: string): string => titles.map[story] ?? "";

export function photoUrl(artist: Artist | undefined): string | null {
  return artist?.photo ? `https://inducks.org/creators/photos/${encodeURIComponent(artist.photo)}` : null;
}

export function lifeSpan(artist: Artist | undefined): string {
  if (!artist?.born) return "";
  // Vivant : « 1947– », une date de naissance qu'on ne prend pas pour une date de début.
  return artist.died ? `${artist.born}–${artist.died}` : `${artist.born}–`;
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\s'-]/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}
