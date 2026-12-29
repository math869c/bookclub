"""Optional portable copy of the complete website, with no build-time dependencies."""
import base64
from html import unescape
import json
import mimetypes
import re


def data_url(file):
    mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
    data = base64.b64encode(file.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def script_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def write_single(root, pages, image_preview):
    styles = root / "layout/styles"
    scripts = root / "layout/scripts"
    def read(path):
        return path.read_text(encoding="utf-8")

    def embed_font(match):
        path = styles / match[1].split("?")[0].split("#")[0]
        if path.suffix == ".woff2":
            return f"url({data_url(path)})"
        return 'local("FontAwesome")'

    font = re.sub(r"url\(['\"]?([^\)'\"]+)['\"]?\)", embed_font, read(styles / "fontawesome-4.5.0.min.css"))
    layout = re.sub(r"@import [^;]+;", "", read(styles / "layout.css"))
    css = "\n".join([font, read(styles / "framework.css"), layout, read(styles / "statistik.css")])
    css = re.sub(r"@charset [^;]+;", "", css)
    # Store every cover and portrait once, even if it is used in many lists.
    assets = {}
    content = {}
    for path, html in pages.items():
        title = unescape(html.split("<title>")[1].split("</title>")[0])
        main = html.split('<main id="indhold">')[1].split("</main>")[0]
        main = main.replace('href="../', 'href="').replace('src="../', 'src="')
        # Links also occur in the JSON used to create the interactive book rows.
        main = main.replace('"url":"books_html/', '"url":"#books_html/')
        for src in re.findall(r'images/[\w./ -]+\.(?:png|webp|jpe?g|gif)', main, re.I):
            if src not in assets and (root / src).is_file():
                file = src if "backgrounds/" in src else image_preview(src)
                assets[src] = file
        content[path] = [title, main]

    files = {path: data_url(root / path) for path in sorted(set(assets.values()))}
    shell = pages["statistik.html"].split('<script src="layout/scripts/site.js">')[0]
    shell = re.sub(r'<link rel="stylesheet".+?>\s*', '', shell)
    shell = shell.replace('</head>', '<style>\n' + css + '\n</style>\n</head>')
    shell = re.sub(r'<main id="indhold">.*?</main>', '<main id="indhold"></main>', shell, flags=re.S)
    router = read(root / "templates/portable.js")
    script = "\n".join([
        read(scripts / "site.js"),
        "(() => {",
        "const pages = " + script_json(content) + ";",
        "const files = " + script_json(files) + ";",
        "const assets = " + script_json(assets) + ";",
        "function renderStats() {", read(scripts / "statistik.js"), "}",
        "function renderMembers() {", read(scripts / "members.js"), "}",
        router, "})();",
    ])
    (root / "Bogklubben.html").write_text(
        shell + "<script>\n" + script + "\n</script>\n</body>\n</html>\n",
        encoding="utf-8", newline="\n",
    )
