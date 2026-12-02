import type { Platform, Runtime } from "../types";

export function vparts(v: string | undefined | null): number[] {
  if (!v) return [];
  return v.split(/[.-]/).map((x) => parseInt(x, 10)).filter((n) => !Number.isNaN(n));
}

export function vcmp(a: string | undefined | null, b: string | undefined | null): number {
  const pa = vparts(a);
  const pb = vparts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export function minor(v: string | undefined | null): string {
  return vparts(v).slice(0, 2).join(".");
}

const ACTIVE = new Set(["current", "supported"]);

/** The runtime a platform column shows by default: the newest generally available one with a known Spark base. */
export function defaultRuntime(p: Platform): Runtime | undefined {
  const known = p.runtimes.filter((r) => r.spark_base);
  const active = known.filter((r) => ACTIVE.has(r.status ?? "supported"));
  const pool = active.length ? active : known.length ? known : p.runtimes;
  return [...pool].sort((a, b) => vcmp(b.spark_base, a.spark_base))[0];
}

/** The newest runtime a platform offers in any status except EOL, preview included. */
export function newestRuntime(p: Platform): Runtime | undefined {
  const pool = p.runtimes.filter((r) => r.spark_base && r.status !== "eol");
  return [...pool].sort((a, b) => vcmp(b.spark_base, a.spark_base))[0];
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

/** A platform's best (newest) Apache Spark base across its runtimes, or null when
 *  no runtime states a Spark version. This is the version-currency sort key. */
export function bestSparkBase(p: Platform): string | null {
  const bases = p.runtimes.map((r) => r.spark_base).filter((b): b is string => Boolean(b));
  if (!bases.length) return null;
  return [...bases].sort((a, b) => vcmp(b, a))[0];
}

/** Order platforms by version currency: the most-current best Spark base first,
 *  the most-trailing last, platforms with no stated version after those. Ties
 *  break alphabetically by vendor then platform name. The metric is derived from
 *  the data, not a hardcoded vendor list. */
export function compareByCurrency(a: Platform, b: Platform): number {
  const ba = bestSparkBase(a);
  const bb = bestSparkBase(b);
  if (ba && bb) {
    const d = vcmp(bb, ba);
    if (d) return d;
  } else if (ba && !bb) {
    return -1;
  } else if (!ba && bb) {
    return 1;
  }
  return a.vendor.localeCompare(b.vendor) || a.name.localeCompare(b.name);
}
