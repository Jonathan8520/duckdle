"""Construit les données du jeu à partir de l'export public d'Inducks (isv.tgz).

Étapes :
  1. lit les tables utiles de l'archive (sans tout décompresser) ;
  2. garde les scans publics de premières pages d'histoires (pas de couvertures),
     dessinées par un seul dessinateur ;
  3. choisit pour chaque histoire la planche montrée à tous, et une planche par langue du jeu
     pour « Le bon titre » ; retient le titre à afficher dans chaque langue ;
  4. écrit les fiches des dessinateurs (public/data), et la réserve complète de planches
     (.cache/reserve.json, jamais publiée) où scripts/build-games.mjs tire les parties.

Usage :
  python pipeline/build_data.py --archive isv.tgz --out public/data --reserve .cache/reserve.json
  node scripts/build-games.mjs
"""

from __future__ import annotations

import argparse
import datetime as dt
import io
import json
import logging
import re
import sys
import tarfile
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Iterator

log = logging.getLogger("duckdle")

# Tables lues dans l'archive, et colonnes réellement utilisées.
TABLES: dict[str, tuple[str, ...]] = {
    "inducks_site": ("sitecode", "urlbase", "images"),
    "inducks_entryurl": ("entrycode", "sitecode", "pagenumber", "url", "public"),
    "inducks_entry": (
        "entrycode", "issuecode", "storyversioncode", "languagecode", "title", "reallytitle",
        "mirrored", "sideways", "entrycomment", "changes",
    ),
    "inducks_storyversion": ("storyversioncode", "storycode", "kind", "entirepages", "rowsperpage"),
    "inducks_storyjob": ("storyversioncode", "personcode", "plotwritartink", "doubt"),
    "inducks_person": (
        "personcode", "nationalitycountrycode", "fullname", "isfake",
        "borndate", "deceaseddate", "photofilename",
    ),
    "inducks_personalias": ("personcode", "surname", "givenname", "official"),
    "inducks_story": ("storycode", "title", "firstpublicationdate", "storycomment", "storyheadercode"),
    "inducks_storyreference": ("fromstorycode", "tostorycode", "referencereasonid"),
    "inducks_referencereason": ("referencereasonid", "referencereasontext"),
    "inducks_storysubseries": ("storycode", "subseriescode"),
    "inducks_subseries": ("subseriescode", "subseriescategory"),
    "inducks_issue": ("issuecode", "publicationcode", "oldestdate"),
    "inducks_publication": ("publicationcode", "countrycode"),
    # Personnages principaux de chaque histoire, univers de chaque personnage, et personnages
    # présents dans chaque version : de quoi ne garder que les Canards et les Souris.
    "inducks_herocharacter": ("storycode", "charactercode"),
    "inducks_ucrelation": ("universecode", "charactercode"),
    "inducks_appearance": ("storyversioncode", "charactercode", "doubt"),
}

# Noms alternatifs déjà vus pour certaines colonnes.
ALIASES: dict[str, tuple[str, ...]] = {}

# Sites qui ne contiennent que des copies réduites ou renommées d'autres sites.
DERIVATIVE_SITES = ("thumbnails", "renamed")

COLLECTIVE = re.compile(r"\b(studio|studios|atelier|ateliers|creations|team|staff|equipe|collectif)\b")

