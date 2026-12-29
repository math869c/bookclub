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
from club_stats import compare, get_reviews, summarize


class CalculationTests(unittest.TestCase):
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
                    page = (root / "statistik.html").read_text(encoding="utf-8")
                    return json.loads(re.search('id="club-data" type="application/json">(.*?)</script>', page)[1])

                before = generate([title], [current])
                self.assertEqual(before["club"]["count"], 2)
                self.assertEqual(before["club"]["mean"], 15)
                self.assertNotIn("0/30", (root / "books_html/bog_b.html").read_text(encoding="utf-8"))
                self.assertNotIn("--- Oliver ---", (root / "books_html/bog_a.html").read_text(encoding="utf-8"))
                title.update(ratings=[30, 20], comments=["A & B", "God bog"])
                current.update(ratings=[15, None])
                after = generate([title, current], [])
                self.assertEqual(after["club"]["count"], 3)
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
                self.assertEqual(generate([], [])["club"]["count"], 0)
                self.assertFalse((root / "books_html/bog_a.html").exists())


if __name__ == "__main__":
    unittest.main()
