# 🧭 Spark Matrix

A platform saying “Spark 3.5” does not tell you whether it has Spark Connect, which SQL grammar it accepts, whether `transformWithState` exists, or what the vendor changed.

Spark Matrix turns the version label into evidence. It compares Apache Spark features across managed Spark platforms, then traces every cell to either the Apache source tree or a primary vendor statement. The inventory goes below headline features to individual SQL functions, configuration keys, parser rules, APIs, data sources, Spark Connect protocol messages, error conditions, and language/runtime requirements.

Platform records currently cover services from AWS, Google Cloud, Microsoft, Databricks, Cloudera, IBM, Oracle, Snowflake, and Alibaba. When vendor documentation is silent or contradictory, the matrix records an open question instead of converting absence into an answer.

**[Understand the evidence model](#evidence-model)** · **[Build the matrix locally](#build-locally)** · **[Add or audit a platform](platforms/README.md)**

## 🔬 From claim to cell

```text
Apache release tags ──> source inventory ──> feature detection ──┐
                                                               ├─> matrix cell
Vendor version pages ─> runtime base ─────> documented claims ─┘
```

An explicit vendor statement wins. Otherwise the matrix reports only what the runtime's stated Apache base contains. A vendor-documented backport is recorded as available, with its source; an undocumented capability is not guessed.

## ❓ What the matrix answers

- Which Apache Spark release underlies each managed runtime?
- Which Spark features are present in that release?
- What support level does the vendor document for a feature?
- When did an Apache API, SQL construct, configuration, or protocol message first appear?
- Which vendor runtimes are ahead of or behind their stated Apache base?

Unknown or conflicting evidence remains an open question. The build does not convert missing vendor documentation into a support claim.

<a id="evidence-model"></a>

## 🧾 Evidence model

### ⚡ Apache Spark inventory

The harvester reads every configured Apache Spark feature-release tag directly from the source tree.

| Inventory item | Source artifact |
|---|---|
| SQL functions and examples | `sql-expression-schema.md` and `@ExpressionDescription` |
| Public and internal configuration | `buildConf`, `buildStaticConf`, and `ConfigBuilder` declarations |
| SQL statements and clauses | `SqlBaseParser.g4` rules and labeled alternatives |
| SQL keywords | `SqlBaseLexer.g4` |
| Spark Connect protocol | RPC and plan messages under `spark/connect/*.proto` |
| Python and Scala APIs | PySpark modules and `org.apache.spark.sql.functions` |
| Data sources | `DataSourceRegister.shortName()` implementations |
| Documentation and compatibility | `docs/`, `error-conditions.json`, and `docs/index.md` |

Each inventory record includes its first release, its removal release when applicable, and a link to the source location.

Headline features are defined by detection rules in [`catalog/features.yaml`](catalog/features.yaml). The catalog describes how to recognize a feature; it does not encode the release that introduced it. The build evaluates each rule against the release tags and fails in strict mode when a rule no longer matches the newest release.

Release dates and notes come from the Apache Spark website release announcements.

### ☁️ Managed platforms

Files under [`platforms/`](platforms/) record runtimes and feature claims from official vendor documentation. Each runtime links to the source for its Spark version. Each explicit support level includes a source quotation and URL. See the [platform data guide](platforms/README.md) for the schema and validation rules.

## 🎚️ Support levels

An explicit vendor statement takes precedence. Without one, the matrix reports whether the runtime's stated Apache Spark base contains the feature. A vendor-documented feature that is absent from the Apache base is recorded as available, with its source. The generated site's Method page contains the complete legend and precedence rules.

<a id="build-locally"></a>

## 🚀 Build locally

Requirements:

- Python 3.12 or later
- PyYAML
- Node.js 22 and npm
- full Git history for the Apache Spark release tags

Prepare the upstream repositories:

```bash
git clone --bare https://github.com/apache/spark.git ~/.cache/spark-matrix/spark.git
git clone --filter=blob:none --no-checkout --depth 1 \
  https://github.com/apache/spark-website.git \
  ~/.cache/spark-matrix/spark-website
git -C ~/.cache/spark-matrix/spark-website sparse-checkout set --no-cone \
  'releases/_posts/*'
git -C ~/.cache/spark-matrix/spark-website checkout
```

Use a full clone of `apache/spark`. The harvester reads thousands of blobs across historical tags; a partial clone can trigger one network fetch per missing blob.

Generate the data in strict mode and start the site:

```bash
python -m pip install pyyaml
python harvest/build.py \
  --spark-repo ~/.cache/spark-matrix/spark.git \
  --website ~/.cache/spark-matrix/spark-website \
  --strict

cd site
npm ci
npm run dev
```

The development server prints its local URL after startup.

## 🧪 Tests

```bash
python -m unittest discover harvest/tests
cd site
npm ci
npm test
npm run build
```

The weekly `refresh` workflow reruns the harvester and opens a pull request when Apache release data changes. Vendor records are updated from vendor documentation.

## 🗺️ Repository layout

| Path | Purpose |
|---|---|
| `harvest/spark_source.py` | Extract Apache artifacts from a Spark tag |
| `harvest/release_notes.py` | Parse Apache Spark release announcements |
| `harvest/build.py` | Evaluate the catalog, join platform evidence, and write generated data |
| `harvest/tests/` | Harvester and evidence-model tests |
| `catalog/features.yaml` | Headline features and source-detection rules |
| `platforms/` | Vendor runtimes, claims, citations, and open questions |
| `data/` | Generated release, inventory, feature, platform, and matrix JSON |
| `site/` | React, Vite, and Tailwind application |

## 📜 License

Spark Matrix uses two licenses:

- Code (the explorer in `site/`, the harvester in `harvest/`, and all tooling) is under the [Apache License 2.0](LICENSE).
- Data (`catalog/`, `data/`, and `platforms/`) is under [CC-BY-4.0](DATA-LICENSE.md).

## 🤝 Contributing

Contributions are welcome, including from the platform vendors themselves. Every matrix cell must cite a public source. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
