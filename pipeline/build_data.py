"""Construit les données du jeu à partir de l'export public d'Inducks (isv.tgz).

Étapes :
  1. lit les tables utiles de l'archive (sans tout décompresser) ;
  2. garde les scans publics de premières pages d'histoires (pas de couvertures),
     dessinées par un seul dessinateur ;
  3. répartit ces scans entre les modes de jeu ;
  4. écrit les fichiers JSON lus par le site et prolonge le calendrier
     des défis du jour sans jamais modifier un jour déjà publié.

Usage :
  python pipeline/build_data.py --archive isv.tgz --out public/data
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import io
import json
import logging
import random
import re
import sys
import tarfile
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, Iterator

log = logging.getLogger("duckdle")

# Tables lues dans l'archive, et colonnes réellement utilisées.
TABLES: dict[str, tuple[str, ...]] = {
    "inducks_site": ("sitecode", "urlbase", "images"),
    "inducks_entryurl": ("entrycode", "sitecode", "pagenumber", "url", "public"),
    "inducks_entry": (
        "entrycode", "issuecode", "storyversioncode", "languagecode", "title",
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

MIN_ITEMS_PER_ARTIST = 6
# Un mode accueille tous les dessinateurs qui ont au moins OPEN_THRESHOLD cases jouables,
# et au moins MIN_ARTISTS_PER_MODE dessinateurs quand il y en a assez (les plus connus).
OPEN_THRESHOLD = 30
# … ou, avec moins de cases (MIN_ITEMS_PER_ARTIST au moins), des histoires parues au moins
# FAME_THRESHOLD fois dans le monde : les grands noms peu scannés (Tony Fernández, Hank
# Porter, Ulrich Schröder) restent de la partie.
FAME_THRESHOLD = 400
MIN_ARTISTS_PER_MODE = 40
# Cases gardées par mode, réparties selon la notoriété (les plus tirés ont plus de cases),
# entre MIN_ITEMS_ALLOCATED et MAX_ITEMS_PER_ARTIST par dessinateur.
ITEMS_BUDGET = 3600
MIN_ITEMS_ALLOCATED = 6
MAX_ITEMS_PER_ARTIST = 60
# Poids au tirage : nombre de parutions de ses histoires dans le monde, à cette puissance.
WEIGHT_EXPONENT = 0.75
# Noms d'usage quand la fiche Inducks donne le nom complet (contrôlés à la main).
NAME_OVERRIDES: dict[str, str] = {}
ARTISTS_PER_GAME = 9
ROUNDS_PER_GAME = 8
# Mode débutant : de grands noms aux styles bien distincts, quel que soit le pays de publication.
# Kiosques : ce qui a paru récemment dans chaque pays, un par langue de l'interface.
# La France garde l'identifiant « fr » de ses débuts.
KIOSKS = {
    "fr": ("fr",), "lu-it": ("it",), "lu-de": ("de",), "lu-es": ("es",), "lu-br": ("br",),
    "lu-nl": ("nl",), "lu-dk": ("dk",), "lu-no": ("no",), "lu-se": ("se",), "lu-fi": ("fi",),
    "lu-us": ("us", "gb"),
}
# Langues des titres traduits, avec les codes de langue d'Inducks correspondants.
TITLE_LANGS = {
    "en": ("en",), "it": ("it",), "de": ("de",), "es": ("es",), "pt": ("pt-br", "pt"),
    "nl": ("nl",), "da": ("da",), "nb": ("no", "nb"), "sv": ("sv",), "fi": ("fi",),
}
# Identifiants historiques des modes par pays.
COUNTRY_IDS = {"us": "us", "it": "it", "fr": "francais"}
COUNTRY_MIN_ITEMS = 4
# Un pays n'a son mode qu'avec au moins vingt dessinateurs : avec neuf noms proposés par
# partie, un plus petit vivier redonne sans cesse les mêmes (France, Argentine, Danemark).
COUNTRY_MIN_ARTISTS = 20

BEGINNER_NAMES = (
    "Carl Barks", "Don Rosa", "Romano Scarpa", "Giorgio Cavazzano", "Vicar", "Daan Jippes",
    "Floyd Gottfredson", "Giovan Battista Carpi", "Massimo De Vita", "William Van Horn",
    "Daniel Branca", "Silvia Ziche", "Marco Rota", "Paul Murry",
)
RECENT_YEARS = 20
DAILY_DAYS_AHEAD = 35
LAUNCH_DATE = dt.date(2026, 10, 9)

# Époques, d'après l'année de première publication de l'histoire.
ERAS = {"classiques": (None, 1979), "annees-80-90": (1980, 1999), "modernes": (2000, None)}

# Rotation des défis du jour, du lundi au dimanche.
# Les jours déjà publiés gardent leur mode : seule la suite du calendrier suit cette rotation.
DAILY_ROTATION = ("canards", "it", "classiques", "egmont", "souris", "modernes", "debutant")


@dataclass
class Mode:
    id: str
    name: str
    blurb: str
    # selection, universe (Canards, Souris), era (époque), country (nationalité),
    # production (code d'histoire) ou kiosk (pays de publication)
    kind: str = "selection"
    countries: tuple[str, ...] = ()
    items: list[dict] = field(default_factory=list)
    artists: list[str] = field(default_factory=list)
    # Nombre d'histoires jouables de chaque dessinateur dans ce mode.
    counts: list[int] = field(default_factory=list)
    # Poids de chaque dessinateur au tirage (notoriété).
    weights: list[float] = field(default_factory=list)
    # Histoires jouables de tous les dessinateurs du mode : sert à ranger les modes par pays.
    stories: int = 0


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


def stable_key(*parts: str) -> str:
    return hashlib.sha1("|".join(parts).encode()).hexdigest()


def fold(text: str) -> str:
    """Comparaison sans accents ni casse."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(c for c in decomposed if not unicodedata.combining(c)).casefold().strip()