# Dessins qui ne sont pas (ou pas seulement) de la main du dessinateur crédité.
# Lien vers une autre histoire dont on a repris le dessin : remake, cases reproduites,
# remontage, encrage repris, flashback… Les reprises d'idée, d'intrigue ou de gag ne
# touchent pas au dessin et restent permises.
BORROWED_ART = re.compile(
    r"remake|remade|re-?us(?:e|ed|es|ing)\b|recycl|remount|re-?ink|inked and completed|redraw|reproduc|excerpt|extract"
    # « frame story » : une histoire-cadre, dessinée à neuf autour d'autres histoires.
    r"|edited art|filling in|recreation|\bpanels?\b|\bframe\b(?!\s+stor)|swipe|cop(?:y|ied)|trac(?:e|ed|ing)\b"
    r"|storyboard|layout|flashback|memor",
    re.I,
)
# Reprise d'idée, de dialogue ou de titre, inspiration, citation : le dessin reste neuf
# (« panel 2.2; inspirated by », « dialogue page 1, panel 1-4 », « quoting the title of… »).
IDEA_ONLY = re.compile(r"\b(idea|ideas|plot|gag|name|text|theme|mention(ed)?|inspir\w*|dialog(?:ue)?s?|titles?|quot\w*)\b", re.I)
# Parution dont le dessin a été redessiné, décalqué ou retouché par quelqu'un d'autre.
RETOUCHED = re.compile(r"redraw|re-drawn|trac(?:e|ed|ing)\b|retouch|repaint|new art", re.I)
# Parution dont le commentaire donne l'auteur du dessin original ([org.art:TeA]) : c'est un
# redessin ou un calque, le trait n'est plus celui de la fiche.
ORIGINAL_ART_NOTE = re.compile(r"\borg\.(?:art|ink|pencils?)\s*:", re.I)
# Jeux (cases à remettre dans l'ordre, devinettes en images) : souvent montés avec le dessin d'un autre.
# « [game] », « [comm-fr;Jeu] », « [jeu du texte codé] »… dans le commentaire de parution,
# ou « Game, first panel cut » dans ses changements.
GAME_ENTRY = re.compile(r"\[(?:[^\]]*;)?\s*(?:game|puzzle|quiz|jeu|gioco|spiel)\b|^game\b", re.I)
# Sous-séries de jeux et de pages éducatives : toute la catégorie « Games » d'Inducks (cases
# à remettre dans l'ordre, labyrinthes, différences…), plus les devinettes, quiz et énigmes
# à résoudre rangées ailleurs (« Lost 't op », « Proverbio quiz », « Donald speaks English »…).
GAME_SUBSERIES = frozenset({
    "Order the panels", "Riddle", "Puzzling story", "Quiz", "Lost 't op", "Sul Dufneus lost 't op",
    "Proverbio quiz", "Paperi Enigmistici", "Colles", "Farfelucolles", "Montre", "DSE", "Donald's quiz",
})
GAME_CATEGORY = "Games"
# Titres de pages-jeux qui échappent aux sous-séries (titre replié : minuscules, sans accents).
GAME_TITLE = re.compile(
    r"^\W*(?:mickey[- ]?)?enigm(?:e|es|ette|ettes|i|a poliziesco)\b|lost ?'?t op|resoudre l'enigme"
    r"|resous cette enigme|speaks english|proverbio quiz|disney giochi|r(?:ae|a)tsel ?comic|\bquiz n"
)
# Productions qui ne sont pas des bandes dessinées à reconnaître : Disney Giochi (magazine de
# jeux), pages illustrées de Good Housekeeping, jeux de Mickey Parade Géant.
NOT_COMICS = ("IC DGIO", "W GH", "F MPG")
# Histoires rangées par Inducks sous l'en-tête « Q » : « Non-Disney and/or non-comics »
# (séries non Disney parues dans des revues Disney, comme Mopsi Giso e Leo ou Angelino).
NON_DISNEY_HEADER = re.compile(r"^Q(?:\s|$)")
# Univers du jeu : les Canards (Donald, Picsou, Fantomiald…) et les Souris (Mickey, Dingo,
# Pluto…), séries dérivées comprises. Tout le reste est écarté, même publié par Disney :
# Winnie l'ourson, José Carioca, Scamp, Grand Loup, Zorro, bébés Disney, adaptations de films…
DUCK_UNIVERSES = frozenset({"Ducks", "DuckTales", "Paperino Paperotto", "Duckies"})
MOUSE_UNIVERSES = frozenset({"Mice", "X-Mickey", "Minnie & Daisy Best Friends Forever", "Goof Troop"})
# Personnages rattachés aux Canards ou aux Souris par Inducks mais venus d'ailleurs : ils ne
# suffisent pas à faire entrer une histoire dans le jeu (Gus et Jaq de Cendrillon, le Père
# Noël, les invités brésiliens de José Carioca…). Avec Donald ou Mickey, l'histoire reste.
GUEST_CHARACTERS = frozenset({
    "Gus from GJ", "Jaq", "Santa Claus", "Sinterklaas", "Zwarte Piet", "Evil dwarfs", "Il Mago Burlone",
    "Mago Basilisco", "Louie the Mountain Lion", "Figaro", "Cleo", "Homer", "Superomão", "Saci-Pererê",
    "Leonardo da Vinci", "Alienigenas", "Alien thieves", "X-1, X-2 e X-3", "X-8", "Acacio", "Alfabeta",
    "Belé", "James Bongo", "Pelé",
})
# Codes de héros qui ne désignent pas un personnage (« -- » : pas de héros principal).
NO_HERO = frozenset({"--", "?", ""})
# Commentaire d'histoire qui annonce un redessin d'une autre histoire.
REDRAWN_STORY = re.compile(r"\bredraw|\bredrawn|re-drawn|\bremake\b|\btraced\b|\bswipe", re.I)

# Un dessinateur entre dans le jeu avec au moins OPEN_THRESHOLD planches jouables, ou, avec moins
# (MIN_PAGES_PER_ARTIST au moins), des histoires parues au moins FAME_THRESHOLD fois dans le
# monde : les grands noms peu scannés (Tony Fernández, Hank Porter, Ulrich Schröder) y restent.
MIN_PAGES_PER_ARTIST = 6
OPEN_THRESHOLD = 30
FAME_THRESHOLD = 400
# Poids au tirage : nombre de parutions de ses histoires dans le monde, à cette puissance.
WEIGHT_EXPONENT = 0.75
# Noms d'usage quand la fiche Inducks donne le nom complet (contrôlés à la main).
NAME_OVERRIDES = {"CFe": "César Ferioli"}

# Langues du jeu, avec les codes de langue d'Inducks correspondants.
TITLE_LANGS = {
    "fr": ("fr",), "en": ("en",), "it": ("it",), "de": ("de",), "es": ("es",), "pt": ("pt-br", "pt"),
    "nl": ("nl",), "da": ("da",), "nb": ("no", "nb"), "sv": ("sv",), "fi": ("fi",),
}

