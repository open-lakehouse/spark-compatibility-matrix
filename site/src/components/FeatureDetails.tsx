import type { Data, Feature } from "../types";
import { ApacheEvidence } from "./CellDetails";

/** The richest single-feature surface: opened by clicking a feature name. It
 *  reuses the cell detail's bottom-right sheet pattern, but describes the feature
 *  itself (category, full summary, versions, config keys, evidence) rather than
 *  one platform's cell, so the per-cell detail stays untouched. */
export function FeatureDetails({ data, feature: f, onClose }: { data: Data; feature: Feature; onClose: () => void }) {
  const cat = data.meta.categories[f.category];
  const configKeys = f.evidence.filter((e) => e.kind === "config").map((e) => e.pattern);
  // The *-default features document an on/off-by-default behaviour. Surface the
  // whole stating sentence on its own, uncut, so the default is not buried in the
  // prose and never truncated mid-clause.
  const defaultSentence = f.id.endsWith("-default") ? defaultSentenceOf(f.summary) : null;
  return (
    <aside
      role="dialog"
      aria-label="Feature details"
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-border bg-card p-5 shadow-2xl md:inset-x-auto md:right-4 md:bottom-4 md:w-[34rem] md:rounded-xl md:border"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          {cat && <div className="text-xs uppercase tracking-wide text-muted-foreground">{cat.title}</div>}
          <h3 className="text-lg font-semibold">{f.title}</h3>
        </div>
        <button className="btn" onClick={onClose} aria-label="Close">Close</button>
      </div>

      {cat?.blurb && <p className="mt-1 text-sm text-muted-foreground">{cat.blurb}</p>}

      {f.summary && <p className="mt-3 text-sm">{f.summary}</p>}

      {!f.vendor_only && (
        <p className="mt-3 text-sm">
          In Apache Spark since <b>{f.since ?? "never"}</b>
          {f.in.length > 0 && <>; in {f.in.join(", ")}</>}.
        </p>
      )}

      {defaultSentence && (
        <div className="mt-4 rounded-md border-l-4 border-primary bg-muted p-3 text-sm">
          <div className="font-medium">On/off by default</div>
          <p className="mt-1">{defaultSentence}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            This is the Apache Spark default. A platform may change it; see the platform cell.
          </p>
        </div>
      )}

      {configKeys.length > 0 && (
        <div className="mt-4 text-sm">
          <div className="font-medium">Config</div>
          <ul className="mt-1 space-y-1">
            {configKeys.map((k) => (
              <li key={k}><code className="mono break-all">{k}</code></li>
            ))}
          </ul>
        </div>
      )}

      <ApacheEvidence f={f} />
    </aside>
  );
}

/** The sentence from the summary that states the default, returned whole. Periods
 *  inside config keys (spark.sql.…) and an inline ellipsis (…) are not treated as
 *  sentence boundaries, so the clause is never cut short. Returns null when the
 *  summary states no default. */
function defaultSentenceOf(summary: string): string | null {
  const protectedText = summary.replace(/\.\.\./g, "…");
  // A sentence ends at . ! or ? only when followed by whitespace or end of text.
  const sentences = protectedText.match(/.+?[.!?](?=\s|$)/g) ?? [protectedText];
  const hit = sentences.find((s) => /\bdefault/i.test(s));
  return hit ? hit.replace(/…/g, "...").trim() : null;
}