def clean_name(fullname: str) -> str:
    return re.sub(r"\s+", " ", fullname).strip()


@dataclass
class BuildResult:
    """Tout ce que produit une construction, sans état gardé dans le module."""

    artists: dict[str, dict]
    modes: dict[str, Mode]
    titles: dict[str, dict[str, str]]
    recent_from: int
    # Toutes les cases jouables avant le choix des modes : identifiant -> dessinateur.
    eligible: dict[str, str]
    # Ce qui a été écarté parce que le dessin n'est pas (seulement) du dessinateur crédité,
    # ou n'est pas du Disney, par raison.
    excluded: dict[str, set[str]]
    # Notoriété de chaque dessinateur : nombre de parutions de ses histoires dans le monde.
    fame: Counter


@dataclass
class EntryScan:
    """Ce qu'un seul passage sur les parutions (la plus grosse table) permet de savoir."""

    # Parutions avec un scan public de page 1, sans redessin ni jeu.
    scanned: dict[str, dict]
    french_titles: dict[str, str]
    # Histoires parues récemment, par pays des kiosques.
    recent_stories: dict[str, set[str]]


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


def recent_issues_by_country(data: dict[str, list[dict]], today: dt.date) -> tuple[int, dict[str, str]]:
    """Numéros parus depuis RECENT_YEARS ans dans les pays des kiosques : numéro -> pays."""
    kiosk_countries = {country for countries in KIOSKS.values() for country in countries}
    pub_country = {
        row["publicationcode"]: row["countrycode"]
        for row in data["inducks_publication"]
        if row["countrycode"] in kiosk_countries
    }
    recent_from = today.year - RECENT_YEARS
    recent_issues = {
        row["issuecode"]: pub_country[row["publicationcode"]]
        for row in data["inducks_issue"]
        if row["publicationcode"] in pub_country
        and (year_of(row["oldestdate"]) or 0) >= recent_from
    }
    log.info("Numéros récents (depuis %d) dans les pays des kiosques : %d", recent_from, len(recent_issues))
    return recent_from, recent_issues