# Les grands noms : ceux qu'un lecteur de Picsou Magazine ou de Mickey Parade a vus passer souvent,
# choisis à la main. Compter les parutions dans le monde n'y suffit pas : il met devant eux des
# dessinateurs très publiés au Brésil ou en Scandinavie que personne ne connaît ici. « Qui a
# dessiné ? » ne demande qu'eux dans l'édition du jour, et commence par eux en partie sans fin.
KNOWN_NAMES = (
    "Carl Barks", "Don Rosa", "Romano Scarpa", "Giorgio Cavazzano", "Vicar", "Daan Jippes",
    "Floyd Gottfredson", "Giovan Battista Carpi", "Massimo De Vita", "William Van Horn",
    "Daniel Branca", "Silvia Ziche", "Marco Rota", "Paul Murry", "Casty", "Fabio Celoni",
    "Luciano Bottaro", "Tony Strobl", "Jack Bradbury", "Corrado Mastantuono", "Claude Marin",
    "Pierre Nicolas", "Arild Midthun", "Marco Gervasio", "Enrico Faccini", "Lorenzo Pastrovicchio",
    "Flemming Andersen", "César Ferioli", "Al Taliaferro", "Al Hubbard", "Noel Van Horn",
    "Giuseppe Perego", "Luciano Gatto", "Giulio Chierchini", "Mau Heymans", "Kari Korhonen",
    "Paco Rodriguez",
)


# --------------------------------------------------------------------------
# Lecture de l'archive


def iter_isv(stream: io.TextIOBase, wanted: tuple[str, ...], table: str) -> Iterator[dict]:
    """Lit un fichier .isv : séparateur ^, première ligne = en-têtes, pas de guillemets."""
    header_line = stream.readline().rstrip("\r\n")
    header = header_line.split("^")
    index: dict[str, int] = {}
    for name in wanted:
        candidates = (name, *ALIASES.get(name, ()))
        for candidate in candidates:
            if candidate in header:
                index[name] = header.index(candidate)
                break
    missing = [name for name in wanted if name not in index]
    if missing:
        # Une colonne renommée par Inducks couperait un filtre sans rien dire (attributions
        # douteuses, redessins, jeux…) : mieux vaut garder les données de la semaine précédente.
        raise SystemExit(f"{table} : colonnes absentes {missing} (en-têtes : {header[:30]})")
    width = len(header)
    skipped = 0
    for line in stream:
        parts = line.rstrip("\r\n").split("^")
        if len(parts) < width:
            skipped += 1
            continue
        yield {name: parts[i].strip() for name, i in index.items()}
    if skipped:
        log.info("%s : %d lignes incomplètes ignorées", table, skipped)


def load_tables(archive: Path, tables: dict[str, tuple[str, ...]] | None = None) -> dict[str, list[dict]]:
    """Charge les tables utiles en une seule lecture de l'archive compressée."""
    tables = tables or TABLES
    wanted_files = {f"{table}.isv": table for table in tables}
    data: dict[str, list[dict]] = {}
    mode = "r:gz" if archive.suffix in (".tgz", ".gz") else "r"
    with tarfile.open(archive, mode) as tar:
        for member in tar:
            name = member.name.rsplit("/", 1)[-1]
            table = wanted_files.get(name)
            if not table or not member.isfile():
                continue
            raw = tar.extractfile(member)
            if raw is None:
                continue
            text = io.TextIOWrapper(raw, encoding="utf-8", errors="replace", newline="")
            rows = list(iter_isv(text, tables[table], table))
            data[table] = rows
            log.info("%-22s %9d lignes", table, len(rows))
    absent = sorted(set(tables) - set(data))
    if absent:
        raise SystemExit(f"Tables introuvables dans l'archive : {absent}")
    return data


# --------------------------------------------------------------------------
# Sélection des scans


def year_of(value: str) -> int | None:
    match = re.match(r"(\d{4})", value or "")
    return int(match.group(1)) if match else None


