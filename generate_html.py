"""Build the entire site locally or in GitHub Pages with Python 3.10+."""
import argparse
import json
import re
import time
import unicodedata
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
from html import escape
from pathlib import Path
from statistics import mean
from string import Template
from textwrap import indent
from urllib.parse import quote_plus, urlsplit

from club_stats import DEFAULT_REVIEWERS, MAX_POINTS, get_reviews, snapshot

ROOT = Path(__file__).resolve().parent
TEMPLATES = ROOT / "templates"
DATA = ROOT / "data"
LAYOUT = ROOT / "layout"
STAT_PAGES = {"statistik.html": "Om bøgerne", "statistik-laesere.html": "Mellem læserne"}


def asset(path):
    """Refresh cached styles and scripts when their contents change."""
    version = sha256((LAYOUT / path).read_bytes()).hexdigest()[:12]
    return f"layout/{path}?v={version}"

# Keep the original URLs, including their capitalisation, for existing bookmarks.
FAVOURITES = dict(zip(DEFAULT_REVIEWERS, (
    "nikolajs_yndlings.html", "Tokes_yndlings.html", "Marius_yndlings.html",
    "Mathias_yndlings.html", "Olivers_yndlings.html",
)))
TOPICS = [
    ("Feminisme", "female", "ddevaskeren.html"),
    ("Queer", "transgender-alt", "all_boys_arent_blue.html"),
    ("Videnskab", "flask", "a_brief_history_of_time.html"),
    ("Mening", "heartbeat", "mans_search_for_meaning.html"),
]


def template(filename, **values):
    return Template((TEMPLATES / filename).read_text(encoding="utf-8")).substitute(values).strip()


def slug(title):
    title = title.lower().translate(str.maketrans({"æ": "ae", "ø": "oe", "å": "aa"}))
    title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "_", title).strip("_")


def number(value, digits=None):
    if digits is None:
        return f"{value:g}".replace(".", ",")
    rounded = Decimal(str(value)).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
    return str(rounded).replace(".", ",")


def image_preview(path, size="small"):
    # Use a bundled, bandwidth-saving thumbnail only while it matches the original.
    if not path or not (ROOT / path).is_file():
        return path
    digest = sha256((ROOT / path).read_bytes()).hexdigest()[:16]
    preview = f"images/{size}/{digest}.webp"
    return preview if (ROOT / preview).is_file() else path


def read_books(filename, current=False):
    data = json.loads((DATA / filename).read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"{filename} skal indeholde en liste.")
    for book in data:
        for field in ("title", "author", "picked_by", "image"):
            if not isinstance(book.get(field), str) or not book[field].strip():
                raise ValueError(f"Udfyld {field} i {filename} for {book.get('title', '?')}.")
            book[field] = book[field].strip()
        link = book.get("html_link") or slug(book["title"]) + ".html"
        if not re.fullmatch(r"[\w-]+\.html", link):
            raise ValueError(f"Ugyldigt filnavn i html_link ({link}).")
        book["html_link"] = link
        book["thumbnail"] = image_preview(book["image"])
        book["display"] = image_preview(book["image"], "medium")
        book["current"] = current
        reviews = book["reviews"] = {} if current else get_reviews(book)
        book["average"] = mean(r["rating"] for r in reviews.values()) if reviews else None
    return data


def make_members(books):
    names = dict.fromkeys(DEFAULT_REVIEWERS)
    for book in books:
        names.update(dict.fromkeys(book["reviews"]))
        names[book["picked_by"]] = None
    members = {}
    for name in names:
        stem = name if name in DEFAULT_REVIEWERS else slug(name)
        photo = "images/demo/people/" + ("niko" if name == "Nikolaj" else slug(name)) + ".jpg"
        if not (ROOT / photo).is_file():
            photo = ""
        members[name] = {
            "photo": image_preview(photo, "medium"), "thumbnail": image_preview(photo),
            "favourite": "books/" + FAVOURITES.get(name, stem + "_yndlings.html"),
            "chosen": f"personer/{stem}.html",
        }
    return members


