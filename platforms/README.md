# 🗂️ Managed platform data

Each JSON file in this directory describes one provider's managed Spark services, runtimes, and documented feature claims. Every recorded fact must be traceable to primary vendor documentation such as a version table, product documentation, or release note.

Accuracy takes precedence over coverage. Omit facts that the vendor does not state, or record the unresolved item in `open_questions`. Do not infer support, dates, or compatibility from general product knowledge.

## 🧩 Schema

```jsonc
{
  "provider": "aws",
  "retrieved": "2026-11-22",
  "platforms": [
    {
      "id": "aws-emr-ec2",
      "name": "Amazon EMR on EC2",
      "vendor": "AWS",
      "kind": "cluster",
      "docs_url": "https://example.com/product-docs",
      "runtimes": [
        {
          "id": "emr-7.12.0",
          "label": "EMR 7.12.0",
          "spark": "3.5.6-amzn-0",
          "spark_base": "3.5.6",
          "scala": "2.12",
          "java": "17",
          "python": "3.9",
          "released": "2026-01-15",
          "status": "current",
          "end_of_support": "2028-01-15",
          "source": "https://example.com/version-table"
        }
      ],
      "claims": [
        {
          "feature": "spark-connect",
          "applies_to": "emr-7.1.0+",
          "status": "supported",
          "note": "One plain sentence that describes the documented scope.",
          "quote": "The source text that directly supports the claim.",
          "source": "https://example.com/feature-docs"
        }
      ],
      "open_questions": [
        "A specific question that the current vendor documentation does not answer."
      ]
    }
  ]
}
```

### ☁️ Provider and platform fields

- `provider`: one of `aws`, `gcp`, `azure`, `databricks`, or `other`.
- `retrieved`: the date on which the cited pages were checked.
- `id`: stable, kebab-case platform identifier.
- `kind`: one of `cluster`, `serverless`, `notebook`, `sql-warehouse`, or `connect-endpoint`.
- `docs_url`: primary product documentation for the platform.

### ⚙️ Runtime fields

- `spark`: the version string exactly as the vendor publishes it.
- `spark_base`: the corresponding Apache version as `x.y.z`, or `x.y` when that is the most specific published version.
- `scala`, `java`, and `python`: include only versions stated by the vendor.
- `released` and `end_of_support`: include only vendor-published dates.
- `status`: one of `current`, `supported`, `preview`, `deprecated`, or `eol`, using the vendor's classification.
- `source`: the page that establishes the runtime's Spark version.

Include every runtime that the vendor currently lists as supported or preview, plus deprecated or end-of-life runtimes back to Spark 3.3. For long release trains, include every release based on Spark 3.4 or later and at least the final minor release in each Spark 3.3-based line.

### 🧾 Claim fields

- `feature`: an identifier from the catalog below, or `other:<kebab-case-name>` for a vendor-specific feature.
- `applies_to`: a runtime identifier, list of identifiers, range expression, or `all`.
- `status`: one of `supported`, `partial`, `preview`, `unsupported`, or `disabled-by-default`.
- `note`: a plain-language scope statement.
- `quote`: the source text that proves the claim.
- `source`: the primary vendor page containing the evidence.

Create a claim only for an explicit vendor statement, including vendor backports that ship a feature ahead of the corresponding Apache release.

## 🏷️ Feature identifiers

```text
spark-connect
spark-connect-python-udf
structured-streaming
real-time-mode
transform-with-state
declarative-pipelines
metric-views
variant
collations
sql-scripting
sql-pipe-syntax
python-data-source
python-udtf
arrow-python-udf
ansi-mode
pandas-api-on-spark
mllib-on-connect
iceberg
delta-lake
hudi
unity-catalog-oss
gpu-acceleration
native-acceleration
python-version
java-21
```

Use `other:<kebab-case-name>` for a vendor-specific implementation such as a proprietary pipeline or native execution engine.

## 🧪 Validation

Validate the edited JSON file, then run the strict matrix build:

```bash
python -m json.tool platforms/<provider>.json >/dev/null
python harvest/build.py \
  --spark-repo ~/.cache/spark-matrix/spark.git \
  --website ~/.cache/spark-matrix/spark-website \
  --strict
```

Strict mode rejects unknown feature identifiers and `applies_to` expressions that match no runtime.
