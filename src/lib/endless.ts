// Parties sans fin : d'où viennent leurs manches, de plus en plus difficiles.
import { loadGallery, loadLine, loadOdd, loadTitlePages } from "./data.svelte";
import { artistRound, decades, lineCard, lineGame, titleRound, type GameId, type OddRound, type Row } from "./minis";
import { pick, randomSeed, rngFrom, type Rng } from "./rng";
import type { Round } from "./rounds";

// played : manches déjà tirées. placed : frise telle qu'elle sera à cette manche.
export type Draw = (played: number, placed: Row[]) => Round | null;

// Déjà montré pendant cette visite, d'une partie à l'autre : on ne revoit une planche qu'une fois
// toutes les autres passées.
const seen = new Map<string, Set<string>>();
const seenIn = (key: string): Set<string> => seen.get(key) ?? seen.set(key, new Set()).get(key)!;

function unseen<T>(key: string, list: T[], idOf: (item: T) => string, rnd: Rng): T {
  const used = seenIn(key);
  let left = list.filter((item) => !used.has(idOf(item)));
  if (!left.length) {
    used.clear();
    left = list;
  }
  const item = pick(left, rnd);
  used.add(idOf(item));
  return item;
}

export async function endlessDraw(id: GameId, lang: string): Promise<{ draw: Draw; first?: Row }> {
  const rnd = rngFrom(randomSeed());
  if (id === "odd") {
    const { easy, hard } = await loadOdd();
    const key = (round: OddRound) => round.items[round.odd][0];
    // Trois manches entre grands noms, puis il faut regarder de près.
    return { draw: (played) => ({ kind: "odd", data: played < 3 ? unseen("odd-easy", easy, key, rnd) : unseen("odd-hard", hard, key, rnd) }) };
  }
  if (id === "line") {
    const pool = decades(await loadLine());
    const used = seenIn("line");
    const first = lineGame(pool, rnd, 1, used)[0] ?? (used.clear(), lineGame(pool, rnd, 1)[0]);
    if (first) used.add(first[0]);
    return {
      first,
      draw: (_, placed) => {
        // Jamais moins de quatre ans tant qu'il en reste : un scan peut dater de trois ans avant ou
        // après l'histoire, et bien regarder le papier ferait perdre.
        const gap = Math.max(4, 14 - 2 * placed.length);
        const card = lineCard(pool, placed, rnd, gap, used) ?? lineCard(pool, placed, rnd, gap);
        if (card) used.add(card[0]);
        return card && { kind: "line", card };
      },
    };
  }
  // Une manche neuve, ou, quand tout est passé, une manche déjà vue.
  const fresh = <T>(key: string, make: (used: Set<string>) => T | null): T | null => make(seenIn(key)) ?? (seenIn(key).clear(), make(seenIn(key)));
  if (id === "title") {
    const pool = await loadTitlePages(lang);
    return {
      draw: () => {
        const data = fresh(`title-${lang}`, (used) => titleRound(pool, rnd, used));
        if (data) seenIn(`title-${lang}`).add(data.item[0]);
        return data && { kind: "title", data };
      },
    };
  }
  const { pages, known, codes } = await loadGallery();
  let last = "";
  return {
    draw: (played) => {
      // Cinq manches entre grands noms, puis tous les dessinateurs du jeu.
      const data = fresh("artist", (used) => artistRound(pages, played < 5 ? known : codes, rnd, played >= 2, new Set([last]), used));
      if (data) {
        last = data.options[data.answer];
        seenIn("artist").add(data.item[0]);
      }
      return data && { kind: "artist", data };
    },
  };
}