def to_int(value: str) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def fold(text: str) -> str:
    """Comparaison sans accents ni casse."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(c for c in decomposed if not unicodedata.combining(c)).casefold().strip()


def clean_name(fullname: str) -> str:
    return re.sub(r"\s+", " ", fullname).strip()


@dataclass
class BuildResult:
    """Tout ce que produit une construction, sans état gardé dans le module."""

    # Fiches de tous les dessinateurs d'une planche jouable.
    artists: dict[str, dict]
    # Une planche par histoire, la même pour tous les joueurs.
    pages: list[dict]
    # Par langue du jeu, une planche par histoire, scannée dans un numéro de cette langue.
    local: dict[str, list[dict]]
    # Par langue du jeu : histoire -> titre à afficher sous sa planche.
    titles: dict[str, dict[str, str]]
    # Dessinateurs qui entrent dans le jeu, du plus publié au moins publié, et leur poids au tirage.
    weights: dict[str, float]
    # Grands noms, dans l'ordre de KNOWN_NAMES.
    known: list[str]
    # Ce qui a été écarté parce que le dessin n'est pas (seulement) du dessinateur crédité,
    # ou n'est pas du Disney, par raison.
    excluded: dict[str, set[str]]
    # Notoriété de chaque dessinateur : nombre de parutions de ses histoires dans le monde.
    fame: Counter


@dataclass
class Credits:
    # Dessinateurs de chaque version scannée (« ? » quand l'attribution est douteuse).
    artists_of: dict[str, set[str]]
    # Histoires qui reprennent le dessin d'autres histoires, et dessinateurs de ces sources.
    borrows: dict[str, set[str]]
    art_of_source: dict[str, set[str]]
    fame: Counter


def image_sites(data: dict[str, list[dict]]) -> dict[str, str]:
    sites = {
        row["sitecode"]: row["urlbase"]
        for row in data["inducks_site"]
        if row["images"] == "Y"
        and row["urlbase"].startswith("http")
        and not row["sitecode"].startswith(DERIVATIVE_SITES)
    }
    log.info("Sites d'images retenus : %d", len(sites))
    return sites


def first_page_scans(data: dict[str, list[dict]], sites: dict[str, str]) -> dict[str, tuple[str, str]]:
    """Scans publics de premières pages : parution -> (adresse de l'image, chemin sur le site)."""
    scans: dict[str, tuple[str, str]] = {}
    for row in data["inducks_entryurl"]:
        if row["public"] != "Y" or row["pagenumber"] not in ("1", "01"):
            continue
        base = sites.get(row["sitecode"])
        if not base or not row["url"].lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        current = scans.get(row["entrycode"])
        candidate = (base + row["url"].lstrip("/"), row["url"])
        if current is None or candidate[1] < current[1]:
            scans[row["entrycode"]] = candidate
    log.info("Entrées avec scan public de page 1 : %d", len(scans))
    return scans


def index_versions(data: dict[str, list[dict]]) -> tuple[dict[str, tuple[str, str]], set[str]]:
    versions = {
        row["storyversioncode"]: (row["storycode"], row["kind"])
        for row in data["inducks_storyversion"]
    }
    # Une vraie planche : au moins une page entière et trois bandes ou plus.
    # Écarte les strips de journaux, dont le « premier scan » n'est qu'une bande.
    page_layout = {
        row["storyversioncode"]
        for row in data["inducks_storyversion"]
        if (to_int(row["entirepages"]) or 0) >= 1
        and (to_int(row["rowsperpage"]) is None or to_int(row["rowsperpage"]) >= 3)
    }
    return versions, page_layout


@dataclass
class Issues:
    """Année et pays de chaque numéro."""

    year: dict[str, int | None]
    country: dict[str, str]
    # Date complète (AAAA-MM-JJ, ou moins précise), pour départager deux titres.
    date: dict[str, str]


def index_issues(data: dict[str, list[dict]]) -> Issues:
    country_of = {row["publicationcode"]: row["countrycode"] for row in data["inducks_publication"]}
    rows = data["inducks_issue"]
    return Issues(
        {row["issuecode"]: year_of(row["oldestdate"]) for row in rows},
        {row["issuecode"]: country_of.get(row["publicationcode"], "") for row in rows},
        {row["issuecode"]: row["oldestdate"] for row in rows},
    )


def screen_entries(
    data: dict[str, list[dict]],
    scans: dict[str, tuple[str, str]],
    excluded: dict[str, set[str]],
) -> dict[str, dict]:
    """Parutions avec un scan public de page 1, sans redessin ni jeu."""
    scanned: dict[str, dict] = {}
    for row in data["inducks_entry"]:
        if not row["storyversioncode"] or row["entrycode"] not in scans:
            continue
        # Parution redessinée, décalquée ou présentée comme un jeu : le scan montre
        # le trait de quelqu'un d'autre, ou un montage. Une autre parution peut servir.
        if RETOUCHED.search(row["changes"]) or ORIGINAL_ART_NOTE.search(row["entrycomment"]):
            excluded["parution redessinée ou décalquée"].add(row["entrycode"])
        elif GAME_ENTRY.search(row["entrycomment"]) or GAME_ENTRY.search(row["changes"]):
            excluded["parution présentée comme un jeu"].add(row["entrycode"])
        else:
            scanned[row["entrycode"]] = row
    return scanned


def index_credits(data: dict[str, list[dict]], versions: dict[str, tuple[str, str]], needed_versions: set[str]) -> Credits:
    # Histoires qui reprennent le dessin d'une autre (remake, cases reproduites, remontage…).
    reasons = {row["referencereasonid"]: row["referencereasontext"] for row in data["inducks_referencereason"]}
    borrows: dict[str, set[str]] = defaultdict(set)
    for row in data["inducks_storyreference"]:
        text = reasons.get(row["referencereasonid"], "")
        if BORROWED_ART.search(text) and not IDEA_ONLY.search(text):
            borrows[row["fromstorycode"]].add(row["tostorycode"])
    sources = set().union(*borrows.values()) if borrows else set()

    artists_of: dict[str, set[str]] = defaultdict(set)
    art_of_source: dict[str, set[str]] = defaultdict(set)
    art_of_version: dict[str, list[str]] = defaultdict(list)
    for row in data["inducks_storyjob"]:
        if row["plotwritartink"] != "a":
            continue
        who = "?" if row["doubt"] == "Y" else row["personcode"]
        if row["storyversioncode"] in needed_versions:
            artists_of[row["storyversioncode"]].add(who)
        story, kind = versions.get(row["storyversioncode"], ("", ""))
        if story in sources:
            art_of_source[story].add(who)
        if kind == "n" and who != "?":
            art_of_version[row["storyversioncode"]].append(who)

    # Notoriété : combien de fois les histoires de chaque dessinateur ont paru dans le monde.
    # Un auteur d'histoires longues et très rééditées (Rosa, Casty) pèse autant qu'un auteur
    # de centaines de gags d'une page.
    fame: Counter = Counter()
    for row in data["inducks_entry"]:
        for who in art_of_version.get(row["storyversioncode"], ()):
            fame[who] += 1
    return Credits(artists_of, borrows, art_of_source, fame)


def usable_artist(persons: dict[str, dict], code: str) -> bool:
    person = persons.get(code)
    if not person or person["isfake"] == "Y" or code.startswith("?"):
        return False
    name = person["fullname"]
    # Les collectifs (studios, ateliers, équipes) n'ont pas un trait unique à reconnaître.
    return bool(name) and "?" not in name and not COLLECTIVE.search(fold(name))


@dataclass
class Universe:
    """Univers de chaque personnage, et personnages de chaque histoire et de chaque version."""

    of_character: dict[str, frozenset[str]]
    heroes: dict[str, list[str]]
    appearances: dict[str, list[str]]


def index_universe(data: dict[str, list[dict]], needed_versions: set[str]) -> Universe:
    of_character: dict[str, set[str]] = defaultdict(set)
    for row in data["inducks_ucrelation"]:
        of_character[row["charactercode"]].add(row["universecode"])
    heroes: dict[str, list[str]] = defaultdict(list)
    for row in data["inducks_herocharacter"]:
        if row["charactercode"] not in NO_HERO:
            heroes[row["storycode"]].append(row["charactercode"])
    appearances: dict[str, list[str]] = defaultdict(list)
    for row in data["inducks_appearance"]:
        if row["storyversioncode"] in needed_versions and row["doubt"] != "Y":
            appearances[row["storyversioncode"]].append(row["charactercode"])
    return Universe({c: frozenset(u) for c, u in of_character.items()}, heroes, appearances)


def story_universe(universe: Universe, storycode: str, svc: str) -> str | None:
    """« d » (Canards), « m » (Souris), « dm » (les deux) ou None (hors du jeu).

    Les héros de l'histoire décident. Sans héros reconnu (« -- », duos comme « D+D »), ce sont
    les personnages présents : il faut au moins autant de Canards et de Souris que de
    personnages d'autres univers (Bambi, Robin des Bois, Chip et Dale seuls…).
    """

    def tag(code: str) -> str:
        if code in GUEST_CHARACTERS:
            return ""
        found = universe.of_character.get(code, frozenset())
        duck = bool(found & DUCK_UNIVERSES)
        mouse = bool(found & MOUSE_UNIVERSES)
        if duck or mouse:
            return ("d" if duck else "") + ("m" if mouse else "")
        # Personnage d'un autre univers ; « misc » seul ne dit rien.
        return "x" if found - {"misc"} else ""

    def combine(tags: list[str]) -> str:
        return ("d" if any("d" in t for t in tags) else "") + ("m" if any("m" in t for t in tags) else "")

    hero_tags = [tag(code) for code in universe.heroes.get(storycode, [])]
    inside = [t for t in hero_tags if t and t != "x"]
    if inside:
        return combine(inside)
    if hero_tags and all(t == "x" for t in hero_tags):
        return None
    present = [tag(code) for code in universe.appearances.get(svc, [])]
    good = [t for t in present if t and t != "x"]
    other = sum(t == "x" for t in present)
    if good and len(good) >= other:
        return combine(good)
    return None


LANG_OF = {code: lang for lang, codes in TITLE_LANGS.items() for code in codes}


# Ce qu'Inducks écrit quand une histoire n'a pas de titre.
NO_TITLE = re.compile(r"\(?(?:no title|untitled|sans titre|senza titolo|ohne titel)\)?$", re.I)


def clean_title(text: str) -> str:
    """Sans les guillemets qui l'entourent parfois, et vide pour « (sans titre) »."""
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"""^["«“„]\s*([^"«»“”„]+?)\s*["»“”]$""", r"\1", text)
    return "" if NO_TITLE.match(text) else text


