"""Run from the repository root with python -m unittest discover -s tests."""
import json
import re
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

import generate_html as site
from club_stats import book_map, compare, get_reviews, snapshot, summarize


class CalculationTests(unittest.TestCase):
    def test_quadrants_and_overlap(self):
        data = [{"count": 3, "mean": score, "sd": sd} for score, sd in (
            (22, 1), (12, 1), (12, 5), (22, 5), (17, 3), (18.5, 3.5), (15.5, 2.5)
        )]
        data.append({"count": 1, "mean": 30, "sd": 0})
        chart = book_map(data)
        self.assertEqual((chart["x"], chart["y"]), (17, 3))
        groups = chart["groups"]
        self.assertEqual(groups["winners"], [0, 4])
        self.assertEqual(groups["misses"], [1, 6])
        self.assertEqual(groups["risks"], [2])
        self.assertEqual(groups["chances"], [3, 5])
        self.assertEqual(groups["middle"], [4, 5, 6])
        self.assertIsNone(book_map([data[-1]]))
        self.assertIsNone(book_map([]))
        self.assertEqual(book_map(data[:1])["groups"]["middle"], [0])

    def test_no_truncation_and_rank_ties(self):
        data = [{"count": 4, "mean": n, "sd": sd}
                for n, sd in [(23, 1), (22, 1), (23, 0), (25, 0)] + [(10, 4)] * 4]
        self.assertEqual(book_map(data)["groups"]["winners"], [3, 2, 0, 1])

    def test_reference_is_not_a_reader(self):
        members = {n: {"thumbnail": ""} for n in ("A", "B", "C")}
        books = []
        for i, ratings in enumerate(([12, 18, 30], [12, 12], [30, 18], [18])):
            books.append({"title": str(i), "author": "Anne", "html_link": str(i) + ".html",
                          "picked_by": "A", "thumbnail": "",
                          "reviews": {n: {"rating": score} for n, score in zip(members, ratings)}})
        before = snapshot(books, members)
        self.assertEqual(before["goodreadsPairs"], [])
        ref = {"0.html": {"stars": 4.5}, "1.html": {"stars": 2}}
        after = snapshot(books, members, ref)
        for field in ("map", "people", "club", "selectors", "differences"):
            self.assertEqual(before[field], after[field])
        self.assertEqual(after["books"][0]["goodreads"]["points"], 27)
        self.assertEqual(after["goodreadsPairs"][0]["count"], 2)
        self.assertIsNone(after["goodreadsPairs"][0]["correlation"])
        self.assertEqual(after["pairs"][0]["benchmark"],
                         {"count": 2, "closer": {"A": 0, "B": 1}, "ties": 1})
        self.assertEqual(after["selectors"][0]["others"], (24 + 12 + 18) / 3)
        self.assertEqual(after["selectors"][0]["all"], (20 + 12 + 24) / 3)
        self.assertEqual(after["differences"]["A"][0]["gap"], -12)
        books[0]["goodreads_rating"] = 4
        self.assertEqual(snapshot(books, members, ref)["books"][0]["goodreads"]["points"], 24)
        for value in (0, 6, "3", True):
            books[0]["goodreads_rating"] = value
            with self.assertRaises(ValueError):
                snapshot(books, members)

    def test_population_sd(self):
        summary = summarize([1, 4, 7, 8])
        self.assertEqual(summary["mean"], 5)
        self.assertEqual(summary["median"], 5.5)
        self.assertAlmostEqual(summary["sd"], 7.5 ** .5)
        self.assertEqual(summary["range"], 7)

    def test_missing_and_zero_are_distinct(self):
        reviews = get_reviews({"title": "Test", "ratings": [None, 0, 7, 10.5, 17]})
        self.assertNotIn("Nikolaj", reviews)
        self.assertEqual(reviews["Toke"]["rating"], 0)
        self.assertEqual(reviews["Oliver"]["rating"], 17)
        with self.assertRaises(ValueError):
            get_reviews({"title": "Test", "ratings": [2, 4], "reviewers": ["A", "A"]})
        for bad in (False, 32, -1):
            with self.assertRaises(ValueError):
                get_reviews({"title": "Test", "ratings": [bad]})

    def test_common_books_and_favourites(self):
        books = [{"scores": x} for x in [
            {"a": 2, "b": 10}, {"b": 6, "a": 6}, {"a": 10, "b": 2}, {"b": 30}
        ]]
        pair = compare(books, "a", "b")
        self.assertEqual(pair["count"], 3)
        self.assertAlmostEqual(pair["correlation"], -1)
        self.assertAlmostEqual(pair["gap"], 16 / 3)
        self.assertEqual(pair["same"], 1)
        self.assertEqual(pair["picks"]["favourite"], 1)
        self.assertEqual(pair["summary"]["b"]["mean"], 6)
        self.assertIsNone(compare(books, "a", "c")["gap"])
        self.assertIsNone(compare(books[:2], "a", "b")["correlation"])
        self.assertIsNone(compare([books[0]] * 3, "a", "b")["correlation"])