def screen_entries(
    data: dict[str, list[dict]],
    scans: dict[str, tuple[str, str]],
    versions: dict[str, tuple[str, str]],
    recent_issues: dict[str, str],
    excluded: dict[str, set[str]],
) -> EntryScan:
    recent_stories: dict[str, set[str]] = defaultdict(set)
    french_titles: dict[str, str] = {}
    scanned: dict[str, dict] = {}
    languages: Counter[str] = Counter()
    for row in data["inducks_entry"]:
        svc = row["storyversioncode"]
        if not svc:
            continue
        languages[row["languagecode"]] += 1
        if row["languagecode"] == "fr" and row["title"]:
            story = versions.get(svc, ("", ""))[0]
            if story and story not in french_titles:
                french_titles[story] = row["title"]
        country = recent_issues.get(row["issuecode"])
        if country:
            story = versions.get(svc, ("", ""))[0]
            if story:
                recent_stories[country].add(story)
        if row["entrycode"] in scans:
            # Parution redessinée, décalquée ou présentée comme un jeu : le scan montre
            # le trait de quelqu'un d'autre, ou un montage. Une autre parution peut servir.
            if RETOUCHED.search(row["changes"]) or ORIGINAL_ART_NOTE.search(row["entrycomment"]):
                excluded["parution redessinée ou décalquée"].add(row["entrycode"])
            elif GAME_ENTRY.search(row["entrycomment"]) or GAME_ENTRY.search(row["changes"]):
                excluded["parution présentée comme un jeu"].add(row["entrycode"])
            else:
                scanned[row["entrycode"]] = row
    log.info("Langues d'Inducks les plus présentes : %s", ", ".join(f"{k} ({v})" for k, v in languages.most_common(25)))
    for country in sorted(recent_stories):
        log.info("Histoires parues récemment, %s : %d", country, len(recent_stories[country]))
    return EntryScan(scanned, french_titles, recent_stories)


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


def pick_items(
    data: dict[str, list[dict]],
    scans: dict[str, tuple[str, str]],
    entries: EntryScan,
    versions: dict[str, tuple[str, str]],
    page_layout: set[str],
    credits: Credits,
    persons: dict[str, dict],
    excluded: dict[str, set[str]],
    universe: Universe | None = None,
) -> list[dict]:
    """Un item par histoire, de la main d'un seul dessinateur, en privilégiant un scan français."""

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

    best: dict[str, tuple[tuple, dict]] = {}
    for entrycode, entry in entries.scanned.items():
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
        world = story_universe(universe, storycode, svc) if universe else "d"
        if not world:
            excluded["hors des univers Canards et Souris (Winnie, Zorro, films…)"].add(storycode)
            continue
        if storycode in game_stories:
            excluded["jeu (cases à remettre dans l'ordre, devinette, quiz…)"].add(storycode)
            continue
        story = stories.get(storycode, {})
        titles = (story.get("title", ""), entries.french_titles.get(storycode, ""), entry["title"])
        if storycode.startswith(NOT_COMICS) or any(GAME_TITLE.search(fold(title)) for title in titles):
            excluded["page de jeux ou pas une bande dessinée (titre, production)"].add(storycode)
            continue
        if storycode in redrawn_stories:
            excluded["redessin d'une autre histoire (commentaire)"].add(storycode)
            continue
        if borrowed_from_someone_else(storycode, artist):
            excluded["dessin repris d'une histoire d'un autre dessinateur"].add(storycode)
            continue
        image, url = scans[entrycode]
        french = entry["languagecode"] == "fr" or url.rsplit("/", 1)[-1].startswith("fr_")
        rank = (0 if french else 1, 0 if svc.startswith(storycode) else 1, url)
        if storycode in best and best[storycode][0] <= rank:
            continue
        best[storycode] = (
            rank,
            {
                "id": svc,
                "story": storycode,
                "artist": artist,
                "image": image,
                "title": entries.french_titles.get(storycode) or story.get("title", "") or entry["title"],
                "originalTitle": story.get("title", ""),
                "year": year_of(story.get("firstpublicationdate", "")),
                "issue": entry["issuecode"],
                "lang": entry["languagecode"],
                "universe": world,
            },
        )
    items = [item for _, item in best.values()]
    log.info("Items jouables (dessinateur unique, scan public) : %d", len(items))
    for reason, codes in excluded.items():
        log.info("Écartés, %s : %d", reason, len(codes))
    return items


def translated_titles(data: dict[str, list[dict]], versions: dict[str, tuple[str, str]], stories: set[str]) -> dict[str, dict[str, str]]:
    """Titres dans les autres langues de l'interface : le plus fréquent parmi les parutions."""
    inducks_to_lang = {code: lang for lang, codes in TITLE_LANGS.items() for code in codes}
    title_counts: dict[str, dict[str, Counter]] = defaultdict(lambda: defaultdict(Counter))
    for row in data["inducks_entry"]:
        lang = inducks_to_lang.get(row["languagecode"])
        if not lang or not row["title"]:
            continue
        story = versions.get(row["storyversioncode"], ("", ""))[0]
        if story in stories:
            title_counts[lang][story][re.sub(r"\s+", " ", row["title"]).strip()] += 1
    titles = {
        lang: {story: counts.most_common(1)[0][0] for story, counts in per_story.items()}
        for lang, per_story in title_counts.items()
    }
    for lang in TITLE_LANGS:
        log.info("Titres traduits, %s : %d", lang, len(titles.get(lang, {})))
    return titles


