import type { Data } from "../types";
import { Legend } from "./Legend";

export function AboutView({ data }: { data: Data }) {
  return (
    <div className="max-w-3xl space-y-5 text-sm leading-relaxed">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Where the data comes from</h2>
        <p>
          <b>Apache Spark features</b> come from Spark's own source tree. A build script checks out every feature release tag
          ({data.meta.versions[0]} to {data.meta.latest}) and reads the generated SQL function list, every public config with its
          documentation, the SQL grammar, the Spark Connect protobufs, the PySpark and Scala APIs, data source registrations, docs pages
          and error conditions. The headline features in the matrix are defined in <code className="mono">catalog/features.yaml</code> by
          how to recognise them in the tree (a file, a grammar rule, a Connect message, a config key). The file never says which release a
          feature arrived in: the build tests every rule against every tag, so "since" is computed and each feature links to the source line
          that proves it.
        </p>
        <p>
          <b>Release dates and notes</b> come from the Spark project's own release announcements (apache/spark-website).
        </p>
        <p>
          <b>Platforms</b> come from vendor documentation: runtime and image version pages, release notes, and feature pages. Every runtime
          names the page that states its Spark version, and every vendor claim carries a verbatim quote and a link. Where a vendor's pages
          disagree or say nothing, the platform page lists it under open questions instead of guessing.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">How a cell gets its status and markers</h2>
        <p>
          One mutually-exclusive status sets a cell's colour; markers are independent annotations shown as small badges beside it and in
          the cell's detail. A vendor's documented statement wins. Without one, a cell shows whether the runtime's Apache Spark base contains
          the feature. That is a strong signal but not a guarantee: vendors can disable features, and some (Databricks in particular) ship
          features before the Apache release, which carries the <i>Ahead</i> marker only when the vendor documents it.
        </p>
        <Legend />
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Known limits</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Feature detection reads source code, not behaviour: it shows that a release contains a feature, not how mature it is. Spark marks some features experimental or preview in their docs.</li>
          <li>Some vendors do not state a Spark version (Databricks serverless and SQL warehouses, for example); those cells read <i>unknown</i> unless a vendor claim covers them.</li>
          <li>Vendor pages change. Each platform records the date its documentation was read.</li>
        </ul>
      </section>
      <p className="text-muted-foreground">Data generated {data.meta.generated}. Apache Spark {data.meta.latest} is the newest release covered.</p>
    </div>
  );
}