def printed_title(entry: dict) -> str:
    """Le titre imprimé dans ce numéro, vide si Inducks dit que ce n'en est pas un."""
    return "" if entry["reallytitle"] == "N" else clean_title(entry["title"])


def pick_pages(
    data: dict[str, list[dict]],
    scans: dict[str, tuple[str, str]],
    scanned: dict[str, dict],
    versions: dict[str, tuple[str, str]],
    page_layout: set[str],
    credits: Credits,
    persons: dict[str, dict],
    issues: Issues,
    excluded: dict[str, set[str]],
    universe: Universe,
) -> tuple[list[dict], dict[str, list[dict]]]:
    """Une planche par histoire, de la main d'un seul dessinateur : celle que tout le monde voit
    (un scan français s'il y en a un), et celle de chaque langue du jeu."""

    def borrowed_from_someone_else(storycode: str, artist: str) -> bool:
        # Un remake par le même dessinateur reste de sa main ; un original au dessinateur
        # inconnu compte comme celui d'un autre.
        return any((credits.art_of_source.get(source) or {"?"}) - {artist} for source in credits.borrows.get(storycode, ()))

    game_series = GAME_SUBSERIES | {
        row["subseriescode"] for row in data["inducks_subseries"] if row["subseriescategory"] == GAME_CATEGORY
    }
    game_stories = {row["storycode"] for row in data["inducks_storysubseries"] if row["subseriescode"] in game_series}
    redrawn_stories = {row["storycode"] for row in data["inducks_story"] if REDRAWN_STORY.search(row["storycomment"])}
    non_disney = {row["storycode"] for row in data["inducks_story"] if NON_DISNEY_HEADER.match(row["storyheadercode"])}
    stories = {row["storycode"]: row for row in data["inducks_story"]}
    # Un titre de page de jeux, dans n'importe quelle parution scannée, écarte l'histoire.
    game_titles = {
        versions[entry["storyversioncode"]][0]
        for entry in scanned.values()
        if entry["storyversioncode"] in versions and GAME_TITLE.search(fold(entry["title"]))
    }

    best: dict[str, tuple[tuple, dict]] = {}
    local: dict[str, dict[str, tuple[tuple, dict]]] = {lang: {} for lang in TITLE_LANGS}
    for entrycode, entry in scanned.items():
        if entry["mirrored"] == "Y" or entry["sideways"] == "Y":
            continue
        svc = entry["storyversioncode"]
        storycode, kind = versions.get(svc, ("", ""))
        # kind « n » : une histoire en cases (pas une couverture ni une illustration).
        if kind != "n" or not storycode or svc not in page_layout:
            continue
        artists = credits.artists_of.get(svc, set())
        if len(artists) != 1:
            continue
        (artist,) = artists
        if not usable_artist(persons, artist):
            continue
        if storycode in non_disney:
            excluded["histoire non Disney (en-tête Q d'Inducks)"].add(storycode)
            continue
        world = story_universe(universe, storycode, svc)
        if not world:
            excluded["hors des univers Canards et Souris (Winnie, Zorro, films…)"].add(storycode)
            continue
        if storycode in game_stories:
            excluded["jeu (cases à remettre dans l'ordre, devinette, quiz…)"].add(storycode)
            continue
        story = stories.get(storycode, {})
        if storycode.startswith(NOT_COMICS) or storycode in game_titles or GAME_TITLE.search(fold(story.get("title", ""))):
            excluded["page de jeux ou pas une bande dessinée (titre, production)"].add(storycode)
            continue
        if storycode in redrawn_stories:
            excluded["redessin d'une autre histoire (commentaire)"].add(storycode)
            continue
        if borrowed_from_someone_else(storycode, artist):
            excluded["dessin repris d'une histoire d'un autre dessinateur"].add(storycode)
            continue
        year = year_of(story.get("firstpublicationdate", ""))
        if not year:
            continue
        image, url = scans[entrycode]
        lang = LANG_OF.get(entry["languagecode"], "")
        page = {
            "story": storycode,
            "artist": artist,
            "image": image,
            "year": year,
            # Le numéro scanné : son année (une réédition se voit au papier), son pays, son titre.
            "printed": issues.year.get(entry["issuecode"]),
            "country": issues.country.get(entry["issuecode"], ""),
            "issue": entry["issuecode"],
            "version": svc,
            "lang": lang,
            "title": printed_title(entry),
            "world": world,
        }
        main_version = 0 if svc.startswith(storycode) else 1
        rank = (0 if lang == "fr" else 1, main_version, url)
        if storycode not in best or rank < best[storycode][0]:
            best[storycode] = (rank, page)
        if lang and page["title"]:
            mine = (main_version, url)
            if storycode not in local[lang] or mine < local[lang][storycode][0]:
                local[lang][storycode] = (mine, page)
    pages = [page for _, page in best.values()]
    log.info("Planches jouables (dessinateur unique, scan public) : %d", len(pages))
    for reason, codes in excluded.items():
        log.info("Écartés, %s : %d", reason, len(codes))
    by_lang = {lang: [page for _, page in found.values()] for lang, found in local.items()}
    log.info("Planches par langue du numéro : %s", ", ".join(f"{lang} {len(rows)}" for lang, rows in by_lang.items()))
    return pages, by_lang