def fill_mode(mode: Mode, by_artist: dict[str, list[dict]], keep, fame: Counter, *, min_items: int = MIN_ITEMS_PER_ARTIST) -> None:
    """Choisit les dessinateurs d'un mode, leurs poids au tirage et leurs cases."""
    pool: dict[str, list[dict]] = {}
    for artist, artist_items in by_artist.items():
        selected = [item for item in artist_items if keep(item)]
        if len(selected) >= min_items:
            selected.sort(key=lambda item: stable_key(mode.id, item["id"]))
            pool[artist] = selected
    # Les plus connus d'abord (parutions dans le monde), puis les plus fournis.
    ranked = sorted(pool, key=lambda a: (-fame[a], -len(pool[a]), a))
    # Tout le monde à partir de OPEN_THRESHOLD cases, ou moins pour les plus parus ; les petits ensembles sont complétés
    # par les plus connus jusqu'à MIN_ARTISTS_PER_MODE.
    chosen = [a for a in ranked if len(pool[a]) >= OPEN_THRESHOLD or fame[a] >= FAME_THRESHOLD]
    if len(chosen) < MIN_ARTISTS_PER_MODE:
        taken = set(chosen)
        extra = [a for a in ranked if a not in taken]
        chosen = sorted(chosen + extra[: MIN_ARTISTS_PER_MODE - len(chosen)], key=ranked.index)
    weights = [round(max(fame[a], 1) ** WEIGHT_EXPONENT, 2) for a in chosen]
    total = sum(weights) or 1
    mode.artists = chosen
    mode.counts = [len(pool[a]) for a in chosen]
    mode.weights = weights
    mode.items = []
    for artist, w in zip(chosen, weights):
        share = round(ITEMS_BUDGET * w / total)
        mode.items += pool[artist][: max(MIN_ITEMS_ALLOCATED, min(MAX_ITEMS_PER_ARTIST, share))]
    mode.stories = sum(len(items) for items in pool.values())


