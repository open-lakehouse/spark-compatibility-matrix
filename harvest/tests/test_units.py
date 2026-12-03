"""Unit tests that need no Spark checkout. Run: python -m unittest discover harvest/tests"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from build import LEVEL_CODES, parse_applies, compact_matrix, inherit_paired  # noqa: E402
from release_notes import parse_post  # noqa: E402
from spark_source import balanced, literal_text, syntax_hint, comment_above  # noqa: E402

GCP = ["image-4.0.0", "image-3.0.4", "image-3.0.2", "image-3.0.1", "image-2.3.38", "image-2.3.3", "image-2.2.89"]


class AppliesTo(unittest.TestCase):
    def test_all(self):
        self.assertEqual(parse_applies("all", GCP)[0], set(GCP))

    def test_plus_crosses_lines(self):
        ids, bad = parse_applies("image-3.0.2+", GCP)
        self.assertEqual(ids, {"image-4.0.0", "image-3.0.4", "image-3.0.2"})
        self.assertEqual(bad, [])

    def test_plus_limited_to_line(self):
        ids, _ = parse_applies("image-2.3.3+ (2.3 line), image-3.0.2+ (3.0 line)", GCP)
        self.assertEqual(ids, {"image-2.3.38", "image-2.3.3", "image-3.0.4", "image-3.0.2"})

    def test_line_wildcard(self):
        self.assertEqual(parse_applies("image-3.0.x", GCP)[0], {"image-3.0.4", "image-3.0.2", "image-3.0.1"})

    def test_unresolved_reported(self):
        self.assertEqual(parse_applies("emr-7.0.0+", GCP)[1], ["emr-7.0.0+"])

    def test_list(self):
        self.assertEqual(parse_applies(["image-4.0.0", "nope"], GCP)[0], {"image-4.0.0"})


class ScalaParsing(unittest.TestCase):
    def test_balanced_and_literal(self):
        src = '.doc("a (b) " +\n  "c \\"d\\"").version("4.0.0")'
        inner, end = balanced(src, src.index("(") + 1)
        self.assertEqual(literal_text(inner), 'a (b) c "d"')
        self.assertTrue(src[end:].startswith(".version"))

    def test_syntax_hint(self):
        self.assertEqual(syntax_hint("DECLARE (OR REPLACE)? variable? identifierReference"),
                         "DECLARE (OR REPLACE)? variable? identifierReference")
        self.assertEqual(syntax_hint("CREATE name=identifier 'x'"), "CREATE identifier x")

    def test_comment_above(self):
        text = "  // Executes a plan.\n  // Streams results.\n  rpc ExecutePlan(X) returns (stream Y) {}\n"
        self.assertEqual(comment_above(text, text.index("rpc")), "Executes a plan. Streams results.")


class ReleaseNotes(unittest.TestCase):
    def test_parse(self):
        post = """---
title: Spark Release 9.9.0
---

Apache Spark 9.9.0 is a release.

### Highlights
- **[[SPARK-1]](https://x/SPARK-1)**, **[[SPARK-2]](https://x/SPARK-2)** Stateful things
#### Sub
* Old style [SPARK-3](https://x/SPARK-3) thing

### Credits
- [[SPARK-4]](https://x) ignored
"""
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "2030-01-02-spark-release-9-9-0.md"
            p.write_text(post)
            r = parse_post(p)
        self.assertEqual(r["date"], "2030-01-02")
        self.assertEqual([n["jira"] for n in r["notes"]], [["SPARK-1", "SPARK-2"], ["SPARK-3"]])
        self.assertEqual(r["notes"][0]["text"], "Stateful things")
        self.assertEqual(r["notes"][1]["subsection"], "Sub")
        self.assertTrue(r["url"].endswith("/releases/spark-release-9-9-0.html"))


class Paired(unittest.TestCase):
    def test_inherits_claims_but_own_claims_win(self):
        docs = [{"platforms": [
            {"id": "dbr", "runtimes": [{"id": "dbr-19"}], "claims": []},
            {"id": "sls", "runtimes": [{"id": "s-19", "spark_from": "dbr-19"}], "claims": []}]}]
        cells = [
            {"feature": "rtm", "platform": "dbr", "runtime": "dbr-19", "level": "documented", "claim": [0]},
            {"feature": "tws", "platform": "dbr", "runtime": "dbr-19", "level": "documented", "claim": [1]},
            {"feature": "other:lakeflow", "platform": "dbr", "runtime": "dbr-19", "level": "vendor", "claim": 2},
            {"feature": "rtm", "platform": "sls", "runtime": "s-19", "level": "unsupported", "claim": [0]},
            {"feature": "tws", "platform": "sls", "runtime": "s-19", "level": "inherited"},
        ]
        inherit_paired(docs, cells)
        self.assertEqual(cells[3]["level"], "unsupported")
        self.assertEqual((cells[4]["level"], cells[4]["inherited"]), ("documented", ("dbr", "dbr-19")))
        self.assertEqual(cells[-1]["feature"], "other:lakeflow")
        self.assertEqual(cells[-1]["platform"], "sls")


class Levels(unittest.TestCase):
    def test_no_ahead_classification(self):
        # The generator emits no distinct "ahead of Apache" level or "A" cell code.
        self.assertNotIn("ahead", LEVEL_CODES)
        self.assertNotIn("A", LEVEL_CODES.values())


class Matrix(unittest.TestCase):
    def test_compact(self):
        feats = [{"id": "a"}, {"id": "b"}]
        cells = [{"feature": "a", "platform": "p", "runtime": "r", "level": "documented", "claim": [0]},
                 {"feature": "b", "platform": "p", "runtime": "r", "level": "absent"},
                 {"feature": "other:x", "platform": "p", "runtime": "r", "level": "vendor", "claim": 1}]
        m = compact_matrix({}, feats, cells)
        self.assertEqual(m["rows"]["p"]["r"], {"levels": "D-", "claims": {"a": [0]}, "other": [1]})


if __name__ == "__main__":
    unittest.main()
