// Prénom discret, nom en gras : où couper le nom d'un dessinateur.

// Particules qui ouvrent le nom de famille (« Massimo De Vita », « Robert van der Kroft »).
const PARTICLES = new Set(["de", "De", "del", "Del", "della", "Della", "dalla", "Dalla", "di", "Di", "da", "Da", "das", "dos", "do", "van", "Van", "von", "Von", "der", "den", "la", "La", "le", "Le"]);
// Seconds prénoms fréquents parmi les dessinateurs (« Giovan Battista Carpi », « José Maria Manrique »).
const GIVEN = new Set(["Maria", "María", "José", "Luis", "Luisa", "Antonio", "Ramón", "Adolfo", "Edgard", "Marcos", "David", "Battista", "Dario", "Lorenzo", "Ismael", "Renato", "Joo"]);
const INITIAL = /^\p{Lu}\.$/u;

export function splitName(name: string): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return ["", words.join(" ")];
  let cut = 1;
  while (cut < words.length - 1 && (GIVEN.has(words[cut]) || INITIAL.test(words[cut]))) cut++;
  const particle = words.findIndex((word, k) => k >= 1 && k < words.length - 1 && PARTICLES.has(word));
  if (particle > 0) cut = Math.min(cut, particle);
  return [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
}
