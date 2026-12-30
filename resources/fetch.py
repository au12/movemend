#!/usr/bin/env python3
"""Download the makers' documents listed in sources.yaml, check each one, and put it in <movement>/documents/.

    python3 resources/fetch.py              every movement
    python3 resources/fetch.py eta-2824-2   one movement

Needs only Python. The PDFs belong to their makers and stay out of the repo (see README.md).
"""
import hashlib
import pathlib
import re
import sys
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent


def entries(text):
    """The few plain fields needed from sources.yaml, so this runs without a YAML package."""
    for block in re.split(r"\n  - id: ", text)[1:]:
        e = {"id": block.split("\n", 1)[0].strip()}
        for k in ("title", "url", "file", "sha256"):
            m = re.search(rf"^    {k}: *(.+)$", block, re.M)
            if m:
                e[k] = m.group(1).strip().strip('"')
        yield e


def main():
    want, failed = sys.argv[1:], 0
    for src in sorted(HERE.glob("*/sources.yaml")):
        if want and src.parent.name not in want:
            continue
        out = src.parent / "documents"
        out.mkdir(exist_ok=True)
        print(src.parent.name)
        for e in entries(src.read_text(encoding="utf-8")):
            if "file" not in e:
                continue
            f = out / e["file"]
            try:
                if f.exists():
                    data = f.read_bytes()
                else:
                    q = urllib.request.Request(e["url"], headers={"User-Agent": "movemend-fetch/1.0", "Accept": "*/*"})
                    with urllib.request.urlopen(q, timeout=90) as r:
                        data = r.read()
            except OSError as x:
                print(f"  failed   {e['file']}: {x}. Try it in a browser: {e['url']}")
                failed += 1
                continue
            if hashlib.sha256(data).hexdigest() != e["sha256"]:
                print(f"  changed  {e['file']}: not the file this guide was made from, so it wasn't saved. {e['url']}")
                failed += 1
                continue
            had = f.exists()
            f.write_bytes(data)
            print(f"  {'have    ' if had else 'saved   '} {e['file']} ({len(data) / 1e6:.1f} MB)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
