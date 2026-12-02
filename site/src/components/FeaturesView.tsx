import { useMemo, useState } from "react";
import type { Data } from "../types";
import { hasIt } from "../lib/levels";
import { cellFor, featureIndex, matchesSearch } from "../lib/matrix";
import { defaultRuntime, vcmp } from "../lib/versions";

export function FeaturesView({ data }: { data: Data }) {
  const idx = useMemo(() => featureIndex(data), [data]);
  const [q, setQ] = useState("");
  const [since, setSince] = useState("all");
  const versions = [...data.meta.versions].sort((a, b) => vcmp(b, a));
  const platforms = data.platforms.filter((p) => defaultRuntime(p)?.spark_base);
  const list = data.features
    .filter((f) => !f.vendor_only && matchesSearch(f, q) && (since === "all" || f.since === since))
    .sort((a, b) => vcmp(b.since, a.since) || a.title.localeCompare(b.title));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input className="input w-72" placeholder="Search features" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search features" />
        <select className="input" value={since} onChange={(e) => setSince(e.target.value)} aria-label="Arrived in">
          <option value="all">Any release</option>
          {versions.map((v) => <option key={v} value={v}>New in {v}</option>)}
        </select>
        <span className="self-center text-sm text-muted-foreground">{list.length} features</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((f) => {
          const have = platforms.filter((p) => hasIt(cellFor(data, idx, p, defaultRuntime(p)!.id, f).level));
          return (
            <article key={f.id} id={`feature-${f.id}`} className="card flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{f.title}</h3>
                <span className="chip shrink-0 border-primary text-primary">Spark {f.since}</span>
              </div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{data.meta.categories[f.category]?.title}</div>
              <p className="text-sm">{f.summary}</p>
              <div className="text-xs text-muted-foreground">
                On {have.length} of {platforms.length} platforms' current GA runtimes
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">How we know (source evidence)</summary>
                <ul className="mt-2 space-y-1">
                  {f.evidence.map((e, i) => (
                    <li key={i} className="text-xs">
                      <span className="chip mr-1">{e.kind}</span>
                      <code className="mono break-all">{e.pattern}</code>{" "}
                      <span className="text-muted-foreground">first in {e.since ?? "n/a"}</span>{" "}
                      {e.url && <a className="link" href={e.url} target="_blank" rel="noreferrer">view at {e.url.split("/blob/")[1]?.split("/")[0]}</a>}
                    </li>
                  ))}
                </ul>
              </details>
              {f.docs && <a className="link text-sm" href={f.docs} target="_blank" rel="noreferrer">Spark docs</a>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
