import { useEffect, useMemo, useState } from "react";
import type { Inventory, InventoryItem } from "../types";
import { loadInventory } from "../lib/data";
import { vcmp } from "../lib/versions";

const KIND_LABELS: Record<string, string> = {
  function: "SQL functions",
  config: "Configs",
  "sql-syntax": "SQL syntax",
  keyword: "SQL keywords",
  connect: "Connect protocol",
  pyspark: "PySpark API",
  "scala-api": "Scala functions",
  "data-source": "Data sources",
  docs: "Docs pages",
  error: "Error conditions",
};

const PAGE = 200;

export function ExploreView() {
  const [inv, setInv] = useState<Inventory | null>(null);
  const [kind, setKind] = useState("function");
  const [q, setQ] = useState("");
  const [since, setSince] = useState("all");
  const [showInternal, setShowInternal] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { loadInventory().then(setInv); }, []);
  useEffect(() => setLimit(PAGE), [kind, q, since, showInternal]);

  const items = useMemo(() => {
    if (!inv) return [];
    const s = q.toLowerCase();
    return (inv.items[kind] ?? [])
      .filter((it) => showInternal || !it.internal)
      .filter((it) => since === "all" || (since === "removed" ? !!it.removed : it.since === since))
      .filter((it) => !s || it.key.toLowerCase().includes(s) || text(it).toLowerCase().includes(s))
      .sort((a, b) => vcmp(b.since, a.since) || a.key.localeCompare(b.key));
  }, [inv, kind, q, since, showInternal]);

  if (!inv) return <p>Loading the inventory of every release…</p>;
  const versions = [...inv.meta.versions].sort((a, b) => vcmp(b, a));
  const first = inv.meta.versions[0];

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Everything below is read out of Apache Spark's git tree at each feature release, {first} to {inv.meta.latest}:
        the generated function list, every public config, the SQL grammar, the Spark Connect protobufs, the PySpark and Scala APIs,
        data source registrations, docs pages and error conditions. <b>Since</b> is the first release that has it ({first} means "{first} or
        earlier"); each row links to the line in the newest release that still has it.
      </p>
      <div className="flex flex-wrap gap-2">
        {inv.kinds.map((k) => (
          <button key={k} className={`btn ${k === kind ? "btn-on" : ""}`} onClick={() => setKind(k)}>
            {KIND_LABELS[k] ?? k} <span className="text-xs text-muted-foreground">{inv.items[k]?.length}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="input w-72" placeholder="Search names and descriptions" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />
        <select className="input" value={since} onChange={(e) => setSince(e.target.value)} aria-label="Since">
          <option value="all">All releases</option>
          {versions.map((v) => <option key={v} value={v}>New in {v}</option>)}
          <option value="removed">Removed since</option>
        </select>
        {kind === "config" && <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={showInternal} onChange={(e) => setShowInternal(e.target.checked)} /> include internal configs</label>}
        <span className="text-sm text-muted-foreground">{items.length} items</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left dark:border-border">
              <th className="p-2">Name</th>
              <th className="p-2">Since</th>
              <th className="p-2">Details</th>
              <th className="p-2">Source</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, limit).map((it) => (
              <tr key={it.key} className="border-b border-border align-top">
                <td className="mono p-2 break-all">{it.name}{it.removed ? <span className="chip ml-1 border-rose-400 text-rose-700">removed in {it.removed}</span> : null}</td>
                <td className="p-2 whitespace-nowrap">{it.since === first ? `≤ ${first}` : it.since}{typeof it.declared === "string" && it.declared !== it.since ? <div className="text-xs text-muted-foreground">{it.kind === "function" ? "class" : "declared"} {it.declared}</div> : null}</td>
                <td className="p-2"><Details it={it} /></td>
                <td className="p-2"><a className="link" href={it.evidence.url} target="_blank" rel="noreferrer">{it.evidence.tag}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > limit && <button className="btn" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, items.length - limit)} more</button>}
    </div>
  );
}

function text(it: InventoryItem): string {
  return [it.usage, it.doc, it.syntax, it.message, it.example, it.group].filter((x) => typeof x === "string").join(" ");
}

function Details({ it }: { it: InventoryItem }) {
  const s = (k: string) => (typeof it[k] === "string" ? (it[k] as string) : "");
  switch (it.kind) {
    case "function":
      return <div>{s("usage") && <div className="whitespace-pre-line">{s("usage")}</div>}<code className="mono text-muted-foreground">{s("example")}</code>{s("group") && <span className="chip ml-2">{s("group").replace("_funcs", "")}</span>}</div>;
    case "config":
      return <div>{s("doc")}<div className="mt-1 flex flex-wrap gap-1 text-xs">{s("area") && <span className="chip">{s("area")}</span>}{s("type") && <span className="chip">{s("type")}</span>}{s("default") && <span className="chip mono">default {s("default")}</span>}{it.static ? <span className="chip">static</span> : null}{it.internal ? <span className="chip">internal</span> : null}</div></div>;
    case "sql-syntax":
      return <div><span className="chip mr-1">{s("rule")}</span><code className="mono">{s("syntax")}</code></div>;
    case "connect":
      return <div><span className="chip mr-1">{s("group")}</span>{s("type") && <code className="mono mr-1">{s("type")}</code>}<span className="text-muted-foreground">{s("doc")}</span></div>;
    case "error":
      return <div>{s("sqlState") && <span className="chip mr-1 mono">{s("sqlState")}</span>}{s("message")}</div>;
    case "docs":
      return <a className="link" href={s("url")} target="_blank" rel="noreferrer">{it.name}</a>;
    case "data-source":
      return <span className="mono">{s("provider")}</span>;
    default:
      return <span className="text-muted-foreground">{s("group")}</span>;
  }
}
