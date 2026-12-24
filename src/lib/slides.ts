// Une planche et sa légende : ce qu'on en écrit partout, et sa vue en grand.
import type { Row } from "./minis";
import { ibbStory } from "./links";
import { t } from "./i18n.svelte";
import type { Slide } from "./ui.svelte";

export interface Page {
  story: string;
  image: string;
  year: number;
  // Vide si l'histoire n'a pas de titre connu.
  title: string;
  // Dessinateur, en toutes lettres.
  name: string;
}
// D'où viennent titres et noms : l'édition, ou les fichiers communs des parties sans fin.
export type Caption = (row: Row, title?: string) => Page;

export function captions(titleOf: (story: string) => string, nameOf: (code: string) => string): Caption {
  return ([story, artist, image, year], title) => ({ story, image, year, title: title ?? titleOf(story), name: nameOf(artist) });
}

// Une place de la frise, dite avec les années qui l'entourent.
export function slotText(years: number[], i: number): string {
  if (i <= 0) return t("mini.line.before", { year: String(years[0]) });
  if (i >= years.length) return t("mini.line.after", { year: String(years[years.length - 1]) });
  return t("mini.line.between", { a: String(years[i - 1]), b: String(years[i]) });
}

export const titleText = (page: Page): string => page.title || t("common.untitled");

export function pageSlide(page: Page, { note = "", tone = null as Slide["tone"] } = {}): Slide {
  return { image: page.image, title: titleText(page), meta: `${page.name} · ${page.year}`, link: ibbStory(page.story), note, tone };
}
