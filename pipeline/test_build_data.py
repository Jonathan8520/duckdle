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


def make_archive(path: Path, traced: frozenset[str] = frozenset(), reassigned: dict[str, str] | None = None) -> None:
    reassigned = reassigned or {}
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
                jobs.append([svc, reassigned.get(svc, code), "a", "N"])
                jobs.append([svc, "W1", "s", "N"])
                issue = "fr/PM 500" if s < 6 else "us/WDC 100"
                for printing in range(2):
                    entrycode = f"e{prefix}{a}{s}{printing}"
                    lang = "fr" if printing == 0 else "en"
                    changes = "traced" if svc in traced else ""
                    entries.append([entrycode, issue, svc, lang, f"Titre {storycode}", "N", "N", "", changes])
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
        entries.append([f"e{svc}", issue, svc, "fr", "Piège", "N", "N", comment, changes])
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
        ["entrycode", "issuecode", "storyversioncode", "languagecode", "title", "mirrored", "sideways", "entrycomment", "changes"],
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
        # L'archive d'essai n'a que dix dessinateurs par pays : assez ici pour un mode.
        patcher = mock.patch.object(bd, "COUNTRY_MIN_ARTISTS", 10)
        patcher.start()
        self.addCleanup(patcher.stop)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def run_pipeline(self, today: dt.date = TODAY, extra: list[str] | None = None) -> None:
        code = bd.main(["--archive", str(self.archive), "--out", str(self.out), "--today", today.isoformat(), *(extra or [])])
        self.assertEqual(code, 0)

    def read(self, name: str):
        return json.loads((self.out / name).read_text(encoding="utf-8"))

    def test_modes_and_filters(self) -> None:
        self.run_pipeline()
        meta = self.read("meta.json")
        # Toutes les histoires de l'archive d'essai sont des Canards parues dans les années 1950.
        self.assertEqual({m["id"] for m in meta["modes"]}, {"us", "it", "fr", "francais", "tous", "canards", "classiques"})
        us = self.read("mode-us.json")
        ids = {row[0] for row in us["items"]}
        self.assertEqual(len(us["artists"]), 10)
        self.assertEqual(len(ids), 83)
        traps = ("X 1A", "X 2A", "X 3A", "X 4A", "X 5A", "X 6A", "X 7A", "X 8A", "X 10A", "X 12A", "X 13A", "X 14A", "X 15A", "X 16A", "X 17A")
        for trap in (*traps, "X 19A", "X 20A", "X 21A", "IC DGIO 3A"):
            self.assertNotIn(trap, ids)
        # Sans héros, mais avec Donald et Daisy : l'histoire reste.
        self.assertIn("X 18A", ids)
        # Une simple suite, ou le remake de sa propre histoire, restent de la main du dessinateur.
        self.assertIn("X 9A", ids)
        self.assertIn("X 11A", ids)
        excluded = bd.build(bd.load_tables(self.archive), TODAY).excluded
        self.assertEqual(len(excluded["dessin repris d'une histoire d'un autre dessinateur"]), 2)
        self.assertEqual(excluded["histoire non Disney (en-tête Q d'Inducks)"], {"X 15"})
        self.assertEqual(excluded["hors des univers Canards et Souris (Winnie, Zorro, films…)"], {"X 16", "X 17", "X 21"})
        self.assertEqual(excluded["jeu (cases à remettre dans l'ordre, devinette, quiz…)"], {"X 10", "X 19"})
        self.assertEqual(excluded["page de jeux ou pas une bande dessinée (titre, production)"], {"X 20", "IC DGIO 3"})
        # Le scan de l'édition française est préféré, jamais le site de vignettes.
        self.assertTrue(all("/fr_" in row[3] and "thumbnails" not in row[3] for row in us["items"]))
        fr = self.read("mode-fr.json")
        self.assertTrue(all(not row[1].endswith(("-6", "-7")) for row in fr["items"]))
        self.assertEqual(len(fr["items"]), 121)
        self.assertNotIn("debutant", {m["id"] for m in self.read("meta.json")["modes"]})
        # Chaque mode a une vignette tirée de ses propres cases.
        for m in self.read("meta.json")["modes"]:
            images = {row[3] for row in self.read(f"mode-{m['id']}.json")["items"]}
            self.assertIn(m["cover"], images)
        # Les Français entrent dès quatre cases ici, mais pas dans « Tous » (six cases minimum).
        francais = self.read("mode-francais.json")
        # Le dessinateur sans nationalité mais aux histoires françaises (codes « F ») est inclus.
        self.assertEqual(len(francais["artists"]), 10)
        self.assertIn("N0", francais["artists"])
        self.assertTrue(all(code[0] in "FN" for code in francais["artists"]))
        tous = self.read("mode-tous.json")
        self.assertEqual({code[0] for code in tous["artists"]}, {"U", "I"})
        self.assertEqual(len(tous["weights"]), len(tous["artists"]))
        artists = self.read("artists.json")
        self.assertEqual(artists["I1"]["name"], "Nazio Uno")
        self.assertEqual(artists["I2"]["name"], "Artiste I2")

    def test_small_countries_have_no_mode(self) -> None:
        # Avec moins de vingt dessinateurs, un pays n'a pas son mode : les parties se
        # ressembleraient toutes. Les kiosques et les autres modes ne changent pas.
        with mock.patch.object(bd, "COUNTRY_MIN_ARTISTS", 20):
            self.run_pipeline()
        self.assertEqual({m["id"] for m in self.read("meta.json")["modes"]}, {"fr", "tous", "canards", "classiques"})
        self.assertFalse((self.out / "mode-francais.json").exists())

    def test_kinds_and_translated_titles(self) -> None:
        self.run_pipeline()
        meta = {m["id"]: m for m in self.read("meta.json")["modes"]}
        self.assertEqual(meta["us"]["kind"], "country")
        self.assertEqual(meta["us"]["countries"], ["us"])
        self.assertEqual(meta["fr"]["kind"], "kiosk")
        self.assertEqual(meta["tous"]["kind"], "selection")
        self.assertEqual(self.read("meta.json")["recentFrom"], TODAY.year - 20)
        english = self.read("titles/en.json")
        us = self.read("mode-us.json")
        self.assertTrue(english)
        self.assertTrue(set(english) <= {row[1] for m in meta for row in self.read(f"mode-{m}.json")["items"]} | {row[1] for row in self.read("archive.json")["items"]})
        self.assertIn(us["items"][0][1], english)

    def test_daily_is_stable_and_complete(self) -> None:
        self.run_pipeline()
        first = self.read("daily.json")["days"]
        game = first[TODAY.isoformat()]
        self.assertEqual(len(game["artists"]), bd.ARTISTS_PER_GAME)
        self.assertEqual(len(game["rounds"]), bd.ROUNDS_PER_GAME)
        archive = {row[0]: row for row in self.read("archive.json")["items"]}
        for item_id in game["rounds"]:
            self.assertIn(item_id, archive)
            self.assertIn(archive[item_id][2], game["artists"])
        # Le leurre (neuvième dessinateur) est aussi archivé.
        archived_artists = self.read("archive.json")["artists"]
        for code in game["artists"]:
            self.assertIn(code, archived_artists)
        # Une semaine plus tard, les jours déjà publiés ne bougent pas.
        self.run_pipeline(TODAY + dt.timedelta(days=7))
        later = self.read("daily.json")["days"]
        for day, published in first.items():
            self.assertEqual(later[day], published)
        self.assertGreater(len(later), len(first))

    def test_reschedule_keeps_published_days(self) -> None:
        self.run_pipeline()
        first = self.read("daily.json")["days"]
        # Des défis à venir prévus avec une ancienne rotation : --reschedule les refait.
        old = self.read("daily.json")
        for key in old["days"]:
            if key > (TODAY + dt.timedelta(days=1)).isoformat():
                old["days"][key] = {**old["days"][key], "mode": "ancien"}
        (self.out / "daily.json").write_text(json.dumps(old), encoding="utf-8")
        self.run_pipeline(extra=["--reschedule"])
        days = self.read("daily.json")["days"]
        for key, game in first.items():
            if key <= (TODAY + dt.timedelta(days=1)).isoformat():
                self.assertEqual(days[key], game)
            else:
                self.assertNotEqual(days[key]["mode"], "ancien")

    def test_upcoming_daily_is_redone_when_a_panel_is_dropped(self) -> None:
        self.run_pipeline()
        first = self.read("daily.json")["days"]
        today = first[TODAY.isoformat()]
        later_day = (TODAY + dt.timedelta(days=3)).isoformat()
        dropped = next(i for i in first[later_day]["rounds"] if i not in today["rounds"])
        # La semaine suivante, Inducks signale que toutes les parutions de cette case sont décalquées.
        make_archive(self.archive, traced=frozenset({dropped}))
        self.run_pipeline()
        days = self.read("daily.json")["days"]
        self.assertEqual(days[TODAY.isoformat()], today)
        self.assertNotIn(dropped, days[later_day]["rounds"])
        self.assertEqual(len(days[later_day]["rounds"]), bd.ROUNDS_PER_GAME)
        self.assertEqual(days[later_day]["mode"], first[later_day]["mode"])
        archived = {row[0] for row in self.read("archive.json")["items"]}
        self.assertTrue(set(days[later_day]["rounds"]) <= archived)
        if all(dropped not in game["rounds"] for game in days.values()):
            self.assertNotIn(dropped, archived)

    def test_reattributed_panel(self) -> None:
        # Inducks réattribue des cases à un autre dessinateur, absent des neuf proposés.
        self.run_pipeline()
        first = self.read("daily.json")["days"]
        archived = {row[0]: row for row in self.read("archive.json")["items"]}
        today = first[TODAY.isoformat()]
        later_day = (TODAY + dt.timedelta(days=3)).isoformat()
        later = first[later_day]
        moved = next(i for i in later["rounds"] if i not in today["rounds"])
        stranger = sorted(set(self.read("artists.json")) - set(later["artists"]) - set(today["artists"]))[0]
        make_archive(self.archive, reassigned={moved: stranger, today["rounds"][0]: stranger})
        self.run_pipeline()
        days = self.read("daily.json")["days"]
        archive = {row[0]: row for row in self.read("archive.json")["items"]}
        # Le défi du jour ne bouge pas, ni la réponse de ses cases.
        self.assertEqual(days[TODAY.isoformat()], today)
        for item_id in today["rounds"]:
            self.assertEqual(archive[item_id], archived[item_id])
        # Le défi à venir est refait, et chaque défi reste gagnable.
        self.assertNotEqual(days[later_day], later)
        for day, game in days.items():
            answers = [archive[item_id][2] for item_id in game["rounds"]]
            self.assertLessEqual(set(answers), set(game["artists"]), day)
            self.assertEqual(len(set(answers)), len(answers), day)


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

    def test_sudden_shrink_is_refused(self) -> None:
        meta = {"modes": [{"id": "tous", "artists": 300}, *({"id": f"m{i}", "artists": 20} for i in range(9))]}
        tous = bd.Mode("tous", "", "", artists=[f"a{i}" for i in range(200)])
        self.assertIn("Tous", bd.suspicious_drop(meta, {"tous": tous, **{f"m{i}": bd.Mode(f"m{i}", "", "") for i in range(9)}}))
        tous.artists = [f"a{i}" for i in range(290)]
        self.assertIsNone(bd.suspicious_drop(meta, {"tous": tous, **{f"m{i}": bd.Mode(f"m{i}", "", "") for i in range(9)}}))
        self.assertIn("modes", bd.suspicious_drop(meta, {"tous": tous}))
        self.assertIsNone(bd.suspicious_drop(None, {"tous": tous}))

    def test_missing_column_stops_the_build(self) -> None:
        stream = io.StringIO("storyversioncode^personcode^plotwritartink\nX^Y^a\n")
        with self.assertRaises(SystemExit):
            list(bd.iter_isv(stream, bd.TABLES["inducks_storyjob"], "inducks_storyjob"))


if __name__ == "__main__":
    unittest.main()