def navigation(path, root, members):
    def item(href, label):
        current = path == href
        active = current or (href == "books.html" and path.startswith("books_html/"))
        cls = ' class="active"' if active else ""
        aria = ' aria-current="page"' if current else ""
        return f'<li{cls}><a href="{root}{escape(href)}"{aria}>{escape(label)}</a></li>'

    def submenu(kind, title, prefix):
        active = " active" if path.startswith(prefix) else ""
        if kind == "stats":
            links = [item(href, label) for href, label in STAT_PAGES.items()]
        else:
            links = [item("books/de_bedste.html", "Bedst bedømte")] if kind == "favourite" else []
            links.extend(item(m[kind], name) for name, m in members.items())
        return (f'<li class="has-submenu{active}">\n'
                f'  <button type="button" class="submenu-toggle" aria-expanded="false" '
                f'aria-controls="menu-{kind}">{title}</button>\n'
                f'  <ul id="menu-{kind}" class="submenu">\n'
                + indent("\n".join(links), "    ") + "\n  </ul>\n</li>")

    return indent("\n".join([
        item("index.html", "Forside"), item("books.html", "Vores bøger"),
        submenu("favourite", "Yndlingsbøger", "books/"),
        submenu("chosen", "Bøger valgt af", "personer/"),
        submenu("stats", "Statistik", "statistik"),
    ]), "        ")


def page(path, title, body, members, script=""):
    root = "../" if "/" in path else ""
    stylesheet = f'<link rel="stylesheet" href="{asset("styles/statistik.css")}">' if path in STAT_PAGES else ""
    extra_script = asset(f"scripts/{script}.js") if script else ""
    return template("page.html", root=root, body=indent(body, "    "),
                    layout_css=asset("styles/layout.css"), site_js=asset("scripts/site.js"),
                    page_title=escape(title + " · Bogklubben" if title else "Bogklubben"),
                    navigation=navigation(path, root, members), extra_head=stylesheet,
                    scripts=f'<script src="{root}{extra_script}"></script>' if script else "") + "\n"


def possessive(name):
    return name + ("’" if name.lower().endswith(("s", "x", "z")) else "s")


def cards(books, root="", reviewer=None, empty="Her er endnu ingen bøger."):
    items = []
    for i, book in enumerate(books):
        title = escape(book["title"])
        link = root + "books_html/" + escape(book["html_link"])
        if book["current"]:
            text = f'<p><strong>Valgt af</strong> {escape(book["picked_by"])}</p>'
        elif book["average"] is None:
            text = "<p>Endnu ingen bedømmelser</p>"
        else:
            text = f'<p><strong>Gennemsnit</strong> {number(book["average"], 2)}/{MAX_POINTS}</p>'
        if reviewer:
            score = number(book["reviews"][reviewer]["rating"])
            text += f'<p><strong>{escape(possessive(reviewer))} point</strong> {score}/{MAX_POINTS}</p>'
        loading = "lazy" if i >= 3 else "eager"
        items.append(f'''<li class="full_width">
  <article class="book-card">
    <a class="book-link" href="{link}">
      <figure>
        <img src="{root}{escape(book['display'])}" alt="" class="uniform-book-image" loading="{loading}" decoding="async">
        <figcaption aria-hidden="true">Se bogen</figcaption>
      </figure>
      <div class="txtwrap">
        <h2 class="heading">{title}</h2>
        {text}
      </div>
    </a>
  </article>
</li>''')
    return "\n".join(items) or f'<li class="empty">{escape(empty)}</li>'


def book_list(path, heading, books, members, reviewer=None):
    root = "../" if "/" in path else ""
    list_id = "book-list" if not root else "favorite-books"
    body = f'''<div class="wrapper row4">
  <div class="hoc container clear">
    <h1 class="center page-heading">{escape(heading)}</h1>
    <ul id="{list_id}" class="book-grid nospace elements">
{indent(cards(books, root, reviewer), '      ')}
    </ul>
  </div>
</div>'''
    return page(path, heading, body, members)