def build_modes(
    by_artist: dict[str, list[dict]],
    persons: dict[str, dict],
    recent_stories: dict[str, set[str]],
    recent_from: int,
    fame: Counter,
) -> dict[str, Mode]:
    def nationality(code: str) -> str:
        return persons[code]["nationalitycountrycode"]

    modes = {
        "egmont": Mode(
            "egmont",
            "Les histoires Egmont",
            "Vicar, Branca, Ferioli, Midthun : les histoires produites pour l'Europe du Nord.",
            kind="production",
        ),
        "tous": Mode(
            "tous",
            "Tous les dessinateurs",
            "Tous ceux qui ont au moins trente planches jouables, tous pays et toutes époques confondus.",
        ),
        "debutant": Mode(
            "debutant",
            "Débutant",
            "Les grands noms aux styles bien reconnaissables, pour se faire l'œil.",
        ),
        "canards": Mode("canards", "Canards", "Donald, Picsou, les neveux et toute la famille Duck.", kind="universe"),
        "souris": Mode("souris", "Souris", "Mickey, Minnie, Dingo, Pluto et leurs amis.", kind="universe"),
        "classiques": Mode("classiques", "Avant 1980", "Les histoires parues avant 1980.", kind="era"),
        "annees-80-90": Mode("annees-80-90", "1980 à 1999", "Les histoires parues de 1980 à 1999.", kind="era"),
        "modernes": Mode("modernes", "Depuis 2000", "Les histoires parues depuis 2000.", kind="era"),
    }

    def fill(mode: Mode, keep, **kwargs) -> None:
        fill_mode(mode, by_artist, keep, fame, **kwargs)

    # Les Français : nationalité française, ou nationalité non renseignée mais des histoires
    # surtout produites en France (codes « F »). Moins de planches scannées : quatre cases suffisent.
    french_made: dict[str, float] = {}
    for artist, artist_items in by_artist.items():
        french_made[artist] = sum(item["story"].startswith("F ") for item in artist_items) / len(artist_items)

    def is_french(code: str) -> bool:
        country = nationality(code)
        return country == "fr" or (not country and french_made.get(code, 0) >= 0.6)

    def country_of(code: str) -> str:
        return "fr" if is_french(code) else nationality(code)

    # Un mode par pays de naissance du trait, s'il a assez de dessinateurs pour varier les parties.
    countries = Counter(country_of(artist) for artist in by_artist if country_of(artist))
    for country in sorted(countries):
        mode_id = COUNTRY_IDS.get(country, f"pays-{country}")
        mode = Mode(mode_id, country.upper(), "", kind="country", countries=(country,))
        fill(mode, lambda item, c=country: country_of(item["artist"]) == c, min_items=COUNTRY_MIN_ITEMS)
        if len(mode.artists) >= max(COUNTRY_MIN_ARTISTS, ARTISTS_PER_GAME):
            modes[mode_id] = mode
        elif len(mode.artists) >= ARTISTS_PER_GAME:
            log.info("Pas de mode %s : %d dessinateurs seulement", mode_id, len(mode.artists))

    # Les codes d'histoire « D » sont ceux des productions Egmont (Danemark).
    fill(modes["egmont"], lambda item: item["story"].startswith("D "))
    fill(modes["tous"], lambda item: True)
    # Univers : une histoire où Canards et Souris se croisent n'entre dans aucun des deux.
    fill(modes["canards"], lambda item: item.get("universe") == "d")
    fill(modes["souris"], lambda item: item.get("universe") == "m")
    for era_id, (start, end) in ERAS.items():
        fill(
            modes[era_id],
            lambda item, start=start, end=end: bool(item["year"])
            and (start is None or item["year"] >= start)
            and (end is None or item["year"] <= end),
        )

    for kiosk_id, kiosk_countries in KIOSKS.items():
        published = set().union(*(recent_stories.get(c, set()) for c in kiosk_countries))
        mode = Mode(kiosk_id, "Kiosque", f"Tout ce qui y a paru depuis {recent_from}.", kind="kiosk", countries=kiosk_countries)
        fill(mode, lambda item, p=published: item["story"] in p)
        modes[kiosk_id] = mode

    wanted = {fold(name) for name in BEGINNER_NAMES}
    beginners = {code for code in by_artist if fold(persons[code]["fullname"]) in wanted}
    log.info("Débutant : %d dessinateurs trouvés sur %d", len(beginners), len(wanted))
    fill(modes["debutant"], lambda item: item["artist"] in beginners)

    for mode in list(modes.values()):
        if len(mode.artists) < ARTISTS_PER_GAME:
            log.warning("Mode %s ignoré : %d dessinateurs seulement", mode.id, len(mode.artists))
            del modes[mode.id]
        else:
            log.info("Mode %-9s %3d dessinateurs, %5d cases", mode.id, len(mode.artists), len(mode.items))
            log.info("    %s", ", ".join(f"{clean_name(persons[a]['fullname'])} ({n}, poids {w})" for a, n, w in zip(mode.artists[:25], mode.counts, mode.weights)))
    return modes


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


def build(data: dict[str, list[dict]], today: dt.date, archived_stories: frozenset[str] | set[str] = frozenset()) -> BuildResult:
    """archived_stories : histoires des défis déjà publiés, dont on garde les titres traduits
    même quand elles ont quitté les modes."""
    excluded: dict[str, set[str]] = defaultdict(set)
    sites = image_sites(data)
    # 1. Scans publics de premières pages.
    scans = first_page_scans(data, sites)
    versions, page_layout = index_versions(data)
    # 2. Publications récentes de chaque pays (pour les kiosques), titres français, et
    #    parutions dont le scan peut servir.
    recent_from, recent_issues = recent_issues_by_country(data, today)
    entries = screen_entries(data, scans, versions, recent_issues, excluded)
    # 3. Un seul dessinateur, sans doute sur l'attribution, et de sa main.
    credits = index_credits(data, versions, {row["storyversioncode"] for row in entries.scanned.values()})
    persons = {row["personcode"]: row for row in data["inducks_person"]}
    # 4. Un item par histoire des univers Canards et Souris, en privilégiant un scan d'édition française.
    universe = index_universe(data, {row["storyversioncode"] for row in entries.scanned.values()})
    items = pick_items(data, scans, entries, versions, page_layout, credits, persons, excluded, universe)
    by_artist: dict[str, list[dict]] = defaultdict(list)
    for item in items:
        by_artist[item["artist"]].append(item)
    titles = translated_titles(data, versions, {item["story"] for item in items} | set(archived_stories))
    # 5. Modes de jeu, puis fiches des dessinateurs qui y figurent.
    modes = build_modes(by_artist, persons, entries.recent_stories, recent_from, credits.fame)
    artists = artist_cards(data, persons, {a for mode in modes.values() for a in mode.artists})
    return BuildResult(
        artists=artists,
        modes=modes,
        titles=titles,
        recent_from=recent_from,
        eligible={item["id"]: item["artist"] for item in items},
        excluded=excluded,
        fame=credits.fame,
    )


