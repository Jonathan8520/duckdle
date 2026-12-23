// D'où viennent les planches. Inducks d'abord ; s'il ne répond pas, Duck Database, un autre site
// de fans qui en garde une copie ; enfin la copie de secours d'InducksButBetter (vignettes).
// Inducks tombe parfois plusieurs semaines : sans repli, il n'y aurait plus de jeu du tout.

const INDUCKS = "https://inducks.org/hr.php?normalsize=1&image=";
const DUCK_DATABASE = "https://duckdatabase.org/api/catalog-image?width=640&image=";
const COPY = "https://ibb.141-253-117-231.sslip.io/i/";
const ORIGIN = "https://outducks.org/";

// Au bout de quelques échecs d'affilée, Inducks passe en dernier pendant cinq minutes : chaque
// planche n'attend pas son propre échec. Une planche servie par Inducks remet tout en ordre.
const DOWN_AFTER = 2;
const DOWN_FOR_MS = 5 * 60_000;
let failures = 0;
let downUntil = 0;

function copyUrl(image: string): string | null {
  if (!image.startsWith(ORIGIN)) return null;
  const path = image.slice(ORIGIN.length).replace(/^webusers\/webusers\//, "webusers/");
  return `${COPY}${path.split("/").map(encodeURIComponent).join("/")}.webp`;
}

// Adresses à essayer, dans l'ordre.
export function imageSources(image: string, now = Date.now()): string[] {
  // Les caractères qui casseraient la requête (&, #, ?, +) sont échappés, le reste est laissé tel quel.
  const inducks = INDUCKS + encodeURI(image).replace(/[&#?+]/g, (c) => encodeURIComponent(c));
  const others = [DUCK_DATABASE + encodeURIComponent(image), copyUrl(image)].filter((url): url is string => Boolean(url));
  return now < downUntil ? [...others, inducks] : [inducks, ...others];
}

export function reportImage(src: string, ok: boolean, now = Date.now()): void {
  if (!src.startsWith(INDUCKS)) return;
  failures = ok ? 0 : failures + 1;
  if (ok) downUntil = 0;
  else if (failures >= DOWN_AFTER) downUntil = now + DOWN_FOR_MS;
}