def external_link(book, field):
    query = quote_plus(book["title"] + " " + book["author"])
    url = (book.get(field) or "").strip()
    if url and (urlsplit(url).scheme != "https" or not urlsplit(url).hostname):
        raise ValueError(f'Ugyldigt link til {book["title"]} i {field}. Brug https.')
    if field == "goodreads_url":
        label = "Goodreads" if url else "Søg på Goodreads"
        url = url or f"https://www.goodreads.com/search?q={query}"
        icon = "book"
    else:
        shop = {"www.saxo.com": "Saxo", "www.williamdam.dk": "WilliamDam", "www.bog-ide.dk": "Bog & idé",
                "www.bogbasen.dk": "Bogbasen"}.get(urlsplit(url).hostname)
        label = f"Køb hos {shop}" if shop else "Find bogen i Danmark"
        label = book.get("buy_label") or label
        url = url or f"https://www.saxo.com/dk/products/search?query={query}"
        icon = "shopping-bag"
    return (f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">'
            f'<i class="fa fa-{icon}" aria-hidden="true"></i>{escape(label)}'
            '<i class="fa fa-external-link" aria-hidden="true"></i></a>')


def detail(book, members):
    title, picker = book["title"], book["picked_by"]
    rating = "<p>Vi læser bogen lige nu.</p>" if book["current"] else "<p>Endnu ingen bedømmelser.</p>"
    comments = ""
    if book["reviews"]:
        rating = f'<p><strong>Gennemsnit</strong> {number(book["average"], 2)}/{MAX_POINTS}</p>'
        rows = []
        for name, review in book["reviews"].items():
            link = members[name]["favourite"]
            comment = f'<p>{escape(review["comment"])}</p>' if review["comment"] else ""
            rows.append(f'<li><a href="../{link}">{escape(name)}</a>'
                        f'<span>{number(review["rating"])}/{MAX_POINTS}</span>{comment}</li>')
        comments = '<h2>Vores bedømmelser</h2>\n<ul class="reviews nospace">\n' + "\n".join(rows) + "\n</ul>"
    body = template("book.html", title=escape(title), author=escape(book["author"]),
                    image=escape(book["display"]), rating=rating, reviews=comments,
                    picker=f'<a href="../{members[picker]["chosen"]}">{escape(picker)}</a>',
                    buy=external_link(book, "buy_url"), goodreads=external_link(book, "goodreads_url"))
    return page("books_html/" + book["html_link"], title, body, members)


def home(books, ranked, current, members):
    topics, slides = [], []
    for category, icon, link in TOPICS:
        book = next((b for b in books if b["html_link"] == link), None)
        if book:
            topics.append(f'''<article class="topic-card">
  <i class="icon fa fa-{icon}" aria-hidden="true"></i>
  <h3 class="font-x1 uppercase"><a href="books_html/{link}">{category}</a></h3>
  <p>{escape(book['title'])} – {escape(book['author'])}</p>
</article>''')
    for i, (name, member) in enumerate(members.items()):
        pos = {0: "active", 1: "next", len(members) - 1: "prev"}.get(i, "hidden")
        photo = (f'<img src="{member["photo"]}" alt="{escape(name)}" class="uniform-image" loading="lazy">'
                 if member["photo"] else f'<span class="member-initial">{escape(name[0])}</span>')
        slides.append(f'''<div class="member-slide is-{pos}" data-member-name="{escape(name)}">
  <article class="center">
    <a href="{member['chosen']}">{photo}</a>
    <div class="txtwrap">
      <h2 class="heading">{escape(name)}</h2>
      <p><a href="{member['favourite']}">Yndlingsbøger</a></p>
      <p><a href="{member['chosen']}">Valgte bøger</a></p>
    </div>
  </article>
</div>''')
    body = template("home.html", top_books=indent(cards(ranked[:3]), "    "),
                    current=indent(cards(current, empty="Vi vælger snart en ny bog."), "        "),
                    topics=indent("\n".join(topics), "        "), slides=indent("\n".join(slides), "        "))
    return page("index.html", "", body, members, "members")


