# Contributing to Spark Matrix

Spark Matrix is a vendor-neutral comparison of Apache Spark features across managed Spark platforms. It records what each platform documents and traces every cell to a source. Contributions from anyone are welcome, including from the platform vendors themselves.

## The one rule: every claim cites a source

A matrix cell is a claim about a platform. Every claim must point to a public, primary source: the Apache Spark source tree or release notes, or the vendor's own documentation. A change that adds or edits a cell must include, for each cell it touches:

- the exact feature and platform or runtime,
- a short verbatim quote from the source, and
- a stable URL to that source.

Claims without a source are not merged. Where a source is silent or contradictory, record an open question rather than inferring an answer.

## Correcting or updating your platform

If you work on one of these platforms and the matrix is wrong or out of date, open a correction. When your platform ships a feature, send a pull request or a data-correction issue with the source, and the matrix will reflect it. The sourcing rule is the same for everyone, so a correction is a documentation link, not a negotiation.

Platform data lives in `platforms/<platform>.json`. See `platforms/README.md` for the format and the evidence-model section of the README for how a claim becomes a cell.

## Neutral tone

Descriptions and notes state facts. They do not promote or disparage a platform. Column ordering in the explorer is computed from the data, not curated, and no platform holds a privileged position.

## Developer Certificate of Origin

Contributions are accepted under the Developer Certificate of Origin. Sign off each commit:

    git commit -s

This adds a `Signed-off-by` line certifying you have the right to submit the work under the project's licenses.

## Licenses

Code is licensed under Apache-2.0 (`LICENSE`). The matrix data is licensed under CC-BY-4.0 (`DATA-LICENSE.md`). By contributing you agree your contributions are provided under those same terms.

## Before you open a pull request

- Build and check locally as described in the README.
- Keep changes scoped and sourced.
- Use the data-correction issue template for data fixes.
