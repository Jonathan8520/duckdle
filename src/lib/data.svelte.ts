// Données générées chaque semaine à partir d'Inducks (public/data).

import { lang } from "./i18n.svelte";
import { imageSources } from "./images";
import { ibbStory } from "./links";

export interface Item {
  id: string;
  story: string;
  artist: string;
  image: string;
  title: string;
  original: string;
  year: number | null;
  issue: string;
}
export type ItemRow = [string, string, string, string, string, string, number | null, string];

export interface Artist {
  name: string;
  aka?: string[];
  country?: string;
  born?: number | null;
  died?: number | null;
  photo?: string | null;
}
export type People = Record<string, Artist>;

export type ModeKind = "selection" | "universe" | "era" | "country" | "kiosk" | "production";
export interface ModeInfo {
  id: string;
  kind: ModeKind;
  countries: string[];
  name: string;
  blurb: string;
  artists: number;
  items: number;
  stories: number;
  faces: string[];
  // Planche de la vignette du mode.
  cover?: string | null;
}
export interface Meta {
  generated: string;
  source: string;
  rounds: number;
  artistsPerGame: number;
  recentFrom: number;
  modes: ModeInfo[];
}
export interface ModeData {
  mode: string;
  artists: string[];
  counts: number[];
  weights: number[];
  items: ItemRow[];
  // Préparés au premier chargement.
  list: Item[];
  byArtist: Map<string, Item[]>;
  byId: Map<string, Item>;
}
export interface DailyGame { mode: string; artists: string[]; rounds: string[] }
export interface Daily { launch: string; days: Record<string, DailyGame> }
export interface Archive { artists: People; items: ItemRow[] }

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

export const loadMeta = () => getJSON<Meta>("meta.json");
export const loadArtists = () => getJSON<People>("artists.json");
export const loadDaily = () => getJSON<Daily>("daily.json");
export const loadArchive = () => getJSON<Archive>("archive.json");

// [id, histoire, dessinateur, image, titre, titre original, année, numéro]
export function toItem(row: ItemRow): Item {
  const [id, story, artist, image, title, original, year, issue] = row;
  return { id, story, artist, image, title, original, year, issue };
}

export async function loadMode(id: string): Promise<ModeData> {
  const data = await getJSON<ModeData>(`mode-${id}.json`);
  if (!data.list) {
    data.list = data.items.map(toItem);
    data.byArtist = new Map();
    data.byId = new Map();
    for (const item of data.list) {
      if (!data.byArtist.has(item.artist)) data.byArtist.set(item.artist, []);
      data.byArtist.get(item.artist)!.push(item);
      data.byId.set(item.id, item);
    }
  }
  return data;
}

export async function archivedItems(): Promise<{ byId: Map<string, Item>; artists: People }> {
  const archive = await loadArchive();
  return { byId: new Map(archive.items.map((row) => [row[0], toItem(row)])), artists: archive.artists || {} };
}

// Les dessinateurs des modes, complétés de ceux des défis passés (sortis des modes depuis).
export async function allPeople(): Promise<People> {
  const [artists, archive] = await Promise.all([loadArtists(), loadArchive().catch(() => null)]);
  return { ...(archive?.artists || {}), ...artists };
}

// Première adresse d'une planche ; les adresses de secours : images.ts.
export function imageUrl(item: Pick<Item, "image">): string {
  return imageSources(item.image)[0];
}

export function photoUrl(artist: Artist | undefined): string | null {
  return artist?.photo ? `https://inducks.org/creators/photos/${encodeURIComponent(artist.photo)}` : null;
}

// La fiche d'une histoire : sur InducksButBetter, qui la montre dans la langue du joueur, avec ses
// parutions par pays (et qui renvoie lui-même vers la fiche d'Inducks).
export const storyUrl = ibbStory;
export const artistUrl = (code: string) => `https://inducks.org/creator.php?c=${encodeURIComponent(code)}`;

export function lifeSpan(artist: Artist | undefined): string {
  if (!artist?.born) return "";
  // Vivant : « 1947– », une date de naissance qu'on ne prend pas pour une date de début.
  return artist.died ? `${artist.born}–${artist.died}` : `${artist.born}–`;
}

// Titres d'histoires dans la langue choisie (le titre français est déjà dans les données).
// Réactifs : un écran affiché se met à jour quand les titres de la nouvelle langue arrivent.
// $state.raw : remplacé d'un bloc à chaque changement (une Map n'est pas suivie de l'intérieur).
let titles = $state.raw({ lang: "fr" as string | null, map: new Map<string, string>() });
let titlesLoading: Promise<void> | null = null;

// Chaque appel attend que les titres de la langue choisie soient là (ou introuvables).
export function loadTitles(): Promise<void> {
  const code = lang();
  if (code === titles.lang) return titlesLoading || Promise.resolve();
  titles = { lang: code, map: new Map() };
  if (code === "fr") {
    titlesLoading = null;
    return Promise.resolve();
  }
  titlesLoading = getJSON<Record<string, string>>(`titles/${code}.json`)
    .then((data) => {
      if (titles.lang === code) titles = { lang: code, map: new Map(Object.entries(data)) };
    })
    .catch(() => {
      // Nouvel essai au prochain appel.
      if (titles.lang === code) titles = { lang: null, map: titles.map };
    });
  return titlesLoading;
}

export function storyTitle(item: Item | undefined | null): string {
  if (!item) return "";
  if (titles.lang === "fr") return item.title || item.original || "";
  return titles.map.get(item.story) || item.original || item.title || "";
}

// Titres de la langue du joueur, par histoire (vide en français : ils sont dans les données).
export const titleMap = (): Map<string, string> => titles.map;

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\s'-]/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}
