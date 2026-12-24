// Liens vers InducksButBetter, l'autre site du même auteur : chaque histoire vue ici y a sa fiche
// (résumé, magazines où elle a paru dans chaque pays), et chaque dessinateur la sienne.
import { lang } from "./i18n.svelte";

export const IBB = "https://inducksbutbetter-demo.pages.dev";
// Les langues que parle l'autre site ; il s'ouvre en anglais pour les quatre autres.
const SPOKEN = new Set(["fr", "en", "it", "de", "es", "pt", "nl"]);
const path = (code: string) => encodeURIComponent(code).replace(/%20/g, "+");
const to = (page: string): string => `${IBB}/${page}?lang=${SPOKEN.has(lang()) ? lang() : "en"}`;

export const ibbHome = (): string => to("");
export const ibbStory = (code: string): string => to(`stories/${path(code)}`);
export const ibbArtist = (code: string): string => to(`creators/${path(code)}`);

export const GITHUB = "https://github.com/jonathan8520/duckdle";
