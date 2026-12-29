"""One interpretation of a rating for every page, including the comparisons."""
from itertools import combinations
from math import isfinite
from statistics import StatisticsError, correlation, mean, median, pstdev
import re


DEFAULT_REVIEWERS = ("Nikolaj", "Toke", "Marius", "Mathias", "Oliver")
MAX_POINTS = 30


def get_reviews(book):
    """Match by name, never by column across books. Old entries use club order."""
    ratings = book.get("ratings", [])
    reviewers = book.get("reviewers", DEFAULT_REVIEWERS[:len(ratings)])
    comments = book.get("comments", [])
    title = book["title"]
    if len(reviewers) != len(ratings):
        raise ValueError(f"{title} har forskelligt antal navne og point.")
    if len(comments) > len(ratings):
        raise ValueError(f"{title} har flere kommentarer end bedømmelser.")

    result = {}
    seen = set()
    for i, (name, value) in enumerate(zip(reviewers, ratings)):
        name = name.strip()
        if not name or name.casefold() in seen:
            raise ValueError(f"{title} har et tomt eller gentaget navn ({name}).")
        seen.add(name.casefold())
        if value is None or value == "":
            continue
        if (type(value) not in (int, float) or not isfinite(value)
                or not 0 <= value <= MAX_POINTS):
            raise ValueError(f"{title} har ugyldige point for {name} ({value!r}).")
        comment = str(comments[i] or "").strip() if i < len(comments) else ""
        if re.fullmatch(r"-{2,}\s*.*?\s*-{2,}", comment):
            comment = ""
        result[name] = {"rating": value, "comment": comment}
    return result


def summarize(values):
    """Describe the actual set of ratings, without sample corrections."""
    values = list(values)
    return {
        "count": len(values),
        "mean": mean(values) if values else None,
        "sd": pstdev(values) if values else None,
        "median": median(values) if values else None,
        "low": min(values) if values else None,
        "high": max(values) if values else None,
        "range": max(values) - min(values) if values else None,
    }


def compare(books, a, b):
    """Return statistics and plot data only for co-rated books, widest gap first."""
    rows = []
    for i, book in enumerate(books):
        scores = book["scores"]
        if a in scores and b in scores:
            rows.append({"book": i, "gap": abs(scores[a] - scores[b])})
    rows.sort(key=lambda row: -row["gap"])

    def by_favourite(row):
        points = books[row["book"]]["scores"]
        return points[a] + points[b], -row["gap"]

    picks = {} if not rows else {
        "widest": rows[0]["book"],
        "nearest": rows[-1]["book"],
        "favourite": max(rows, key=by_favourite)["book"],
    }
    scores = {name: [books[r["book"]]["scores"][name] for r in rows] for name in (a, b)}
    r = None
    if len(rows) >= 3:
        try:
            r = correlation(scores[a], scores[b])
        except StatisticsError:  # Constant ratings give an undefined correlation.
            pass
    return {
        "people": [a, b],
        "rows": rows,
        "picks": picks,
        "count": len(rows),
        "gap": mean(row["gap"] for row in rows) if rows else None,
        "same": sum(row["gap"] == 0 for row in rows),
        "correlation": r,
        "summary": {name: summarize(values) for name, values in scores.items()},
    }


def snapshot(books, members):
    """Build the small payload embedded in statistik.html. Never include the current book."""
    titles = []
    for book in books:
        scores = {n: review["rating"] for n, review in book["reviews"].items()}
        if scores:
            titles.append({
                "title": book["title"], "author": book["author"],
                "url": "books_html/" + book["html_link"], "cover": book["thumbnail"],
                "scores": scores, **summarize(scores.values()),
            })
    people = []
    for name, member in members.items():
        values = [b["scores"][name] for b in titles if name in b["scores"]]
        if values:
            people.append({"name": name, "photo": member["thumbnail"], **summarize(values)})
    shared = [b for b in titles if b["count"] == len(people)]
    for person in people:
        person["shared"] = summarize(b["scores"][person["name"]] for b in shared)
    pairs = [compare(titles, a["name"], b["name"]) for a, b in combinations(people, 2)]
    return {
        "books": titles, "people": people, "pairs": pairs, "max": MAX_POINTS,
        "club": summarize(r for b in titles for r in b["scores"].values()),
    }