# --------------------------------------------------------------------------
# Défis du jour


def weighted_sample(rng: random.Random, codes: list[str], weights: list[float], k: int) -> list[str]:
    """Tirage sans remise : les dessinateurs les plus connus sortent plus souvent."""
    pool = list(zip(codes, weights or [1.0] * len(codes)))
    chosen = []
    while len(chosen) < k and pool:
        total = sum(max(w, 0.0001) for _, w in pool)
        pick = rng.random() * total
        for index, (code, w) in enumerate(pool):
            pick -= max(w, 0.0001)
            if pick <= 0:
                break
        chosen.append(code)
        pool.pop(index)
    return chosen


def daily_game(mode: Mode, day: dt.date, avoid: set[str] | frozenset[str] = frozenset(), pinned: dict[str, str] | None = None) -> dict:
    """avoid : cases déjà prévues un autre jour (on n'y revient qu'à court de cases).
    pinned : réponse publiée des cases des jours déjà parus. Une case réattribuée depuis par
    Inducks n'est jamais reprise : l'archive garde son ancienne réponse, le défi serait faux."""
    # Graine historique (ancien nom du jeu) : la changer referait tous les défis à venir.
    rng = random.Random(f"coup-de-patte/{day.isoformat()}/{mode.id}")
    artists = weighted_sample(rng, mode.artists, mode.weights, ARTISTS_PER_GAME)
    answers = rng.sample(artists, ROUNDS_PER_GAME)
    by_artist: dict[str, list[dict]] = defaultdict(list)
    for item in mode.items:
        by_artist[item["artist"]].append(item)
    pinned = pinned or {}
    rounds = []
    for a in answers:
        pool = sorted(by_artist[a], key=lambda i: i["id"])
        safe = [i for i in pool if pinned.get(i["id"], a) == a]
        fresh = [i for i in safe if i["id"] not in avoid]
        rounds.append(rng.choice(fresh or safe or pool)["id"])
    return {"mode": mode.id, "artists": sorted(artists), "rounds": rounds}


def frozen_until(today: dt.date) -> dt.date:
    """Dernier jour déjà publié : demain a déjà commencé pour les fuseaux en avance sur UTC."""
    return today + dt.timedelta(days=1)


def broken_game(game: dict, eligible: dict[str, str]) -> bool:
    """Défi qu'on ne pourrait plus gagner : une case n'est plus jouable, ou son dessinateur
    (réattribué depuis par Inducks) n'est plus parmi les neuf proposés, ou deux cases ont
    désormais le même dessinateur."""
    answers = [eligible.get(item_id) for item_id in game["rounds"]]
    return any(a not in game["artists"] for a in answers) or len(set(answers)) != len(answers)


