// Une planche à montrer en grand, avec sa légende.
import { imageUrl, storyTitle, storyUrl, type Item, type People } from "./data.svelte";
import { t } from "./i18n.svelte";
import type { Slide } from "./ui.svelte";

export function pageSlide(item: Item, people: People, { note = "", tone = null as Slide["tone"] } = {}): Slide {
  const name = people[item.artist]?.name || item.artist;
  return {
    src: imageUrl(item),
    title: storyTitle(item) || t("common.untitled"),
    meta: [name, item.year, item.issue].filter(Boolean).join(" · "),
    link: storyUrl(item.story),
    note,
    tone,
  };
}
