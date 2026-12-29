"""One interpretation of a rating for every page, including the comparisons."""
from itertools import combinations
from math import isfinite
from statistics import StatisticsError, correlation, mean, median, pstdev
import re


DEFAULT_REVIEWERS = ("Nikolaj", "Toke", "Marius", "Mathias", "Oliver")
MAX_POINTS = 30
CENTER_MEAN = 1.5
CENTER_SD = 0.5


def book_map(titles):
    """Partition comparable books into quadrants. The centre is an extra, overlapping selection."""
    ids = [i for i, b in enumerate(titles) if b["count"] >= 2]
    if not ids:
        return None
    x = median(titles[i]["mean"] for i in ids)
    y = median(titles[i]["sd"] for i in ids)
    groups = {k: [] for k in ("winners", "chances", "risks", "misses", "middle")}
    for i in ids:
        b = titles[i]
        high, steady = b["mean"] >= x, b["sd"] <= y
        if high:
            category = "winners" if steady else "chances"
        else:
            category = "misses" if steady else "risks"
        groups[category].append(i)
        if abs(b["mean"] - x) <= CENTER_MEAN and abs(b["sd"] - y) <= CENTER_SD:
            groups["middle"].append(i)

    def rank(category, i):
        b = titles[i]
        if category == "middle":
            # Compare positions in units of the two half-widths of the centre.
            score = ((b["mean"] - x) / CENTER_MEAN)**2 + ((b["sd"] - y) / CENTER_SD)**2
            return score, -b["count"], -b["mean"]
        score = -b["mean"] if category in ("winners", "chances") else b["mean"]
        spread = b["sd"] if category in ("winners", "misses") else -b["sd"]
        return score, spread, -b["count"]

    for name, entries in groups.items():
        entries.sort(key=lambda i: rank(name, i))
    return {"x": x, "y": y, "dx": CENTER_MEAN, "dy": CENTER_SD, "groups": groups}


def extra_charts(titles, members):
    """Give each selection equal weight and compare each reader with everyone else."""
    picks = {name: [] for name in members}
    differences = {name: [] for name in members}
    for i, book in enumerate(titles):
        if book["count"] < 2:
            continue
        scores = book["scores"]
        picker = book["picker"]
        others = mean(v for name, v in scores.items() if name != picker)
        picks[picker].append({"book": i, "others": others, "all": book["mean"]})
        for name, score in scores.items():
            rest = mean(v for n, v in scores.items() if n != name)
            differences[name].append({"book": i, "rest": rest, "gap": score - rest})
    selectors = [
        {"name": name, "photo": members[name]["thumbnail"], "picks": rows,
         "others": mean(r["others"] for r in rows), "all": mean(r["all"] for r in rows)}
        for name, rows in picks.items() if rows
    ]
    return selectors, {n: sorted(rows, key=lambda r: -abs(r["gap"]))
                       for n, rows in differences.items() if rows}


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


def goodreads_pairs(titles, people, pairs):
    """Keep the five-star reference out of all club statistics and denominators."""
    comparison = []
    for book in titles:
        scores = dict(book["scores"])
        if "goodreads" in book:
            scores["Goodreads"] = book["goodreads"]["points"]
        comparison.append({"scores": scores})
    if not any("goodreads" in book for book in titles):
        return []
    for pair in pairs:
        a, b = pair["people"]
        closer = {a: 0, b: 0}
        total = 0
        for row in pair["rows"]:
            scores = comparison[row["book"]]["scores"]
            if "Goodreads" in scores:
                total += 1
                delta = round(abs(scores[a] - scores["Goodreads"]) - abs(scores[b] - scores["Goodreads"]), 8)
                if delta:
                    closer[a if delta < 0 else b] += 1
        pair["benchmark"] = {"count": total, "closer": closer, "ties": total - sum(closer.values())}
    return [compare(comparison, p["name"], "Goodreads") for p in people]


def snapshot(books, members, references=None):
    """Precompute both statistics pages. Never include the current book."""
    titles = []
    for book in books:
        scores = {n: review["rating"] for n, review in book["reviews"].items()}
        if scores:
            titles.append({
                "title": book["title"], "author": book["author"], "picker": book["picked_by"],
                "url": "books_html/" + book["html_link"], "cover": book["thumbnail"],
                "scores": scores, **summarize(scores.values()),
            })
            entry = (references or {}).get(book["html_link"], {})
            stars = book.get("goodreads_rating", entry.get("stars"))
            if stars is not None:
                if type(stars) not in (int, float) or not 1 <= stars <= 5:
                    raise ValueError(f'{book["title"]} skal have 1–5 stjerner på Goodreads.')
                titles[-1]["goodreads"] = {
                    "stars": stars, "points": round(stars * MAX_POINTS / 5, 8),
                    "link": book.get("goodreads_url") or "",
                }
    people = []
    for name, member in members.items():
        values = [b["scores"][name] for b in titles if name in b["scores"]]
        if values:
            people.append({"name": name, "photo": member["thumbnail"], **summarize(values)})
    shared = [b for b in titles if b["count"] == len(people)]
    for person in people:
        person["shared"] = summarize(b["scores"][person["name"]] for b in shared)
    pairs = [compare(titles, a["name"], b["name"]) for a, b in combinations(people, 2)]
    references = goodreads_pairs(titles, people, pairs)
    selectors, differences = extra_charts(titles, members)
    return {
        "map": book_map(titles), "selectors": selectors, "differences": differences,
        "goodreadsPairs": references,
        "books": titles, "people": people, "pairs": pairs, "max": MAX_POINTS,
        "club": summarize(r for b in titles for r in b["scores"].values()),
    }
