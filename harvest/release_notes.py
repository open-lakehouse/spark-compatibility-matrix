"""Parse the release notes the Spark project publishes (apache/spark-website, releases/_posts).

Every bullet becomes one entry with its version, section, JIRA ids and text. The site uses these for the
"what's new" view and for searching features by name; the matrix itself does not depend on them.
"""

from __future__ import annotations

import re
from pathlib import Path

JIRA = re.compile(r"\[\[(SPARK-\d+)\]\]\([^)]*\)|\[(SPARK-\d+)\]\([^)]*\)|<a [^>]*>(SPARK-\d+)</a>|\b(SPARK-\d+)\b")
HTML = re.compile(r"<[^>]+>")
LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")


def parse_post(path: Path) -> dict | None:
    text = path.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^title:\s*Spark Release (\d+\.\d+\.\d+)\s*$", text, re.M)
    d = re.match(r"(\d{4}-\d{2}-\d{2})-", path.name)
    if not m or not d:
        return None
    version, date = m.group(1), d.group(1)
    body = text.split("---", 2)[-1]
    intro = []
    for para in body.strip().split("\n\n"):
        if para.startswith(("*", "#", "-", "To download", "You can consult")):
            break
        intro.append(re.sub(r"\s+", " ", LINK.sub(r"\1", para)).strip())
    section, subsection = "", ""
    notes = []
    for line in body.splitlines():
        h = re.match(r"^(#{2,4})\s+(.*)$", line)
        if h:
            title = LINK.sub(r"\1", h.group(2)).strip()
            if len(h.group(1)) <= 3:
                section, subsection = title, ""
            else:
                subsection = title
            continue
        b = re.match(r"^\s*[-*]\s+(.*)$", line)
        if not b or section.lower().startswith(("credits", "known issues")) or "{:toc}" in line:
            continue
        raw = b.group(1)
        jiras = list(dict.fromkeys(next(g for g in m if g) for m in JIRA.findall(raw)))
        if not jiras:
            continue
        txt = HTML.sub("", JIRA.sub("", raw))
        txt = re.sub(r"\*\*\s*\*\*", "", txt)
        txt = LINK.sub(r"\1", txt).replace("**", "").replace("[]", "").strip(" ,()")
        txt = re.sub(r"^[,\s():\-]+", "", txt)
        notes.append({"version": version, "section": section, "subsection": subsection,
                      "jira": jiras, "text": re.sub(r"\s+", " ", txt)})
    return {"version": version, "date": date, "intro": intro[:4], "notes": notes,
            "url": f"https://spark.apache.org/releases/{path.name[11:].removesuffix('.md')}.html"}


def releases(website: Path) -> list[dict]:
    out = []
    for p in sorted((website / "releases" / "_posts").glob("*.md")):
        r = parse_post(p)
        if r:
            out.append(r)
    return out