def display_titles(data: dict[str, list[dict]], versions: dict[str, tuple[str, str]], pages: list[dict], issues: Issues) -> dict[str, dict[str, str]]:
    """Titre à écrire sous une planche, dans chaque langue du jeu.

    Celui qu'on lit sur la planche si elle est dans cette langue. Sinon le plus fréquent dans
    cette langue, et à égalité le plus récent (la même règle qu'InducksButBetter, où mène le lien
    de la planche) ; majuscules et ponctuation ne font pas deux titres. Sinon le titre original, ou
    à défaut celui qu'elle porte ailleurs.
    """
    original = {row["storycode"]: clean_title(row["title"]) for row in data["inducks_story"]}
    wanted = {page["story"] for page in pages}
    # (langue, histoire) -> titre replié -> [parutions, date la plus récente, titre de ce jour-là]
    counts: dict[tuple[str, str], dict[str, list]] = defaultdict(dict)
    for row in data["inducks_entry"]:
        lang = LANG_OF.get(row["languagecode"])
        if not lang or not row["title"]:
            continue
        story = versions.get(row["storyversioncode"], ("", ""))[0]
        title = printed_title(row) if story in wanted else ""
        if not title:
            continue
        date = issues.date.get(row["issuecode"], "")
        same = counts[lang, story].setdefault(re.sub(r"\W+", " ", fold(title)).strip(), [0, "", title])
        same[0] += 1
        if date >= same[1]:
            same[1:] = [date, title]
    titles: dict[str, dict[str, str]] = {lang: {} for lang in TITLE_LANGS}
    for page in pages:
        story = page["story"]
        usual = {
            lang: max(counts[lang, story].values(), key=lambda c: (c[0], c[1]))[2]
            for lang in TITLE_LANGS
            if (lang, story) in counts
        }
        elsewhere = original.get(story) or page["title"] or next(iter(usual.values()), "")
        for lang in TITLE_LANGS:
            title = page["title"] if page["lang"] == lang and page["title"] else usual.get(lang, elsewhere)
            if title:
                titles[lang][story] = title
    return titles


