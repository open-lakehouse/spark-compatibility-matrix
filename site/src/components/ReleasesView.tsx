import { useEffect, useMemo, useState } from "react";
import type { Release } from "../types";
import { loadReleases } from "../lib/data";
import { vcmp } from "../lib/versions";

export function ReleasesView() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [version, setVersion] = useState<string>("");
  const [q, setQ] = useState("");
  useEffect(() => {
    loadReleases().then((rs) => {
      setReleases(rs);
      const latest = [...rs].filter((r) => r.notes.length).sort((a, b) => vcmp(b.version, a.version))[0];
      setVersion(latest?.version ?? "");
    });
  }, []);

  const sorted = useMemo(() => [...releases].sort((a, b) => vcmp(b.version, a.version)), [releases]);
  const searchAll = q.length >= 3;
  const notes = useMemo(() => {
    const pool = searchAll ? sorted.flatMap((r) => r.notes) : sorted.find((r) => r.version === version)?.notes ?? [];
    const s = q.toLowerCase();
    return pool.filter((n) => !s || n.text.toLowerCase().includes(s) || n.jira.some((j) => j.toLowerCase() === s));
  }, [sorted, version, q, searchAll]);
  const rel = sorted.find((r) => r.version === version);

  const grouped = useMemo(() => {
    const g = new Map<string, typeof notes>();
    for (const n of notes) {
      const key = searchAll ? `Spark ${n.version} · ${n.section}` : n.subsection ? `${n.section} · ${n.subsection}` : n.section;
      g.set(key, [...(g.get(key) ?? []), n]);
    }
    return [...g.entries()];
  }, [notes, searchAll]);

  return (
    <div className="grid gap-6 md:grid-cols-[12rem_1fr]">
      <nav className="space-y-0.5" aria-label="Releases">
        {sorted.map((r) => (
          <button key={r.version} onClick={() => { setVersion(r.version); setQ(""); }} className={`flex w-full justify-between rounded px-2 py-1 text-left text-sm ${r.version === version && !searchAll ? "bg-primary/15 font-medium text-green-800 dark:text-green-200" : "hover:bg-muted"}`}>
            <span className="mono">{r.version}</span>
            <span className="text-xs text-muted-foreground">{r.date}</span>
          </button>
        ))}
      </nav>
      <div className="space-y-4">
        <input className="input w-full max-w-md" placeholder="Search every release note (3+ letters) or a SPARK-12345" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search release notes" />
        {!searchAll && rel && (
          <header className="space-y-2">
            <h2 className="text-xl font-semibold">Spark {rel.version} <span className="text-sm font-normal text-muted-foreground">{rel.date}</span></h2>
            {rel.runs_on && <p className="text-sm">Runs on {rel.runs_on}.</p>}
            {rel.intro.map((p, i) => <p key={i} className="max-w-3xl text-sm text-muted-foreground">{p}</p>)}
            <div className="flex gap-3 text-sm">
              {rel.url && <a className="link" href={rel.url} target="_blank" rel="noreferrer">Release notes</a>}
              <a className="link" href={rel.tag_url} target="_blank" rel="noreferrer">Source at v{rel.version}</a>
            </div>
          </header>
        )}
        {searchAll && <p className="text-sm text-muted-foreground">{notes.length} notes across all releases</p>}
        {grouped.map(([section, ns]) => (
          <section key={section}>
            <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{section}</h3>
            <ul className="space-y-1 text-sm">
              {ns.map((n, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 space-x-1">
                    {n.jira.map((j) => <a key={j} className="link mono" href={`https://issues.apache.org/jira/browse/${j}`} target="_blank" rel="noreferrer">{j}</a>)}
                  </span>
                  <span>{n.text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!searchAll && rel && rel.notes.length === 0 && <p className="text-sm text-muted-foreground">The project's post for this release lists no individual changes.</p>}
      </div>
    </div>
  );
}
