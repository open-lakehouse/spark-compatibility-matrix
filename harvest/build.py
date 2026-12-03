"""Build every data file the site reads.

  python harvest/build.py --spark-repo PATH --website PATH

Inputs
  apache/spark git repo (any clone with the release tags)    -> inventory of each release
  apache/spark-website releases/_posts                       -> release dates and release notes
  catalog/features.yaml                                      -> headline features and how to detect them
  platforms/*.json                                           -> managed runtimes and vendor-documented claims

Outputs (data/)
  releases.json     Spark releases, dates, notes
  inventory.json    every function, config, statement, Connect message, API, source, docs page, by release
  features.json     headline features with computed `since` and evidence links
  platforms.json    platforms and runtimes with the Apache version each is based on
  matrix.json       feature x runtime cells with level and reason
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).parent))
from release_notes import releases as parse_releases  # noqa: E402
from spark_source import EXTRACTORS, GITHUB, Repo, inventory, vkey  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RULE_KINDS = {"file", "grep", "config", "function", "syntax", "connect", "pyspark", "source", "docs"}


def minor(v: str) -> str:
    return ".".join(v.split(".")[:2])


# --------------------------------------------------------------------------------------------- features

class Evaluator:
    def __init__(self, repo: Repo, inv: dict, versions: list[str]):
        self.repo, self.versions = repo, versions
        self.present: dict[tuple[str, str], set[str]] = {}
        for kind, items in inv.items():
            for it in items:
                self.present[(kind, it["key"])] = set(it["in"])
        self.cache: dict = {}

    def rule_versions(self, rule: dict) -> tuple[list[str], dict | None]:
        """Versions where the rule holds, and evidence at the newest such version."""
        kind = next(k for k in rule if k in RULE_KINDS)
        pattern = rule[kind]
        hits, evidence = [], None
        for v in self.versions:
            ev = self.check(kind, pattern, rule.get("in"), v)
            if ev:
                hits.append(v)
                evidence = ev
        return hits, evidence

    def check(self, kind: str, pattern: str, where: str | None, v: str) -> dict | None:
        key = (kind, pattern, where, v)
        if key in self.cache:
            return self.cache[key]
        ev = None
        if kind == "file":
            rx = re.compile(pattern)
            path = next((f for f in self.repo.files(v) if rx.search(f)), None)
            if path:
                ev = {"path": path, "line": None}
        elif kind == "grep":
            rx, frx = re.compile(pattern), re.compile(where or ".")
            for path in self.repo.files(v):
                if frx.search(path) and "/test/" not in path:
                    text = self.repo.show(v, path)
                    m = rx.search(text)
                    if m:
                        ev = {"path": path, "line": text.count("\n", 0, m.start()) + 1}
                        break
        else:
            inv_kind = {"config": "config", "function": "function", "connect": "connect", "pyspark": "pyspark",
                        "source": "data-source", "docs": "docs"}.get(kind)
            if kind == "syntax":
                keys = [k for (kk, k) in self.present if kk == "sql-syntax"
                        and (k == pattern or k.endswith("#" + pattern))]
                if any(v in self.present[("sql-syntax", k)] for k in keys):
                    ev = {"item": ("sql-syntax", next(k for k in keys if v in self.present[("sql-syntax", k)]))}
            elif (inv_kind, pattern) in self.present and v in self.present[(inv_kind, pattern)]:
                ev = {"item": (inv_kind, pattern)}
        self.cache[key] = ev
        return ev


def evaluate_features(catalog: dict, ev: Evaluator, inv_index: dict, latest: str) -> tuple[list[dict], list[str]]:
    problems, out = [], []
    for f in catalog.get("platform_features", []):
        out.append({"id": f["id"], "title": f["title"], "category": f["category"], "summary": f["summary"],
                    "since": None, "in": [], "vendor_only": True, "docs": None, "evidence": []})
    for f in catalog["features"]:
        rules = []
        required_sets = []
        for i, rule in enumerate(f["evidence"]):
            hits, e = ev.rule_versions(rule)
            kind = next(k for k in rule if k in RULE_KINDS)
            required = rule.get("required", i == 0)
            entry = {"kind": kind, "pattern": rule[kind], "required": required,
                     "since": hits[0] if hits else None, "in": hits}
            if e and "item" in e:
                item = inv_index[e["item"]]
                entry["url"] = item["evidence"]["url"]
                entry["path"] = item["evidence"]["path"]
            elif e:
                tag = f"v{hits[-1]}"
                entry["path"] = e["path"]
                entry["url"] = f"{GITHUB}/{tag}/{e['path']}" + (f"#L{e['line']}" if e.get("line") else "")
            if required:
                required_sets.append(set(hits))
                if latest not in hits:
                    problems.append(f"{f['id']}: required rule {kind}={rule[kind]!r} does not match v{latest}")
            rules.append(entry)
        present = sorted(set.intersection(*required_sets), key=vkey) if required_sets else []
        docs = f.get("docs")
        if docs and ("docs", docs) not in ev.present:
            problems.append(f"{f['id']}: docs page {docs} does not exist in any release")
        out.append({
            "id": f["id"], "title": f["title"], "category": f["category"], "summary": f["summary"],
            "since": present[0] if present else None, "in": present, "vendor_only": False,
            "docs": ("https://spark.apache.org/docs/latest/" + docs.removesuffix(".md") + ".html") if docs else None,
            "evidence": rules,
        })
    return out, problems


# --------------------------------------------------------------------------------------------- platforms

STATUS_RANK = {"current": 0, "supported": 1, "preview": 2, "deprecated": 3, "eol": 4}


ALIASES = {
    "spark-connect-python-udf": "connect-python-udf", "sql-pipe-syntax": "pipe-syntax",
    "arrow-python-udf": "arrow-optimized-udf", "ansi-mode": "ansi-default", "pandas-api-on-spark": "pandas-api",
    "mllib-on-connect": "connect-ml", "python-version": "other:python-version",
}
RID = re.compile(r"^(.*?)-?(\d+(?:\.\d+)*)([a-z]*)$")


def split_rid(rid: str) -> tuple[str, tuple[int, ...]] | None:
    m = RID.match(rid)
    return (m.group(1), tuple(int(x) for x in m.group(2).split("."))) if m else None


def parse_applies(applies, runtime_ids: list[str]) -> tuple[set[str], list[str]]:
    """Resolve `applies_to` to runtime ids. Accepts "all", a list, or comma-separated terms:
    an exact id; "<id>+" (same prefix, that version or later; "(x.y line)" limits it to one line);
    "<prefix>-x.y" or "<prefix>-x.y.x" (every runtime in that line). Returns ids and unresolved terms."""
    if applies in (None, "all"):
        return set(runtime_ids), []
    terms = applies if isinstance(applies, list) else re.split(r",\s*", str(applies))
    parsed = {r: split_rid(r) for r in runtime_ids}
    default_prefix = next((v[0] for v in parsed.values() if v), "")
    out, unresolved = set(), []
    for term in terms:
        term = term.strip()
        line = re.search(r"\((\d+\.\d+) line\)", term)
        term = re.sub(r"\s*\(.*?\)", "", term).strip()
        if term in runtime_ids:
            out.add(term)
            continue
        plus = term.endswith("+")
        t = term.rstrip("+").replace(".x", "")
        st = split_rid(t if not re.match(r"^\d", t) else f"{default_prefix}-{t}")
        if not st:
            unresolved.append(term)
            continue
        prefix, ver = st
        hit = False
        for rid, pr in parsed.items():
            if not pr or pr[0] != prefix:
                continue
            rver = pr[1]
            if line and rver[:2] != tuple(int(x) for x in line.group(1).split(".")):
                continue
            if plus and rver >= ver or (not plus and rver[: len(ver)] == ver):
                out.add(rid)
                hit = True
        if not hit:
            unresolved.append(term)
    return out, unresolved


def build_platforms(features: list[dict], releases: list[dict]) -> tuple[list[dict], list[dict], list[str]]:
    rel_dates = {r["version"]: r["date"] for r in releases}
    feature_ids = {f["id"] for f in features}
    problems: list[str] = []
    notes: list[str] = []
    platforms, cells = [], []
    docs = [json.loads(path.read_text()) for path in sorted((ROOT / "platforms").glob("*.json"))]
    # A runtime that only names another runtime ("roughly corresponds to DBR 18.2", "pairs with DBR 19")
    # takes that runtime's Spark version, and says so (spark_via).
    by_id = {r["id"]: r for d in docs for p in d["platforms"] for r in p.get("runtimes", [])}
    for d in docs:
        for p in d["platforms"]:
            for r in p.get("runtimes", []):
                ref = r.get("spark_from")
                if not ref:
                    continue
                target = by_id.get(ref)
                if not target or not target.get("spark_base"):
                    problems.append(f"{p['id']}: runtime {r['id']} spark_from {ref!r} has no Spark version")
                    continue
                if r.get("spark_base"):
                    continue
                r["spark"], r["spark_base"] = target.get("spark"), target["spark_base"]
                r["spark_via"] = {"runtime": ref, "label": target.get("label", ref),
                                  "quote": r.get("spark_from_quote"), "source": r.get("spark_from_source")}
    for doc in docs:
        for p in doc["platforms"]:
            if not p.get("runtimes") and p.get("claims"):
                # No published version list: one column so the vendor's documented claims still show.
                p["runtimes"] = [{"id": "unversioned", "label": "No version published", "status": "current",
                                  "source": p.get("docs_url")}]
                p["_unversioned"] = True
            runtimes = p.get("runtimes", [])
            ids = [r["id"] for r in runtimes]
            claims = p.get("claims", [])
            for i, c in enumerate(claims):
                c["_index"] = i
                c["feature"] = ALIASES.get(c["feature"], c["feature"])
                if c["feature"] not in feature_ids and not c["feature"].startswith("other:"):
                    problems.append(f"{p['id']}: claim for unknown feature {c['feature']!r}")
                c["_applies"], bad = (set(ids), []) if p.get("_unversioned") else parse_applies(c.get("applies_to"), ids)
                if bad and ids:
                    problems.append(f"{p['id']}: claim {c['feature']} applies_to terms not resolved: {bad}")
            for r in runtimes:
                hits = {}
                for c in claims:
                    if r["id"] in c["_applies"]:
                        hits.setdefault(c["feature"], set()).add(c["status"])
                for feat, statuses in hits.items():
                    if len(statuses) > 1:
                        notes.append(f"{p['id']}: {r['id']} has several claims for {feat}: {sorted(statuses)}")
                base = r.get("spark_base") or ""
                r["spark_minor"] = minor(base) if base else None
                mrel = next((v for v in sorted(rel_dates, key=vkey) if minor(v) == r["spark_minor"]), None) if base else None
                r["apache_date"] = rel_dates.get(base) or rel_dates.get(mrel or "")
                if re.fullmatch(r"\d{4}-\d{2}-\d{2}", r.get("released") or "") and r.get("apache_date"):
                    r["lag_days"] = (date.fromisoformat(r["released"]) -
                                     date.fromisoformat(rel_dates.get(mrel, r["apache_date"]))).days
            platforms.append({**{k: v for k, v in p.items() if k != "claims" and not k.startswith("_")},
                              "provider": doc["provider"], "retrieved": doc.get("retrieved"),
                              "claims": [{**{k: v for k, v in c.items() if not k.startswith("_")},
                                          "runtimes": sorted(c["_applies"], key=ids.index)} for c in claims]})
            for r in runtimes:
                for f in features:
                    cells.append(cell(f, p, r, claims))
            for c in claims:
                if c["feature"].startswith("other:"):
                    for rid in c["_applies"]:
                        cells.append({"feature": c["feature"], "platform": p["id"], "runtime": rid,
                                      "level": "vendor", "claim": c["_index"]})
    inherit_paired(docs, cells)
    if notes:
        print(f"{len(notes)} runtime/feature pairs have several vendor claims; the narrowest wins", file=sys.stderr)
    return platforms, cells, problems


def inherit_paired(docs: list[dict], cells: list[dict]) -> None:
    """A runtime that pairs with another (spark_from) takes the paired runtime's documented claims for every
    feature it has no claim of its own for, including vendor-only (other:) capabilities. Its own claims
    (documented exceptions such as "not supported on serverless") still win."""
    where = {r["id"]: p["id"] for d in docs for p in d["platforms"] for r in p.get("runtimes", [])}
    index = {(c["platform"], c["runtime"], c["feature"]): c for c in cells if c["level"] != "vendor"}
    vendor: dict = {}
    for c in cells:
        if c["level"] == "vendor":
            vendor.setdefault((c["platform"], c["runtime"]), []).append(c)
    added = []
    for d in docs:
        for p in d["platforms"]:
            for r in p.get("runtimes", []):
                ref = r.get("spark_from")
                if not ref or ref not in where:
                    continue
                src = (where[ref], ref)
                for (pid, rid, feat), c in index.items():
                    if (pid, rid) != (p["id"], r["id"]) or "claim" in c:
                        continue
                    t = index.get((*src, feat))
                    if t and "claim" in t:
                        c["level"], c["inherited"] = t["level"], src
                own = {c["feature"] for c in vendor.get((p["id"], r["id"]), [])}
                for t in vendor.get(src, []):
                    if t["feature"] not in own:
                        added.append({"feature": t["feature"], "platform": p["id"], "runtime": r["id"],
                                      "level": "vendor", "claim": t["claim"], "inherited": src})
    cells.extend(added)


# When several claims cover one runtime, the one with the narrowest runtime range wins (it is the most specific
# statement), and on a tie the more restrictive status, so a "supported" headline never hides a documented limit.
RESTRICTIVE = {"unsupported": 0, "partial": 1, "preview": 2, "disabled-by-default": 3, "supported": 4}


def cell(f: dict, p: dict, r: dict, claims: list[dict]) -> dict:
    out = {"feature": f["id"], "platform": p["id"], "runtime": r["id"]}
    sm = r.get("spark_minor")
    in_apache = bool(sm) and f["since"] is not None and any(minor(v) == sm for v in f["in"])
    out["apache"] = in_apache
    matching = [c for c in claims if c["feature"] == f["id"] and r["id"] in c["_applies"]]
    matching.sort(key=lambda c: (len(c["_applies"]), RESTRICTIVE.get(c["status"], 4), c["_index"]))
    claim = matching[0] if matching else None
    if claim:
        status = claim["status"]
        # A vendor-documented feature is ordinary available, whether or not the runtime's Apache base
        # already contains it. No separate "ahead of Apache" classification is emitted.
        level = {"supported": "documented", "partial": "partial", "preview": "preview",
                 "unsupported": "unsupported", "disabled-by-default": "off-by-default"}.get(status, "documented")
        out.update(level=level, claim=[c["_index"] for c in matching])
    elif f.get("vendor_only"):
        out["level"] = "undocumented"
    elif not sm:
        out["level"] = "unknown"
    else:
        out["level"] = "inherited" if in_apache else "absent"
    return out


# --------------------------------------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--spark-repo", required=True, type=Path)
    ap.add_argument("--website", required=True, type=Path)
    ap.add_argument("--out", type=Path, default=ROOT / "data")
    ap.add_argument("--min-version", default="3.0.0")
    ap.add_argument("--strict", action="store_true", help="fail on any catalog or platform problem")
    args = ap.parse_args()

    repo = Repo(args.spark_repo)
    tags = repo.release_tags(args.min_version)
    versions = []  # the first release of each minor line (3.1 has no 3.1.0; it starts at 3.1.1)
    for t in tags:
        if not versions or minor(versions[-1]) != minor(t):
            versions.append(t)
    latest = versions[-1]
    print(f"releases: {len(tags)} tags, feature releases {versions[0]} .. {latest}", file=sys.stderr)

    rels = {r["version"]: r for r in parse_releases(args.website)}
    runs_on = {}
    for t in tags:  # "Spark runs on Java 17/21, Scala 2.13, Python 3.9+, and R 3.5+" from docs/index.md
        m = re.search(r"Spark runs on (Java[^\n]*?)\.?\s*$", repo.show(t, "docs/index.md"), re.M)
        runs_on[t] = m.group(1).strip() if m else None
    releases = []
    for t in tags:
        r = rels.get(t, {})
        releases.append({"version": t, "minor": minor(t), "date": r.get("date"), "url": r.get("url"),
                         "intro": r.get("intro", []), "runs_on": runs_on.get(t), "notes": r.get("notes", []),
                         "tag_url": f"https://github.com/apache/spark/tree/v{t}"})

    inv = inventory(repo, versions)
    inv_index = {(k, it["key"]): it for k, items in inv.items() for it in items}

    catalog = yaml.safe_load((ROOT / "catalog" / "features.yaml").read_text())
    ev = Evaluator(repo, inv, versions)
    features, problems = evaluate_features(catalog, ev, inv_index, latest)
    platforms, cells, pproblems = build_platforms(features, releases)
    problems += pproblems

    args.out.mkdir(parents=True, exist_ok=True)
    meta = {"generated": date.today().isoformat(), "latest": latest, "versions": versions,
            "tags": tags, "categories": catalog["categories"]}
    write(args.out / "releases.json", {"meta": meta, "releases": releases})
    write(args.out / "inventory.json", {"meta": meta, "kinds": list(EXTRACTORS), "items": inv}, indent=None)
    write(args.out / "features.json", {"meta": meta, "features": features})
    write(args.out / "platforms.json", {"meta": meta, "platforms": platforms})
    write(args.out / "matrix.json", compact_matrix(meta, features, cells), indent=None)

    counts = {k: len(v) for k, v in inv.items()}
    print(f"inventory: {counts}", file=sys.stderr)
    print(f"features: {len(features)}, platforms: {len(platforms)}, cells: {len(cells)}", file=sys.stderr)
    for p in problems:
        print(f"PROBLEM {p}", file=sys.stderr)
    return 1 if (problems and args.strict) else 0


LEVEL_CODES = {"documented": "D", "inherited": "I", "partial": "P", "preview": "V",
               "off-by-default": "O", "unsupported": "U", "absent": "-", "undocumented": "N", "unknown": "?"}


def compact_matrix(meta: dict, features: list[dict], cells: list[dict]) -> dict:
    """One string of level codes per runtime (a character per feature, in features.json order) plus the
    claim behind any vendor-documented cell, and the vendor-only (`other:`) claims per runtime."""
    order = {f["id"]: i for i, f in enumerate(features)}
    rows: dict = {}
    for c in cells:
        row = rows.setdefault(c["platform"], {}).setdefault(
            c["runtime"], {"levels": ["?"] * len(features), "claims": {}, "other": []})
        if "inherited" in c:
            row["from"] = {"platform": c["inherited"][0], "runtime": c["inherited"][1]}
        if c["level"] == "vendor":
            if "inherited" in c:
                row.setdefault("other_from", []).append(c["claim"])
            else:
                row["other"].append(c["claim"])
            continue
        row["levels"][order[c["feature"]]] = LEVEL_CODES[c["level"]]
        if "inherited" in c:
            row.setdefault("inherited", []).append(c["feature"])
        elif "claim" in c:
            row["claims"][c["feature"]] = c["claim"]
    for runtimes in rows.values():
        for row in runtimes.values():
            row["levels"] = "".join(row["levels"])
    return {"meta": meta, "codes": {v: k for k, v in LEVEL_CODES.items()},
            "features": [f["id"] for f in features], "rows": rows}


def write(path: Path, data, indent: int | None = 1) -> None:
    path.write_text(json.dumps(data, indent=indent, ensure_ascii=False, sort_keys=False) + "\n")


if __name__ == "__main__":
    sys.exit(main())
