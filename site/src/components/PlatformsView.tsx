import { useState } from "react";
import type { Data } from "../types";
import { shortUrl } from "./CellDetails";

export function PlatformsView({ data }: { data: Data }) {
  const [open, setOpen] = useState<string>(data.platforms[0]?.id ?? "");
  const p = data.platforms.find((x) => x.id === open);
  const titles = Object.fromEntries(data.features.map((f) => [f.id, f.title]));
  return (
    <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
      <nav className="space-y-0.5" aria-label="Platforms">
        {data.platforms.map((x) => (
          <button key={x.id} onClick={() => setOpen(x.id)} className={`block w-full rounded px-2 py-1 text-left text-sm ${x.id === open ? "bg-primary/15 font-medium text-green-800 dark:text-green-200" : "hover:bg-muted"}`}>
            <span className="text-xs text-muted-foreground">{x.vendor}</span> {x.name}
          </button>
        ))}
      </nav>
      {p && (
        <div className="space-y-5">
          <header>
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <div className="text-sm text-muted-foreground">{p.vendor} · {p.kind} · vendor docs read {p.retrieved}</div>
            {p.docs_url && <a className="link text-sm" href={p.docs_url} target="_blank" rel="noreferrer">{shortUrl(p.docs_url)}</a>}
          </header>
          <section>
            <h3 className="mb-2 font-semibold">Runtimes ({p.runtimes.length})</h3>
            {p.runtimes.length === 0 ? <p className="text-sm text-muted-foreground">The vendor does not publish its own runtime list or Spark version for this product.</p> : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left dark:border-border">
                      {["Runtime", "Spark", "Scala", "Java", "Python", "Released", "Status", "End of support", "Source"].map((h) => <th key={h} className="p-1.5">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {p.runtimes.map((r) => (
                      <tr key={r.id} className="border-b border-border">
                        <td className="p-1.5">{r.label}</td>
                        <td className="mono p-1.5">{r.spark ?? <span className="text-muted-foreground">not stated</span>}</td>
                        <td className="mono p-1.5">{r.scala}</td>
                        <td className="mono p-1.5">{r.java}</td>
                        <td className="mono p-1.5">{r.python}</td>
                        <td className="p-1.5 whitespace-nowrap">{r.released}</td>
                        <td className="p-1.5">{r.status}</td>
                        <td className="p-1.5 whitespace-nowrap">{r.end_of_support}</td>
                        <td className="p-1.5">{r.source && <a className="link" href={r.source} target="_blank" rel="noreferrer">source</a>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section>
            <h3 className="mb-2 font-semibold">What the vendor documents ({p.claims.length})</h3>
            <ul className="space-y-3">
              {p.claims.map((c, i) => (
                <li key={i} className="card text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{titles[c.feature] ?? c.feature.replace(/^other:/, "").replace(/-/g, " ")}</span>
                    <span className="chip">{c.status}</span>
                    <span className="text-xs text-muted-foreground">applies to {Array.isArray(c.applies_to) ? c.applies_to.join(", ") : c.applies_to ?? "all"}</span>
                  </div>
                  {c.note && <p className="mt-1">{c.note}</p>}
                  {c.quote && <blockquote className="mt-1 border-l-2 border-border pl-2 italic text-muted-foreground">"{c.quote}"</blockquote>}
                  {c.source && <a className="link mt-1 inline-block break-all text-xs" href={c.source} target="_blank" rel="noreferrer">{shortUrl(c.source)}</a>}
                </li>
              ))}
            </ul>
          </section>
          {!!p.open_questions?.length && (
            <section>
              <h3 className="mb-2 font-semibold">Open questions</h3>
              <p className="mb-2 text-sm text-muted-foreground">Things the vendor's documentation does not settle, or where its pages disagree.</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">{p.open_questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