def extend_daily(
    previous: dict,
    modes: dict[str, Mode],
    today: dt.date,
    eligible: dict[str, str] | None = None,
    pinned: dict[str, str] | None = None,
    reschedule: bool = False,
) -> dict:
    """Ajoute les jours manquants sans toucher aux jours déjà joués.

    reschedule : refait tous les jours pas encore publiés (après un changement de rotation).

    Un jour à venir qu'on ne pourrait plus gagner (case écartée, scan retiré, dessin
    réattribué) est refait : personne ne l'a encore vu. Les jours passés, aujourd'hui et
    demain ne bougent jamais. pinned : réponse publiée de chaque case des jours parus.
    """
    days = dict(previous.get("days", {}))
    if reschedule:
        days = {key: game for key, game in days.items() if dt.date.fromisoformat(key) <= frozen_until(today)}

    def scheduled(except_key: str) -> set[str]:
        return {i for key, game in days.items() if key != except_key for i in game["rounds"]}

    if eligible:
        for key, game in list(days.items()):
            day = dt.date.fromisoformat(key)
            if day > frozen_until(today) and broken_game(game, eligible):
                mode = modes.get(game["mode"]) or modes.get(DAILY_ROTATION[day.weekday()]) or next(iter(modes.values()))
                days[key] = daily_game(mode, day, scheduled(key), pinned)
                log.info("Défi du %s refait : une de ses cases n'est plus jouable telle quelle", key)
    first = min(LAUNCH_DATE, today)
    day = first
    while day <= today + dt.timedelta(days=DAILY_DAYS_AHEAD):
        key = day.isoformat()
        if key not in days:
            mode_id = DAILY_ROTATION[day.weekday()]
            mode = modes.get(mode_id) or next(iter(modes.values()))
            days[key] = daily_game(mode, day, scheduled(key), pinned)
        day += dt.timedelta(days=1)
    return {"launch": LAUNCH_DATE.isoformat(), "days": dict(sorted(days.items()))}


# --------------------------------------------------------------------------
# Écriture


def compact_item(item: dict) -> list:
    """Format compact : [id, histoire, dessinateur, image, titre, titre original, année, numéro]."""
    title = item["title"]
    original = item["originalTitle"] if item["originalTitle"] != title else ""
    return [
        item["id"], item["story"], item["artist"], item["image"],
        title, original, item["year"], item["issue"],
    ]


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=False)
    path.write_text(text + "\n", encoding="utf-8")


def write_outputs(
    out: Path,
    artists: dict,
    modes: dict[str, Mode],
    today: dt.date,
    source: str,
    titles: dict[str, dict[str, str]] | None = None,
    recent_from: int | None = None,
    eligible: dict[str, str] | None = None,
    reschedule: bool = False,
) -> None:
    daily_path = out / "daily.json"
    previous = json.loads(daily_path.read_text(encoding="utf-8")) if daily_path.exists() else {}
    old_items = {}
    old_path = out / "archive.json"
    if old_path.exists():
        old_items = {row[0]: row for row in json.loads(old_path.read_text(encoding="utf-8"))["items"]}
    # Réponse publiée des cases des jours déjà parus : elle ne changera plus.
    pinned = {
        item_id: old_items[item_id][2]
        for key, game in previous.get("days", {}).items()
        if dt.date.fromisoformat(key) <= frozen_until(today)
        for item_id in game["rounds"]
        if item_id in old_items
    }

    # Les défis déjà publiés doivent rester jouables : leurs cases restent dans l'archive,
    # même si elles ont quitté les modes depuis.
    daily = extend_daily(previous, modes, today, eligible, pinned, reschedule)
    needed = {i for game in daily["days"].values() for i in game["rounds"]}

    all_items = {item["id"]: item for mode in modes.values() for item in mode.items}
    # Les cases des jours déjà publiés gardent leur ligne telle quelle : si Inducks réattribue
    # une case, la réponse d'un défi déjà joué (ou en cours) ne doit pas changer.
    frozen = {
        item_id
        for key, game in daily["days"].items()
        if dt.date.fromisoformat(key) <= frozen_until(today)
        for item_id in game["rounds"]
    }
    archive_rows = []
    for item_id in sorted(needed):
        if item_id in frozen and item_id in old_items:
            archive_rows.append(old_items[item_id])
        elif item_id in all_items:
            archive_rows.append(compact_item(all_items[item_id]))
        elif item_id in old_items:
            archive_rows.append(old_items[item_id])
    # Les neuf dessinateurs de chaque défi, leurre compris, doivent rester connus.
    archived_artists = {row[2] for row in archive_rows} | {
        code for game in daily["days"].values() for code in game["artists"]
    }
    old_artists = {}
    if old_path.exists():
        old_artists = json.loads(old_path.read_text(encoding="utf-8")).get("artists", {})
    archive_artist_info = {
        code: artists.get(code) or old_artists.get(code)
        for code in sorted(archived_artists)
        if artists.get(code) or old_artists.get(code)
    }

    # Un mode qui n'a plus assez de dessinateurs disparaît aussi des fichiers publiés.
    for stale in out.glob("mode-*.json"):
        if stale.stem.removeprefix("mode-") not in modes:
            stale.unlink()
            log.info("Mode retiré : %s", stale.name)
    for mode in modes.values():
        write_json(
            out / f"mode-{mode.id}.json",
            {
                "mode": mode.id,
                "artists": mode.artists,
                "counts": mode.counts,
                "weights": mode.weights,
                "items": [compact_item(i) for i in mode.items],
            },
        )
    write_json(out / "artists.json", artists)
    # Titres traduits, limités aux histoires réellement jouables (modes et défis du jour).
    in_play = {item["story"] for mode in modes.values() for item in mode.items} | {row[1] for row in archive_rows}
    for lang, by_story in (titles or {}).items():
        write_json(out / "titles" / f"{lang}.json", {story: by_story[story] for story in sorted(in_play) if story in by_story})
    write_json(daily_path, daily)
    write_json(old_path, {"artists": archive_artist_info, "items": archive_rows})
    write_json(
        out / "meta.json",
        {
            "generated": today.isoformat(),
            "source": source,
            "rounds": ROUNDS_PER_GAME,
            "artistsPerGame": ARTISTS_PER_GAME,
            "recentFrom": recent_from,
            "modes": [
                {
                    "id": m.id,
                    "kind": m.kind,
                    "countries": list(m.countries),
                    "name": m.name,
                    "blurb": m.blurb,
                    "artists": len(m.artists),
                    "items": len(m.items),
                    "stories": m.stories,
                    "faces": m.artists[:4],
                    "cover": mode_cover(m),
                }
                for m in modes.values()
            ],
        },
    )
    log.info("Fichiers écrits dans %s", out)


