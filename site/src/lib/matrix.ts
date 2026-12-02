import type { Claim, Data, Feature, Platform } from "../types";
import { LEVEL_BY_CODE, type Level } from "./levels";

export interface CellInfo {
  level: Level;
  claims: Claim[];
  /** Set when the claims come from the paired runtime, e.g. "Databricks Runtime 19". */
  via?: string;
}

function paired(data: Data, row: { from?: { platform: string; runtime: string } }) {
  if (!row.from) return undefined;
  const p = data.platforms.find((x) => x.id === row.from!.platform);
  const r = p?.runtimes.find((x) => x.id === row.from!.runtime);
  const prow = data.matrix.rows[row.from.platform]?.[row.from.runtime];
  return p && prow ? { p, label: r?.label.replace(/\s*\(.*\)$/, "") ?? row.from.runtime, row: prow } : undefined;
}

export function featureIndex(data: Data): Record<string, number> {
  return Object.fromEntries(data.matrix.features.map((id, i) => [id, i]));
}

export function cellFor(data: Data, idx: Record<string, number>, p: Platform, runtimeId: string, f: Feature): CellInfo {
  const row = data.matrix.rows[p.id]?.[runtimeId];
  if (!row) return { level: "unknown", claims: [] };
  const code = row.levels[idx[f.id]] ?? "?";
  const level = LEVEL_BY_CODE[code]?.level ?? "unknown";
  if (row.inherited?.includes(f.id)) {
    const src = paired(data, row);
    if (src) return { level, claims: (src.row.claims[f.id] ?? []).map((i) => src.p.claims[i]), via: src.label };
  }
  return { level, claims: (row.claims[f.id] ?? []).map((i) => p.claims[i]) };
}

const STATUS_LEVEL: Record<string, Level> = {
  supported: "documented", partial: "partial", preview: "preview", unsupported: "unsupported",
  "disabled-by-default": "off-by-default",
};

/** Vendor-only capabilities (claims filed as other:<id>): one row per id across the shown platforms. */
export function vendorRows(platforms: Platform[]): { id: string; title: string; vendors: string[] }[] {
  const seen = new Map<string, Set<string>>();
  for (const p of platforms) {
    for (const c of p.claims) {
      if (c.feature.startsWith("other:")) {
        if (!seen.has(c.feature)) seen.set(c.feature, new Set());
        seen.get(c.feature)!.add(p.vendor);
      }
    }
  }
  return [...seen.entries()]
    .map(([id, vendors]) => ({ id, title: humanize(id), vendors: [...vendors] }))
    .sort((a, b) => a.vendors[0].localeCompare(b.vendors[0]) || a.title.localeCompare(b.title));
}

export function vendorCell(data: Data, p: Platform, runtimeId: string, id: string): CellInfo {
  const row = data.matrix.rows[p.id]?.[runtimeId];
  const claims = (row?.other ?? []).map((i) => p.claims[i]).filter((c) => c.feature === id);
  let via: string | undefined;
  if (!claims.length && row?.other_from?.length) {
    const src = paired(data, row);
    if (src) {
      claims.push(...row.other_from.map((i) => src.p.claims[i]).filter((c) => c.feature === id));
      if (claims.length) via = src.label;
    }
  }
  if (!claims.length) {
    return { level: p.claims.some((c) => c.feature === id) ? "absent" : "undocumented", claims: [] };
  }
  return { level: STATUS_LEVEL[claims[0].status] ?? "documented", claims, via };
}

export function humanize(id: string): string {
  const t = id.replace(/^other:/, "").replace(/-/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1)
    .replace(/\buc\b/g, "Unity Catalog").replace(/\bdbconnect\b/g, "Databricks Connect")
    .replace(/\bemr\b/g, "EMR").replace(/\boss\b/g, "OSS").replace(/\bjvm\b/g, "JVM").replace(/\brdd\b/g, "RDD");
}

/** Apache Spark itself as a column: a feature is there when the release line has it. */
export function apacheLevel(f: Feature, minorVersion: string): Level {
  if (f.vendor_only) return "undocumented";
  return f.in.some((v) => v.startsWith(minorVersion + ".")) ? "documented" : "absent";
}

export function matchesSearch(f: Feature, q: string): boolean {
  if (!q) return true;
  const s = q.toLowerCase();
  return f.title.toLowerCase().includes(s) || f.summary.toLowerCase().includes(s) || f.id.includes(s);
}