class RegenerationTest(unittest.TestCase):
    def test_whole_site(self):
        """Use throwaway data, never overwrite the real club's pages."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root / "data"
            data.mkdir()
            title = {"title": "Bog A", "author": "Anne", "image": "cover.jpg",
                     "picked_by": "Mathias", "reviewers": ["Oliver", "Mathias"],
                     "ratings": [10, 20], "comments": ["--- Oliver ---", "God bog"]}
            current = dict(title, title="Bog B", ratings=[0, 0], comments=[])
            with patch.object(site, "ROOT", root), patch.object(site, "DATA", data), redirect_stdout(StringIO()):
                def generate(titles, now):
                    (data / "books.json").write_text(json.dumps(titles), encoding="utf-8")
                    (data / "current_book.json").write_text(json.dumps(now), encoding="utf-8")
                    site.build()
                    result = {}
                    for filename in site.STAT_PAGES:
                        page = (root / filename).read_text(encoding="utf-8")
                        self.assertRegex(page, r'statistik\.css\?v=[0-9a-f]{12}')
                        self.assertRegex(page, r'statistik\.js\?v=[0-9a-f]{12}')
                        result.update(json.loads(re.search('id="club-data" type="application/json">(.*?)</script>', page)[1]))
                    for file in root.rglob("*.html"):
                        page = file.read_text(encoding="utf-8")
                        self.assertIn('rel="icon"', page)
                        self.assertNotIn('Gå til indhold', page)
                        self.assertIn('statistik-laesere.html', page)
                    return result

                before = generate([title], [current])
                self.assertEqual(before["club"]["count"], 2)
                self.assertEqual(before["club"]["mean"], 15)
                self.assertEqual(before["map"]["x"], 15)
                self.assertNotIn("0/30", (root / "books_html/bog_b.html").read_text(encoding="utf-8"))
                self.assertNotIn("--- Oliver ---", (root / "books_html/bog_a.html").read_text(encoding="utf-8"))
                title.update(ratings=[30, 20], comments=["A & B", "God bog"])
                current.update(ratings=[15, None])
                after = generate([title, current], [])
                self.assertEqual(after["club"]["count"], 3)
                self.assertEqual(after["map"]["x"], 25)
                self.assertEqual(after["pairs"][0]["gap"], 10)
                self.assertEqual(after["pairs"][0]["count"], 1)
                for file in ("index.html", "books.html", "books/de_bedste.html", "books/Olivers_yndlings.html",
                             "personer/Mathias.html", "books_html/bog_a.html"):
                    self.assertIn("25,00/30", (root / file).read_text(encoding="utf-8"))
                detail = (root / "books_html/bog_a.html").read_text(encoding="utf-8")
                self.assertIn("A &amp; B", detail)
                self.assertIn("goodreads.com/search", detail)
                self.assertIn("saxo.com/dk/products/search", detail)
                self.assertIn("15,00/30", (root / "books_html/bog_b.html").read_text(encoding="utf-8"))
                self.assertNotIn("Bog B", (root / "books/Mathias_yndlings.html").read_text(encoding="utf-8"))
                empty = generate([], [])
                self.assertEqual(empty["club"]["count"], 0)
                self.assertIsNone(empty["map"])
                self.assertFalse((root / "books_html/bog_a.html").exists())


if __name__ == "__main__":
    unittest.main()