def mode_cover(mode: Mode) -> str | None:
    """Image de la vignette du mode : une planche d'un de ses dessinateurs les plus connus,
    toujours la même tant qu'elle reste jouable."""
    faces = set(mode.artists[:4])
    pool = sorted((item for item in mode.items if item["artist"] in faces), key=lambda item: item["id"])
    if not pool:
        return None
    return random.Random(f"cover/{mode.id}").choice(pool)["image"]


def suspicious_drop(previous_meta: dict | None, modes: dict[str, Mode]) -> str | None:
    """Un export incomplet ferait fondre le jeu d'un coup : on le signale plutôt que publier."""
    if not previous_meta:
        return None
    before = {mode["id"]: mode for mode in previous_meta.get("modes", [])}
    if len(modes) < 0.8 * len(before):
        return f"{len(modes)} modes au lieu de {len(before)}"
    old, new = before.get("tous"), modes.get("tous")
    if old and new and len(new.artists) < 0.8 * old["artists"]:
        return f"{len(new.artists)} dessinateurs dans « Tous » au lieu de {old['artists']}"
    return None


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    # Jour UTC : celui du calendrier des défis, quel que soit le fuseau de la machine.
    parser.add_argument("--today", type=dt.date.fromisoformat, default=dt.datetime.now(dt.timezone.utc).date())
    parser.add_argument("--source", default="https://inducks.org/inducks/isv.tgz")
    parser.add_argument("--force", action="store_true", help="publier même si le jeu rétrécit beaucoup d'un coup")
    parser.add_argument("--reschedule", action="store_true", help="refaire les défis pas encore publiés (nouvelle rotation)")
    args = parser.parse_args(list(argv) if argv is not None else None)

    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)
    data = load_tables(args.archive)
    archive_path = args.out / "archive.json"
    archived = {row[1] for row in json.loads(archive_path.read_text(encoding="utf-8"))["items"]} if archive_path.exists() else set()
    result = build(data, args.today, archived)
    if len(result.modes) < 2:
        log.error("Trop peu de modes jouables, on garde les données précédentes.")
        return 1
    meta_path = args.out / "meta.json"
    drop = suspicious_drop(json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else None, result.modes)
    if drop and not args.force:
        log.error("Le jeu rétrécit d'un coup (%s) : export incomplet ? On garde les données précédentes (--force pour passer outre).", drop)
        return 1
    write_outputs(
        args.out, result.artists, result.modes, args.today, args.source, result.titles, result.recent_from, result.eligible, args.reschedule
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
