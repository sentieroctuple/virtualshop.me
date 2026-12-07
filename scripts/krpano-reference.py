"""Prépare le manuel privé et l'index de recherche de krpano 1.24."""

import argparse
import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "sources" / ".krpano-1.24"
ARCHIVE_HASH = "83d030a50a11d0fd190a51c425b19c9639840874c6b44fe6e644da2f98fcf9c7"
SUPPLEMENT_URL = "https://krpano.com/docu/depth-file-format/"
XML_DIRS = ("viewer/examples/", "viewer/plugins/", "templates/xml/skin/")
BLOCKS = {"br", "div", "h1", "h2", "h3", "h4", "li", "p", "pre", "td", "th", "tr"}


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


class ManualText(HTMLParser):
    """Conserve les paragraphes du manuel et leurs ancres HTML d'origine."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.hidden = 0
        self.in_title = False
        self.title = ""
        self.anchors = []
        self.parts = []
        self.sections = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "div" and (self.depth or attrs.get("id") == "krpano_contenttext"):
            self.depth += 1
        if not self.depth:
            return
        if tag in {"script", "style", "noscript"}:
            self.hidden += 1
        if self.hidden:
            return
        anchor = attrs.get("name") if tag == "a" else None
        if not anchor and tag in {"h1", "h2", "h3", "a", "div", "span"}:
            anchor = attrs.get("id")
        if anchor and not anchor.startswith("krpano_"):
            self.flush()
            self.anchors.append(anchor)
        if tag in BLOCKS:
            self.parts.append("\n")
        if tag == "h1" and not self.title:
            self.in_title = True

    def handle_endtag(self, tag):
        if not self.depth:
            return
        if tag in {"script", "style", "noscript"} and self.hidden:
            self.hidden -= 1
        if not self.hidden and tag in BLOCKS:
            self.parts.append("\n")
        if tag == "h1":
            self.in_title = False
        if tag == "div":
            self.depth -= 1

    def handle_data(self, data):
        if self.depth and not self.hidden:
            self.parts.append(data)
            if self.in_title:
                self.title += data

    def flush(self):
        lines = [" ".join(line.split()) for line in "".join(self.parts).splitlines()]
        text = "\n".join(line for line in lines if line)
        if text:
            self.sections.append((self.anchors, text))
            self.anchors = []
        self.parts = []

    def read(self, data):
        self.feed(data.decode("utf-8-sig"))
        self.close()
        self.flush()
        self.title = " ".join(self.title.split())
        if not self.title or not self.sections:
            raise ValueError("Structure du manuel non reconnue.")
        return self


def write_file(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def build(archive_path, supplement):
    if sha256(archive_path) != ARCHIVE_HASH:
        raise ValueError("L'archive doit être le ZIP Windows x64 de krpano 1.24 du 30 juin 2026.")
    rows = []
    pages = []
    files = {}

    def index_page(name, title, sections, category):
        pages.append([name, title, category])
        text = []
        for anchors, passage in sections:
            alias = " ".join(anchors)
            rows.append([len(pages) - 1, anchors[0] if anchors else "", alias, passage])
            if alias:
                text.append("[" + alias + "]")
            text.append(passage)
        flattened = name.replace("/", "__") + ".txt"
        write_file(CACHE / "texte" / flattened, "\n".join(text).encode("utf-8"))

    with ZipFile(archive_path) as source:
        for item in source.infolist():
            name = item.filename
            xml = name.startswith(XML_DIRS) and name.endswith(".xml")
            if item.is_dir() or not (name.startswith("docu/") or xml or name in {
                "documentation.html", "examples.html", "releasenotes.html", "license.html", "license.txt"
            }):
                continue
            data = source.read(item)
            files[name] = hashlib.sha256(data).hexdigest()
            write_file(CACHE / name, data)
            if name in {"documentation.html", "examples.html", "releasenotes.html"}:
                continue  # Pages d'entrée redirigeant vers le manuel.
            if name.endswith(".html"):
                parsed = ManualText().read(data)
                index_page(name, parsed.title, parsed.sections, "Manuel" if name != "license.html" else "Licence")
            elif xml or name == "license.txt":
                lines = data.decode("utf-8-sig").splitlines()
                chunks = [([], "\n".join(lines[i:i+30])) for i in range(0, len(lines), 30)]
                index_page(name, name, chunks, "Source XML" if xml else "Licence")

    # Cette annexe technique est liée par docu/xml.html et publiée séparément.
    index = CACHE / "index.js"
    appendix_text = CACHE / "annexes" / "depth-file-format.txt"
    if supplement:
        parsed = ManualText().read(supplement.read_bytes())
        if "depth file format" not in parsed.title.lower():
            raise ValueError("L'annexe est différente de la spécification DEPTH attendue.")
        content = SUPPLEMENT_URL + "\n\n" + "\n\n".join(text for _, text in parsed.sections)
        write_file(appendix_text, content.encode("utf-8"))
    if appendix_text.exists():
        index_page("annexes/depth-file-format.txt", "krpano Depth File Format",
                   [([], appendix_text.read_text(encoding="utf-8"))], "Annexe web")

    bundle = json.dumps({"pages": pages, "sections": rows}, ensure_ascii=False, separators=(",", ":"))
    # Remplacer l'index en dernière opération permet de garder l'ancien consultable pendant la génération.
    temporary = index.with_suffix(".js.tmp")
    temporary.write_text("window.krpanoReference = " + bundle + ";\n", encoding="utf-8")
    temporary.replace(index)
    manifest = {"version": "1.24", "build": "2026-06-30", "archive_sha256": ARCHIVE_HASH,
                "files": files, "supplement": SUPPLEMENT_URL if appendix_text.exists() else None,
                "pages": len(pages), "sections": len(rows)}
    (CACHE / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"{len(pages)} documents, {len(rows)} passages. Cache : {CACHE}")


if __name__ == "__main__":
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("archive", type=Path)
    arguments.add_argument("--annexe-depth", type=Path, help="Copie HTML de la spécification DEPTH officielle.")
    options = arguments.parse_args()
    build(options.archive, options.annexe_depth)
