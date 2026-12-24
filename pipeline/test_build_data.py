"""Tests du pipeline sur une petite archive Inducks fabriquée à la main.

Lancer : python -m unittest discover -s pipeline
"""

from __future__ import annotations

import datetime as dt
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import build_data as bd

TODAY = dt.date(2026, 10, 9)


def isv(header: list[str], rows: list[list[str]]) -> bytes:
    lines = ["^".join(header)] + ["^".join(map(str, row)) for row in rows]
    return ("\n".join(lines) + "\n").encode("utf-8")


def make_archive(path: Path, traced: frozenset[str] = frozenset()) -> None:
    files: dict[str, bytes] = {}
    files["inducks_site.isv"] = isv(
        ["sitecode", "urlbase", "images", "sitename"],
        [
            ["webusers", "https://outducks.org/webusers/webusers/", "Y", "Web"],
            ["thumbnails3", "https://outducks.org/thumbnails3/", "Y", "Mini"],
            ["link", "https://example.org/", "N", "Liens"],
        ],
    )
    persons, stories, versions, jobs, entries, urls = [], [], [], [], [], []
    issues = [
        ["fr/PM 500", "fr/PM", "2015-03-01"],
        ["fr/PM 100", "fr/PM", "1975-03-01"],
        ["us/WDC 100", "us/WDC", "1950-01-01"],
    ]
    for nat, prefix, count in (("us", "U", 10), ("it", "I", 10), ("fr", "F", 9), ("", "N", 1)):
        for a in range(count):
            code = f"{prefix}{a}"
            persons.append([code, nat, f"Artiste {code}", "N", "1930-01-01", "", f"{code}.jpg"])
            for s in range(8 if nat not in ("fr", "") else 5):
                storycode = f"{'F' if prefix == 'N' else prefix} {prefix}{a}-{s}"
                svc = f"{storycode}A"
                stories.append([storycode, f"Story {storycode}", f"19{50 + s}-01-01", "", prefix])
                versions.append([svc, storycode, "n", "10", "4"])
                jobs.append([svc, code, "a", "N"])
                jobs.append([svc, "W1", "s", "N"])
                issue = "fr/PM 500" if s < 6 else "us/WDC 100"
                for printing in range(2):
                    entrycode = f"e{prefix}{a}{s}{printing}"
                    lang = "fr" if printing == 0 else "en"
                    changes = "traced" if svc in traced else ""
                    entries.append([entrycode, issue, svc, lang, f"{'Titre' if lang == 'fr' else 'Title'} {storycode}", "Y", "N", "N", "", changes])
                    filename = f"{lang}_{prefix.lower()}{a}{s}_001.jpg"
                    urls.append([entrycode, "webusers", "1", f"2020/01/{filename}", storycode, "Y"])
                    urls.append([entrycode, "thumbnails3", "1", f"webusers/{filename}", storycode, "Y"])
    # Cas à écarter : deux dessinateurs, attribution douteuse, couverture, scan privé,
    # puis les dessins qui ne sont pas de la main du dessinateur crédité : remake d'une
    # histoire d'un autre, parution décalquée, jeu, sous-série de jeux, redessin annoncé,
    # et enfin une histoire non Disney (en-tête « Q » d'Inducks).
    # X 9 (simple suite) et X 11 (remake de sa propre histoire) restent jouables.
    persons.append(["?", "", "?", "Y", "", "", ""])
    references = [
        ["X 6", "I I0-0", "9"],
        ["X 9", "I I0-0", "4"],
        ["X 11", "U U1-0", "9"],
        ["X 13", "I I0-1", "77"],
    ]
    subseries = [["X 10", "Order the panels"], ["X 19", "Maze"]]
    for svc, artists, cover, public, comment, changes, storycomment, issue in (
        ("X 1A", ["U1", "U2"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 2A", ["U1"], "1", "Y", "", "", "", "fr/PM 500"),
        ("X 3A", ["U1"], "0", "N", "", "", "", "fr/PM 500"),
        ("X 4A", ["?"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 5A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 6A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 7A", ["U1"], "0", "Y", "", "redrawn/traced", "", "fr/PM 500"),
        ("X 8A", ["U1"], "0", "Y", "[game]", "", "", "fr/PM 500"),
        ("X 9A", ["U1"], "0", "Y", "", "", "", "us/WDC 100"),
        ("X 10A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 11A", ["U1"], "0", "Y", "", "", "", "us/WDC 100"),
        ("X 12A", ["U1"], "0", "Y", "", "", "Redrawn with ducks instead of mice", "fr/PM 500"),
        ("X 13A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 14A", ["U1"], "0", "Y", "[pg;1] [org.art:TeA]", "", "", "fr/PM 500"),
        ("X 15A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 16A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 17A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 18A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 19A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 20A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("X 21A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
        ("IC DGIO 3A", ["U1"], "0", "Y", "", "", "", "fr/PM 500"),
    ):
        storycode = svc[:-1]
        title = "Mickey-énigme" if svc == "X 20A" else "Piège"
        stories.append([storycode, title, "1960", storycomment, "Q" if svc == "X 15A" else "X"])
        # Une couverture : version de genre « c » (cover) et non « n ».
        kind = "c" if cover == "1" else "n"
        versions.append([svc, storycode, kind, "0" if svc == "X 5A" else "10", "1" if svc == "X 5A" else "4"])
        for artist in artists:
            jobs.append([svc, artist, "a", "N"])
        entries.append([f"e{svc}", issue, svc, "fr", "Piège", "Y", "N", "N", comment, changes])
        urls.append([f"e{svc}", "webusers", "1", f"2020/01/fr_{svc}.jpg", storycode, public])

    # Univers : toutes les histoires ont Donald pour héros, sauf X 16 (Winnie l'ourson),
    # X 17 (sans héros, Bambi et Pan-Pan seulement), X 18 (sans héros, mais Donald et Daisy)
    # et X 21 (Gus et Jaq de Cendrillon, rattachés aux Canards par Inducks, avec Lucifer).
    heroes = [[row[0], "DD"] for row in stories if row[0] not in ("X 16", "X 17", "X 18", "X 21")]
    heroes += [["X 16", "WTP"], ["X 17", "--"], ["X 18", "D+D"], ["X 21", "GJ"]]
    appearances = [["X 17A", "Bambi", "N"], ["X 17A", "Thumper", "N"], ["X 18A", "DD", "N"], ["X 18A", "DA", "N"], ["X 18A", "Bambi", "N"]]
    appearances += [["X 21A", "Gus from GJ", "N"], ["X 21A", "Jaq", "N"], ["X 21A", "Lucifer", "N"]]
    files["inducks_herocharacter.isv"] = isv(["storycode", "charactercode", "number", "doubt"], [[*row, "0", "N"] for row in heroes])
    files["inducks_ucrelation.isv"] = isv(
        ["universecode", "charactercode"],
        [
            ["Ducks", "DD"], ["Ducks", "DA"], ["Mice", "MM"], ["Winnie the Pooh", "WTP"], ["Bambi", "Bambi"], ["Bambi", "Thumper"],
            ["Ducks", "Gus from GJ"], ["Cinderella", "Gus from GJ"], ["Ducks", "Jaq"], ["Cinderella", "Jaq"], ["Cinderella", "Lucifer"],
        ],
    )
    files["inducks_appearance.isv"] = isv(["storyversioncode", "charactercode", "number", "appearancecomment", "doubt"], [[a, c, "0", "", d] for a, c, d in appearances])

    # Nom complet de trois mots avec un alias officiel plus court : c'est l'alias qui s'affiche.
    persons = [[*row[:2], "Ignazio Uno Secondo", *row[3:]] if row[0] == "I1" else row for row in persons]
    files["inducks_personalias.isv"] = isv(
        ["personcode", "surname", "givenname", "official"],
        [["I1", "Uno", "Nazio", "Y"], ["I1", "Secondo", "Ignazio Uno", "Y"], ["I2", "Due", "Ignored", "N"]],
    )
    files["inducks_person.isv"] = isv(
        ["personcode", "nationalitycountrycode", "fullname", "isfake", "borndate", "deceaseddate", "photofilename"],
        persons,
    )
    files["inducks_story.isv"] = isv(["storycode", "title", "firstpublicationdate", "storycomment", "storyheadercode"], stories)
    files["inducks_storyreference.isv"] = isv(["fromstorycode", "tostorycode", "referencereasonid"], references)
    files["inducks_referencereason.isv"] = isv(
        ["referencereasonid", "referencereasontext"], [["4", "sequel"], ["9", "remake"], ["77", "panel 3, page 9"], ["78", "plot reused"]]
    )
    files["inducks_storysubseries.isv"] = isv(["storycode", "subseriescode", "storysubseriescomment"], [[*row, ""] for row in subseries])
    files["inducks_subseries.isv"] = isv(
        ["subseriescode", "subseriesname", "official", "subseriescomment", "subseriescategory"],
        [["Order the panels", "Order the panels", "Y", "", "Games"], ["Maze", "Maze", "Y", "", "Games"], ["Detective Donald", "Detective Donald", "Y", "", "Italy"]],
    )
    files["inducks_storyversion.isv"] = isv(["storyversioncode", "storycode", "kind", "entirepages", "rowsperpage"], versions)
    files["inducks_storyjob.isv"] = isv(["storyversioncode", "personcode", "plotwritartink", "doubt"], jobs)
    files["inducks_entry.isv"] = isv(
        ["entrycode", "issuecode", "storyversioncode", "languagecode", "title", "reallytitle", "mirrored", "sideways", "entrycomment", "changes"],
        entries,
    )
    files["inducks_entryurl.isv"] = isv(["entrycode", "sitecode", "pagenumber", "url", "storycode", "public"], urls)
    files["inducks_issue.isv"] = isv(["issuecode", "publicationcode", "oldestdate"], issues)
    files["inducks_publication.isv"] = isv(
        ["publicationcode", "countrycode"], [["fr/PM", "fr"], ["us/WDC", "us"]]
    )
    files["createtables.sql"] = b"-- inutile ici\n"
    with tarfile.open(path, "w:gz") as tar:
        for name, payload in files.items():
            info = tarfile.TarInfo(f"isv/{name}")
            info.size = len(payload)
            tar.addfile(info, io.BytesIO(payload))


class PipelineTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.archive = self.root / "isv.tgz"
        make_archive(self.archive)
        self.out = self.root / "data"
        self.reserve = self.root / "reserve.json"
        # L'archive d'essai n'a que huit planches par dessinateur, et des noms à elle.
        for name, value in (("OPEN_THRESHOLD", 8), ("KNOWN_NAMES", ("Artiste U3", "Nazio Uno", "Inconnu au bataillon"))):
            patcher = mock.patch.object(bd, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def run_pipeline(self, *extra: str) -> int:
        return bd.main(["--archive", str(self.archive), "--out", str(self.out), "--reserve", str(self.reserve), "--today", TODAY.isoformat(), *extra])

    def read(self, name: str):
        return json.loads((self.out / name).read_text(encoding="utf-8"))

    def read_reserve(self):
        return json.loads(self.reserve.read_text(encoding="utf-8"))

    def test_pages_and_filters(self) -> None:
        self.assertEqual(self.run_pipeline(), 0)
        reserve = self.read_reserve()
        stories = {row[0] for row in reserve["pages"]}
        # 20 dessinateurs à huit histoires, dix à cinq, et trois pièges qui n'en sont pas.
        self.assertEqual(len(stories), 20 * 8 + 10 * 5 + 3)
        traps = ("X 1", "X 2", "X 3", "X 4", "X 5", "X 6", "X 7", "X 8", "X 10", "X 12", "X 13", "X 14", "X 15", "X 16", "X 17")
        for trap in (*traps, "X 19", "X 20", "X 21", "IC DGIO 3"):
            self.assertNotIn(trap, stories)
        # Sans héros, mais avec Donald et Daisy : l'histoire reste. Une simple suite, ou le remake
        # de sa propre histoire, restent de la main du dessinateur.
        self.assertLessEqual({"X 18", "X 9", "X 11"}, stories)
        excluded = bd.build(bd.load_tables(self.archive)).excluded
        self.assertEqual(len(excluded["dessin repris d'une histoire d'un autre dessinateur"]), 2)
        self.assertEqual(excluded["histoire non Disney (en-tête Q d'Inducks)"], {"X 15"})
        self.assertEqual(excluded["hors des univers Canards et Souris (Winnie, Zorro, films…)"], {"X 16", "X 17", "X 21"})
        self.assertEqual(excluded["jeu (cases à remettre dans l'ordre, devinette, quiz…)"], {"X 10", "X 19"})
        self.assertEqual(excluded["page de jeux ou pas une bande dessinée (titre, production)"], {"X 20", "IC DGIO 3"})
        # Le scan de l'édition française est préféré, jamais le site de vignettes.
        self.assertTrue(all("/fr_" in row[2] and "thumbnails" not in row[2] for row in reserve["pages"]))

    def test_artists_of_the_game(self) -> None:
        self.run_pipeline()
        reserve = self.read_reserve()
        # Huit planches au moins : les Français d'essai n'en ont que cinq.
        self.assertEqual({code[0] for code in reserve["weights"]}, {"U", "I"})
        artists = self.read("artists.json")
        self.assertEqual(set(artists), set(reserve["weights"]))
        self.assertEqual(artists["I1"]["name"], "Nazio Uno")
        self.assertEqual(artists["I2"]["name"], "Artiste I2")
        # Les grands noms, dans l'ordre de la liste ; un nom introuvable est ignoré.
        self.assertEqual(reserve["known"], ["U3", "I1"])
        self.assertEqual(self.read("meta.json"), {"generated": TODAY.isoformat(), "source": "https://inducks.org/inducks/isv.tgz", "artists": 20, "known": 2, "pages": 213})

    def test_printed_year_and_country(self) -> None:
        self.run_pipeline()
        rows = {row[0]: row for row in self.read_reserve()["pages"]}
        # Une histoire de 1950 scannée dans un Picsou Magazine de 2015 : les deux années se lisent.
        self.assertEqual(rows["U U0-0"][3:], [1950, 2015, "fr", "d"])
        self.assertEqual(rows["U U0-6"][3:], [1956, 1950, "us", "d"])

    def test_titles_by_language(self) -> None:
        self.run_pipeline()
        reserve = self.read_reserve()
        # Dans la langue du scan : son titre. Ailleurs : le titre courant dans cette langue, sinon l'original.
        self.assertEqual(reserve["titles"]["fr"]["U U0-0"], "Titre U U0-0")
        self.assertEqual(reserve["titles"]["en"]["U U0-0"], "Title U U0-0")
        self.assertEqual(reserve["titles"]["it"]["U U0-0"], "Story U U0-0")
        # « Le bon titre » : une planche par langue, avec le titre de ce numéro-là.
        local = {row[0]: row for row in reserve["local"]["en"]}
        self.assertIn("/en_", local["U U0-0"][2])
        self.assertEqual(local["U U0-0"][7], "Title U U0-0")
        self.assertEqual(reserve["local"]["it"], [])

    def test_usual_title_is_the_most_printed(self) -> None:
        issues = bd.Issues({}, {}, {"a": "1950", "b": "1990", "c": "2001"})
        entries = [("a", "Le trésor"), ("b", "Le pont perdu !"), ("c", "Le Pont Perdu"), ("c", "Une faute")]
        data = {
            "inducks_story": [{"storycode": "S 1", "title": "The Lost Bridge"}],
            "inducks_entry": [{"languagecode": "fr", "title": title, "reallytitle": "N" if title == "Une faute" else "Y", "storyversioncode": "S 1A", "issuecode": issue} for issue, title in entries],
        }
        page = {"story": "S 1", "lang": "de", "title": "Die Brücke"}
        titles = bd.display_titles(data, {"S 1A": ("S 1", "n")}, [page], issues)
        # Deux graphies d'un même titre comptent ensemble ; la plus récente s'affiche.
        self.assertEqual(titles["fr"]["S 1"], "Le Pont Perdu")
        self.assertEqual(titles["de"]["S 1"], "Die Brücke")
        self.assertEqual(titles["en"]["S 1"], "The Lost Bridge")

    def test_clean_title(self) -> None:
        self.assertEqual(bd.clean_title('  "Un fameux  coup de patte" '), "Un fameux coup de patte")
        self.assertEqual(bd.clean_title('"Oui" ou "non"'), '"Oui" ou "non"')
        self.assertEqual(bd.clean_title("(no title)"), "")

    def test_traced_printing_leaves_the_game(self) -> None:
        make_archive(self.archive, traced=frozenset({"U U0-0A"}))
        self.run_pipeline()
        self.assertNotIn("U U0-0", {row[0] for row in self.read_reserve()["pages"]})

    def test_sudden_shrink_is_refused(self) -> None:
        self.run_pipeline()
        meta = self.read("meta.json")
        (self.out / "meta.json").write_text(json.dumps({**meta, "pages": 1000}), encoding="utf-8")
        self.assertEqual(self.run_pipeline(), 1)
        self.assertEqual(self.run_pipeline("--force"), 0)
        # Le fichier d'avant décembre 2026 décrivait des modes de jeu : rien à comparer.
        (self.out / "meta.json").write_text(json.dumps({"modes": [{"id": "tous", "artists": 900}]}), encoding="utf-8")
        self.assertEqual(self.run_pipeline(), 0)


class FilterTest(unittest.TestCase):
    """Filtres sur des textes réels d'Inducks."""

    def test_story_universe(self) -> None:
        universe = bd.Universe(
            of_character={
                "DD": frozenset({"Ducks", "Epic Mickey"}),
                "MM": frozenset({"Mice"}),
                "YDD": frozenset({"Paperino Paperotto"}),
                "JOC": frozenset({"Carioca"}),
                "WTP": frozenset({"Winnie the Pooh"}),
                "Humphrey Bear": frozenset({"Ducks", "misc"}),
                "Calico": frozenset({"misc"}),
                "Chip": frozenset({"Chip 'n' Dale Rescue Rangers", "Forest"}),
            },
            heroes={"A": ["DD"], "B": ["MM", "DD"], "C": ["JOC"], "D": ["WTP", "DD"], "E": [], "F": [], "G": ["YDD"], "H": ["D+D"], "I": []},
            appearances={"Ev": ["DD", "Chip"], "Fv": ["Chip", "Calico"], "Hv": ["DD", "MM"], "Iv": ["Calico"]},
        )
        self.assertEqual(bd.story_universe(universe, "A", "Av"), "d")
        self.assertEqual(bd.story_universe(universe, "B", "Bv"), "dm")
        self.assertIsNone(bd.story_universe(universe, "C", "Cv"))
        # Un héros des Canards suffit, même accompagné d'un autre.
        self.assertEqual(bd.story_universe(universe, "D", "Dv"), "d")
        self.assertEqual(bd.story_universe(universe, "E", "Ev"), "d")
        self.assertIsNone(bd.story_universe(universe, "F", "Fv"))
        self.assertEqual(bd.story_universe(universe, "G", "Gv"), "d")
        self.assertEqual(bd.story_universe(universe, "H", "Hv"), "dm")
        # Personnages sans univers connu (« misc ») : rien ne prouve qu'on est chez les Canards.
        self.assertIsNone(bd.story_universe(universe, "I", "Iv"))

    def test_borrowed_art_reasons(self) -> None:
        def borrowed(text: str) -> bool:
            return bool(bd.BORROWED_ART.search(text)) and not bd.IDEA_ONLY.search(text)

        for text in ("remake", "panels reused", "cover;re-use art", "flashback", "reproduction of panels"):
            self.assertTrue(borrowed(text), text)
        # Dessin neuf : histoire-cadre, inspiration, dialogue ou titre repris, simple suite.
        for text in (
            "Brazilian frame story",
            "frame story",
            "panel 2.2; inspirated by",
            "dialogue page 1, panel 1-4",
            "quoting the title of story I TL 2292-1, panel 9.4",
            "sequel",
            "plot reused",
        ):
            self.assertFalse(borrowed(text), text)

    def test_game_printings(self) -> None:
        for text in ("[game]", "[comm-fr;Jeu]", "[jeu du texte codé]", "Game, first panel cut", "[puzzle]"):
            self.assertTrue(bd.GAME_ENTRY.search(text), text)
        for text in ("[pg;1]", "[comm-fr;Jeudi]", "[org.art:TeA]", ""):
            self.assertFalse(bd.GAME_ENTRY.search(text), text)

    def test_missing_column_stops_the_build(self) -> None:
        stream = io.StringIO("storyversioncode^personcode^plotwritartink\nX^Y^a\n")
        with self.assertRaises(SystemExit):
            list(bd.iter_isv(stream, bd.TABLES["inducks_storyjob"], "inducks_storyjob"))


if __name__ == "__main__":
    unittest.main()