def build(single=False):
    books = read_books("books.json")
    current = read_books("current_book.json", current=True)
    titles = {b["html_link"].casefold() for b in books}
    if len(titles) != len(books):
        raise ValueError("To bøger har samme html_link. Giv dem hver sit filnavn.")
    # During a handover the same book may occur in both files. The completed review wins.
    current = [b for b in current if b["html_link"].casefold() not in titles]
    all_books = books + current
    members = make_members(all_books)
    ranked = sorted((b for b in books if b["reviews"]), key=lambda b: -b["average"])
    pages = {"index.html": home(books, ranked, current, members)}
    pages["books.html"] = book_list("books.html", "Bøger vi har læst", books, members)
    best = "books/de_bedste.html"
    pages[best] = book_list(best, "Bedst bedømte bøger", ranked, members)
    for name, m in members.items():
        liked = sorted((b for b in books if name in b["reviews"]),
                       key=lambda b: -b["reviews"][name]["rating"])
        selected = [b for b in books if b["picked_by"] == name]
        fav, chosen = m["favourite"], m["chosen"]
        pages[fav] = book_list(fav, f"{possessive(name)} yndlingsbøger", liked, members, name)
        pages[chosen] = book_list(chosen, f"Bøger valgt af {name}", selected, members)
    for book in all_books:
        pages["books_html/" + book["html_link"]] = detail(book, members)

    reference_file = DATA / "goodreads.json"
    references = json.loads(reference_file.read_text(encoding="utf-8")) if reference_file.exists() else {}
    stats = snapshot(books, members, references)
    for path, label in STAT_PAGES.items():
        is_books = path == "statistik.html"
        keys = ("map", "selectors") if is_books else ("pairs", "differences", "goodreadsPairs")
        subset = {key: stats[key] for key in ("books", "people", "max", "club", *keys)}
        payload = json.dumps(subset, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
        section = template("statistik-boeger.html" if is_books else "statistik-laesere.html")
        body = template("statistik.html", data=payload, section=section,
                        books_active='aria-current="page"' if is_books else "",
                        readers_active="" if is_books else 'aria-current="page"',
                        count=len(stats["books"]), people=len(stats["people"]),
                        ratings=stats["club"]["count"], average=number(stats["club"]["mean"], 2) if ranked else "–")
        pages[path] = page(path, f"Statistik · {label}", body, members, "statistik")

    # Prepare the whole set before writing. Retire only old pages marked as ours.
    if len({s.casefold() for s in pages}) != len(pages):
        raise ValueError("To sider ville få samme filnavn.")
    for path, content in pages.items():
        file = ROOT / path
        file.parent.mkdir(exist_ok=True, parents=True)
        if not file.exists() or file.read_text(encoding="utf-8") != content:
            file.write_text(content, encoding="utf-8", newline="\n")
    for folder in ("books_html", "books", "personer"):
        for old in (ROOT / folder).glob("*.html"):
            if old.relative_to(ROOT).as_posix() not in pages and "<!-- Genereret af generate_html.py." in old.read_text(encoding="utf-8"):
                old.unlink()
    portable = ROOT / "Bogklubben.html"
    if single or (portable.is_file() and "Genereret af generate_html.py." in portable.read_text(encoding="utf-8")[:500]):
        from single_file import write_single
        write_single(ROOT, pages, image_preview)
    print(f'{len(pages)} sider, {len(books)} læste bøger, {stats["club"]["count"]} bedømmelser, '
          f'{len(stats["pairs"])} par.', flush=True)


def watch(single=False):
    print("Gem en ændring i data/ eller templates/ og opdatér browseren. Afslut med Ctrl+C.", flush=True)
    previous = None
    while True:
        files = [*DATA.glob("*.json"), *TEMPLATES.glob("*.*"), *LAYOUT.glob("styles/*.css"),
                 *LAYOUT.glob("scripts/*.js"), *(ROOT / "images").rglob("*.*")]
        state = {p: p.stat().st_mtime_ns for p in files if p.is_file()}
        if previous != state:
            try:
                build(single)
            except (OSError, ValueError, KeyError, TypeError) as error:
                print(f"Ret fejlen og gem igen. {error}", flush=True)
            previous = state
        time.sleep(0.7)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--watch", action="store_true", help="Genopbyg, når filerne ændrer sig.")
    parser.add_argument("--single", action="store_true", help="Gem også en samlet, transportabel HTML-fil.")
    args = parser.parse_args()
    if args.watch:
        try:
            watch(args.single)
        except KeyboardInterrupt:
            pass
    else:
        build(args.single)