def rank_artists(by_artist: dict[str, list[dict]], fame: Counter) -> dict[str, float]:
    """Dessinateurs du jeu et leur poids au tirage, les plus publiés d'abord."""
    kept = [
        code
        for code, pages in by_artist.items()
        if len(pages) >= OPEN_THRESHOLD or (len(pages) >= MIN_PAGES_PER_ARTIST and fame[code] >= FAME_THRESHOLD)
    ]
    kept.sort(key=lambda code: (-fame[code], -len(by_artist[code]), code))
    return {code: round(max(fame[code], 1) ** WEIGHT_EXPONENT, 2) for code in kept}


def known_artists(cards: dict[str, dict], weights: dict[str, float]) -> list[str]:
    """Codes des grands noms, dans l'ordre de la liste. Un nom absent se voit dans le journal."""
    by_name = {fold(card["name"]): code for code, card in cards.items() if code in weights}
    found = [by_name.get(fold(name)) for name in KNOWN_NAMES]
    missing = [name for name, code in zip(KNOWN_NAMES, found) if not code]
    if missing:
        log.warning("Grands noms introuvables ou sans assez de planches : %s", ", ".join(missing))
    return [code for code in found if code]


def artist_cards(data: dict[str, list[dict]], persons: dict[str, dict], used: set[str]) -> dict[str, dict]:
    """Fiche de chaque dessinateur en jeu : nom d'usage, autres noms, pays, dates, photo."""
    # Nom d'usage : quand la fiche donne un nom complet de trois mots ou plus (« Francisco
    # Rodriguez Peinado ») et qu'un alias officiel plus court garde le même nom de famille
    # (« Paco Rodriguez »), c'est l'alias qui parle aux lecteurs.
    official_aliases: dict[str, list[str]] = defaultdict(list)
    all_aliases: dict[str, list[str]] = defaultdict(list)
    for row in data["inducks_personalias"]:
        alias = clean_name(" ".join(part for part in (row["givenname"], row["surname"]) if part))
        if not alias:
            continue
        all_aliases[row["personcode"]].append(alias)
        # Seuls les alias avec prénom et nom peuvent remplacer le nom affiché
        # (« Paco Rodriguez », pas le seul nom de famille « Alferez Canos »).
        if row["official"] == "Y" and row["givenname"].strip() and row["surname"].strip():
            official_aliases[row["personcode"]].append(alias)

    def other_names(code: str, name: str) -> list[str]:
        # Pour la recherche de l'Atelier : nom complet et pseudonymes, sans doublons.
        seen = {fold(name), fold(code)}
        found = []
        for alias in [clean_name(persons[code]["fullname"]), *all_aliases.get(code, [])]:
            if fold(alias) not in seen and len(found) < 6:
                seen.add(fold(alias))
                found.append(alias)
        return found

    def display_name(code: str) -> str:
        if code in NAME_OVERRIDES:
            return NAME_OVERRIDES[code]
        full = clean_name(persons[code]["fullname"])
        words = fold(full).split()
        if len(words) < 3:
            return full
        candidates = [
            alias for alias in official_aliases.get(code, [])
            if 2 <= len(fold(alias).split()) < len(words)
            and fold(alias).split()[-1] in words[1:]
            and fold(alias) != fold(full)
        ]
        return min(candidates, key=len) if candidates else full

    artists = {}
    for code in sorted(used):
        person = persons[code]
        name = display_name(code)
        if name != clean_name(person["fullname"]):
            log.info("Nom d'usage : %s -> %s", clean_name(person["fullname"]), name)
        artists[code] = {
            "name": name,
            "aka": other_names(code, name),
            "country": person["nationalitycountrycode"],
            "born": year_of(person["borndate"]),
            "died": year_of(person["deceaseddate"]),
            "photo": person["photofilename"] or None,
        }
    return artists


