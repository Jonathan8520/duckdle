// Partager une édition finie, ou le score d'une partie sans fin : un message, et l'adresse qui mène
// au même jeu.
import { editionUrl, shareText } from "./edition";
import type { GameId } from "./minis";
import { siteUrl } from "./router.svelte";
import { shareOrCopy, toast } from "./ui.svelte";
import { t } from "./i18n.svelte";

async function send(text: string, url: string): Promise<void> {
  const outcome = await shareOrCopy(text, url);
  if (outcome === "copied") toast(t("common.copied"), { tone: "good" });
  else if (outcome === "failed") toast(t("common.share_failed"), { tone: "bad" });
}

export const shareEdition = (day: string): Promise<void> => send(shareText(day), editionUrl(day));
export const shareEndless = (id: GameId, n: number): Promise<void> => send(t("share.endless", { game: t(`mini.${id}.name`), n }), siteUrl(id, "sans-fin"));
