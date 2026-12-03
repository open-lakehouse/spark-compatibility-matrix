import type { Claim, Feature, Platform, Runtime } from "../types";
import { LEVELS, STATUS_BY_NAME, hasIt, markersFor, statusClass, statusOf, type Level } from "../lib/levels";
import { MarkerBadges } from "./Markers";

export interface Selection {
  title: string;
  feature?: Feature;
  platform?: Platform;
  runtime?: Runtime;
  apacheMinor?: string;
  level: Level;
  claims: Claim[];
  via?: string;
}

export function CellDetails({ sel, onClose }: { sel: Selection; onClose: () => void }) {
  const { feature: f, platform: p, runtime: r, level, claims } = sel;
  const status = statusOf(level);
  const statusMeta = STATUS_BY_NAME[status];
  const levelMeta = LEVELS.find((l) => l.level === level)!;
  const isApache = sel.apacheMinor != null;
  const markers = markersFor(level, isApache ? "apache" : "vendor");
  const where = p && r ? `${p.name} · ${r.label}` : `Apache Spark ${sel.apacheMinor}`;
  // Apache is not a vendor, so the vendor-worded level meanings ("the vendor's
  // documentation says…") are wrong in an Apache column. State the source-verified
  // fact instead, branched on the ACTUAL level so a feature with no Apache evidence
  // (a vendor-only row, which reads as Unknown) never claims source-verified support.
  const meaning = isApache ? apacheMeaning(level, sel.apacheMinor!) : levelMeta.meaning;
  return (
    <aside
      role="dialog"
      aria-label="Cell details"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-border bg-card p-5 shadow-2xl md:inset-x-auto md:right-4 md:bottom-4 md:w-[34rem] md:rounded-xl md:border"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{where}</div>
          <h3 className="text-lg font-semibold">{sel.title}</h3>
        </div>
        <button className="btn" onClick={onClose} aria-label="Close">Close</button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`${statusClass(status)} h-6 px-2`}>{statusMeta.short} {statusMeta.label}</span>
        <MarkerBadges markers={markers} />
      </div>
      {/* The precise original reason (vendor-denied vs version-predates, included
          in OSS vs vendor-documented) stays here, below the colour-setting status. */}
      <p className="mt-2 text-sm text-muted-foreground">{meaning}</p>

      {r && (
        <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-muted-foreground">Spark</dt>
          <dd className="mono">{r.spark ?? "not stated"}{r.spark_base && r.spark !== r.spark_base ? ` (Apache ${r.spark_base})` : ""}</dd>
          {r.spark_via && (<><dt className="text-muted-foreground">Via</dt><dd>{r.spark_via.label}{r.spark_via.quote && <span className="block italic text-muted-foreground">"{r.spark_via.quote}"</span>}{r.spark_via.source && <a className="link break-all" href={r.spark_via.source} target="_blank" rel="noreferrer">{shortUrl(r.spark_via.source)}</a>}</dd></>)}
          {r.status && (<><dt className="text-muted-foreground">Status</dt><dd>{r.status}</dd></>)}
          {r.source && (<><dt className="text-muted-foreground">Version source</dt><dd><a className="link break-all" href={r.source} target="_blank" rel="noreferrer">{shortUrl(r.source)}</a></dd></>)}
        </dl>
      )}

      {sel.via && claims.length > 0 && (
        <p className="mt-4 text-sm">
          Inherited from <b>{sel.via}</b>, which this runtime pairs with. A claim documented for this product itself would override it.
        </p>
      )}
      {claims.map((claim, i) => (
        <div key={i} className={`mt-4 rounded-md border-l-4 bg-muted p-3 text-sm ${i === 0 ? "border-primary" : "border-border"}`}>
          <div className="font-medium">Vendor documentation ({claim.status}){claims.length > 1 && i === 0 ? ", the most specific claim, sets the cell" : ""}</div>
          {claim.note && <p className="mt-1">{claim.note}</p>}
          {claim.quote && <blockquote className="mt-2 italic text-muted-foreground">"{claim.quote}"</blockquote>}
          {claim.source && <a className="link mt-2 inline-block break-all" href={claim.source} target="_blank" rel="noreferrer">{shortUrl(claim.source)}</a>}
        </div>
      ))}

      {f && <ApacheEvidence f={f} />}
    </aside>
  );
}

/** The Apache-provenance sub-render: the "In Apache Spark since …" line, the full
 *  evidence list (kind chip + pattern + per-rule since + source link), and the
 *  docs link. Shared by the cell detail and the feature detail so both stay in
 *  step. Renders nothing for a vendor-only capability, which has no OSS lineage. */
export function ApacheEvidence({ f }: { f: Feature }) {
  if (f.vendor_only) return null;
  return (
    <div className="mt-4 text-sm">
      <div className="font-medium">In Apache Spark since {f.since ?? "never"}</div>
      <ul className="mt-1 space-y-1">
        {f.evidence.map((e, i) => (
          <li key={i} className="flex flex-wrap gap-x-2">
            <span className="chip">{e.kind}</span>
            <code className="mono break-all">{e.pattern}</code>
            <span className="text-muted-foreground">since {e.since ?? "n/a"}</span>
            {e.url && <a className="link" href={e.url} target="_blank" rel="noreferrer">source</a>}
          </li>
        ))}
      </ul>
      {f.docs && <a className="link mt-2 inline-block" href={f.docs} target="_blank" rel="noreferrer">Spark documentation</a>}
    </div>
  );
}

// The Apache-column sentence, keyed to the real level so it never overclaims:
// a genuinely-present feature is source-verified, an absent one predates the
// release, and anything with no Apache evidence (vendor-only, Unknown) is called
// out as not part of Apache rather than asserted as supported.
function apacheMeaning(level: Level, minor: string): string {
  if (hasIt(level)) return `Apache Spark ${minor} includes this feature, verified in Spark's source at that release.`;
  if (level === "absent") return `Apache Spark ${minor} does not include this feature; that release line predates it.`;
  return "This is not an Apache Spark feature.";
}

export function shortUrl(u: string): string {
  return u.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
