import { describe, expect, it } from "vitest";
import { LEVELS, LEVEL_BY_CODE, MARKERS, hasIt, markersFor, statusOf } from "./levels";
import { bestSparkBase, compareByCurrency, defaultRuntime, minor, vcmp } from "./versions";
import { apacheLevel } from "./matrix";
import type { Feature, Platform } from "../types";

describe("levels", () => {
  it("every level has a unique code", () => {
    expect(new Set(LEVELS.map((l) => l.code)).size).toBe(LEVELS.length);
    expect(LEVEL_BY_CODE["I"].level).toBe("inherited");
  });
  it("has no 'ahead of Apache' level or marker", () => {
    expect(LEVELS.some((l) => l.code === "A")).toBe(false);
    expect(LEVELS.some((l) => (l.level as string) === "ahead")).toBe(false);
    expect(LEVEL_BY_CODE["A"]).toBeUndefined();
    expect(MARKERS.some((m) => m.id === "ahead")).toBe(false);
  });
  it("counts partial support as having the feature, absent as not", () => {
    expect(hasIt("partial")).toBe(true);
    expect(hasIt("absent")).toBe(false);
    expect(hasIt("unsupported")).toBe(false);
  });
});

describe("status model", () => {
  it("maps every level into exactly one of the four statuses", () => {
    expect(statusOf("documented")).toBe("available");
    expect(statusOf("inherited")).toBe("available");
    expect(statusOf("preview")).toBe("available");
    expect(statusOf("partial")).toBe("partial");
    expect(statusOf("off-by-default")).toBe("partial");
    expect(statusOf("unsupported")).toBe("unavailable");
    expect(statusOf("absent")).toBe("unavailable");
    expect(statusOf("undocumented")).toBe("unknown");
    expect(statusOf("unknown")).toBe("unknown");
  });
  it("derives provenance with column context and keeps caveat independent", () => {
    // Apache columns are OSS by definition: never a vendor-documented badge.
    expect(markersFor("documented", "apache")).toEqual([]);
    expect(markersFor("absent", "apache")).toEqual([]);
    // Vendor provenance is derived by how the cell gets its status.
    expect(markersFor("inherited", "vendor").map((m) => m.id)).toEqual(["in-oss"]);
    expect(markersFor("documented", "vendor").map((m) => m.id)).toEqual(["vendor-documented"]);
    expect(markersFor("partial", "vendor").map((m) => m.id)).toEqual(["vendor-documented"]);
    expect(markersFor("unsupported", "vendor").map((m) => m.id)).toEqual(["vendor-documented"]);
    // A caveat attaches alongside provenance, not instead of it.
    expect(markersFor("preview", "vendor").map((m) => m.id)).toEqual(["vendor-documented", "experimental"]);
    expect(markersFor("off-by-default", "vendor").map((m) => m.id)).toEqual(["vendor-documented", "off-by-default"]);
    // Absent / unknown carry no provenance.
    expect(markersFor("absent", "vendor")).toEqual([]);
    expect(markersFor("unknown", "vendor")).toEqual([]);
  });
});

describe("version currency ordering", () => {
  const platform = (id: string, vendor: string, name: string, bases: (string | null)[]): Platform =>
    ({ id, vendor, name, runtimes: bases.map((b, i) => ({ id: `${id}-${i}`, label: `${id} ${i}`, spark_base: b ?? undefined })) }) as unknown as Platform;

  it("takes the newest base across a platform's runtimes", () => {
    expect(bestSparkBase(platform("p", "V", "P", ["3.5.0", "4.1.3", "4.0.2"]))).toBe("4.1.3");
    expect(bestSparkBase(platform("p", "V", "P", []))).toBeNull();
  });

  it("orders most-current first, no-version last, tie-break by vendor then name", () => {
    const dbx = platform("dbx", "Databricks", "Runtime", ["4.3.0"]);
    const gcp = platform("gcp", "Google Cloud", "Managed Spark", ["4.2.0"]);
    const aws = platform("aws", "AWS", "EMR", ["4.1.3"]);
    const sf = platform("sf", "Snowflake", "Snowpark", ["3.5.3"]);
    const none = platform("none", "Databricks", "SQL warehouse", []);
    const order = [sf, none, gcp, dbx, aws].sort(compareByCurrency).map((p) => p.id);
    expect(order).toEqual(["dbx", "gcp", "aws", "sf", "none"]);
  });

  it("breaks an exact-version tie alphabetically by vendor then platform", () => {
    const a = platform("a", "Zeta", "A", ["4.1.0"]);
    const b = platform("b", "Alpha", "B", ["4.1.0"]);
    const c = platform("c", "Alpha", "A", ["4.1.0"]);
    expect([a, b, c].sort(compareByCurrency).map((p) => p.id)).toEqual(["c", "b", "a"]);
  });
});

describe("versions", () => {
  it("compares numerically, ignoring vendor suffixes", () => {
    expect(vcmp("4.10.0", "4.9.1")).toBeGreaterThan(0);
    expect(vcmp("3.5.6-amzn-0", "3.5.6")).toBeGreaterThan(-1);
    expect(minor("4.1.3")).toBe("4.1");
  });
  it("defaults to the newest current runtime with a known Spark base", () => {
    const p = {
      runtimes: [
        { id: "preview", label: "p", spark_base: "4.3.0", status: "preview" },
        { id: "new", label: "n", spark_base: "4.1.1", status: "current" },
        { id: "old", label: "o", spark_base: "3.5.0", status: "supported" },
      ],
    } as unknown as Platform;
    expect(defaultRuntime(p)?.id).toBe("new");
  });
});

describe("apache column", () => {
  it("marks a feature present in a minor when any release of that line has it", () => {
    const f = { in: ["4.1.0", "4.2.0"], vendor_only: false } as unknown as Feature;
    expect(apacheLevel(f, "4.1")).toBe("documented");
    expect(apacheLevel(f, "4.0")).toBe("absent");
  });
});