def build(data: dict[str, list[dict]]) -> BuildResult:
    excluded: dict[str, set[str]] = defaultdict(set)
    sites = image_sites(data)
    # 1. Scans publics de premières pages.
    scans = first_page_scans(data, sites)
    versions, page_layout = index_versions(data)
    issues = index_issues(data)
    scanned = screen_entries(data, scans, excluded)
    # 2. Un seul dessinateur, sans doute sur l'attribution, et de sa main.
    needed = {row["storyversioncode"] for row in scanned.values()}
    credits = index_credits(data, versions, needed)
    persons = {row["personcode"]: row for row in data["inducks_person"]}
    # 3. Une planche par histoire des univers Canards et Souris.
    pages, local = pick_pages(data, scans, scanned, versions, page_layout, credits, persons, issues, excluded, index_universe(data, needed))
    by_artist: dict[str, list[dict]] = defaultdict(list)
    for page in pages:
        by_artist[page["artist"]].append(page)
    # 4. Dessinateurs du jeu, et titres à afficher.
    artists = artist_cards(data, persons, set(by_artist) | {page["artist"] for rows in local.values() for page in rows})
    weights = rank_artists(by_artist, credits.fame)
    known = known_artists(artists, weights)
    log.info("Dessinateurs du jeu : %d, dont %d grands noms", len(weights), len(known))
    for code in known:
        log.info("    %-24s %4d planches", artists[code]["name"], len(by_artist[code]))
    return BuildResult(
        artists=artists,
        pages=pages,
        local=local,
        titles=display_titles(data, versions, pages, issues),
        weights=weights,
        known=known,
        excluded=excluded,
        fame=credits.fame,
    )


# --------------------------------------------------------------------------
# Écriture


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    path.write_text(text + "\n", encoding="utf-8")


def reserve_row(page: dict) -> list:
    """[histoire, dessinateur, image, année, année du numéro scanné, pays du numéro, univers]"""
    return [page["story"], page["artist"], page["image"], page["year"], page["printed"], page["country"], page["world"]]


def write_outputs(out: Path, reserve: Path, result: BuildResult, today: dt.date, source: str) -> None:
    write_json(out / "artists.json", {code: result.artists[code] for code in result.weights})
    write_json(
        out / "meta.json",
        {
            "generated": today.isoformat(),
            "source": source,
            "artists": len(result.weights),
            "known": len(result.known),
            "pages": len(result.pages),
        },
    )
    # Tout ce qui peut se jouer : trop gros pour le site, qui ne reçoit que des parties tirées d'avance.
    write_json(
        reserve,
        {
            "generated": today.isoformat(),
            "names": {code: card["name"] for code, card in result.artists.items()},
            "countries": {code: card["country"] for code, card in result.artists.items()},
            "weights": result.weights,
            "known": result.known,
            "pages": [reserve_row(page) for page in sorted(result.pages, key=lambda page: page["story"])],
            "titles": result.titles,
            # Dans la langue du joueur, avec le titre imprimé dans ce numéro-là.
            "local": {
                lang: [[*reserve_row(page), page["title"]] for page in sorted(rows, key=lambda page: page["story"])]
                for lang, rows in result.local.items()
            },
        },
    )
    log.info("Fichiers écrits dans %s et %s", out, reserve)


def suspicious_drop(previous: dict | None, result: BuildResult) -> str | None:
    """Un export incomplet ferait fondre le jeu d'un coup : on le signale plutôt que publier."""
    # Avant décembre 2026, ce fichier décrivait des modes de jeu : rien à comparer.
    if not previous or "pages" not in previous:
        return None
    for key, now, label in (("pages", len(result.pages), "planches"), ("artists", len(result.weights), "dessinateurs"), ("known", len(result.known), "grands noms")):
        if now < 0.8 * previous[key]:
            return f"{now} {label} au lieu de {previous[key]}"
    return None


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--reserve", type=Path, default=Path(".cache/reserve.json"), help="réserve de planches, lue par scripts/build-games.mjs")
    # Jour UTC : celui du calendrier des éditions, quel que soit le fuseau de la machine.
    parser.add_argument("--today", type=dt.date.fromisoformat, default=dt.datetime.now(dt.timezone.utc).date())
    parser.add_argument("--source", default="https://inducks.org/inducks/isv.tgz")
    parser.add_argument("--force", action="store_true", help="publier même si le jeu rétrécit beaucoup d'un coup")
    args = parser.parse_args(list(argv) if argv is not None else None)

    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)
    result = build(load_tables(args.archive))
    if not result.weights or not result.known:
        log.error("Aucun dessinateur jouable, on garde les données précédentes.")
        return 1
    meta_path = args.out / "meta.json"
    drop = suspicious_drop(json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else None, result)
    if drop and not args.force:
        log.error("Le jeu rétrécit d'un coup (%s) : export incomplet ? On garde les données précédentes (--force pour passer outre).", drop)
        return 1
    write_outputs(args.out, args.reserve, result, args.today, args.source)
    return 0


if __name__ == "__main__":
    sys.exit(main())
