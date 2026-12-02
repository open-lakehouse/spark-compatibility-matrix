// How a cell gets its level. Order matters: it is the legend order, strongest evidence first.
export type Level =
  | "documented"
  | "ahead"
  | "inherited"
  | "partial"
  | "preview"
  | "off-by-default"
  | "unsupported"
  | "absent"
  | "undocumented"
  | "unknown";

export const LEVELS: { level: Level; code: string; label: string; short: string; meaning: string }[] = [
  { level: "documented", code: "D", label: "Documented", short: "✓",
    meaning: "The vendor's documentation says the feature is supported on this runtime. Click for the quote." },
  { level: "ahead", code: "A", label: "Ahead of Apache", short: "✓+",
    meaning: "The vendor documents the feature on a runtime whose Apache Spark base does not have it yet (a backport or vendor build)." },
  { level: "inherited", code: "I", label: "Included in OSS", short: "✓",
    meaning: "The runtime's Apache Spark version contains the feature (verified in Spark's source at that release). The vendor's docs say nothing either way." },
  { level: "partial", code: "P", label: "Partial", short: "~",
    meaning: "The vendor documents limits: some APIs, languages or sources only." },
  { level: "preview", code: "V", label: "Preview", short: "β",
    meaning: "Documented as preview, beta or experimental on this runtime." },
  { level: "off-by-default", code: "O", label: "Off by default", short: "○",
    meaning: "Available, but the vendor turns it off by default (for example ANSI mode)." },
  { level: "unsupported", code: "U", label: "Unsupported", short: "✗",
    meaning: "The vendor documents that the feature is not supported or not available here." },
  { level: "absent", code: "-", label: "Not in this Spark", short: "·",
    meaning: "The runtime's Apache Spark version predates the feature, and the vendor documents no backport." },
  { level: "undocumented", code: "N", label: "Not documented", short: "",
    meaning: "A platform capability (table format, engine) that the vendor's docs do not mention for this runtime." },
  { level: "unknown", code: "?", label: "Unknown", short: "?",
    meaning: "The vendor does not state which Spark version this runtime is based on, and documents nothing about the feature." },
];

export const LEVEL_BY_CODE: Record<string, (typeof LEVELS)[number]> = Object.fromEntries(
  LEVELS.map((l) => [l.code, l]),
);

export function levelClass(level: Level): string {
  return `lvl lvl-${level}`;
}

/** A level counts as "has it" for summary counts and sorting. */
export function hasIt(level: Level): boolean {
  return level === "documented" || level === "ahead" || level === "inherited" || level === "partial" ||
    level === "preview" || level === "off-by-default";
}

// A cell carries exactly one Status, and that is the only thing that colours it.
// Everything else the old levels encoded (where support comes from, whether it is
// experimental or off by default) moves to independent Markers, so the colour is
// never ambiguous.
export type Status = "available" | "partial" | "unavailable" | "unknown";

export const STATUSES: { status: Status; label: string; short: string; meaning: string }[] = [
  { status: "available", label: "Available", short: "✓",
    meaning: "The feature is supported on this runtime, whether the vendor documents it or its Apache Spark base includes it." },
  { status: "partial", label: "Partial", short: "~",
    meaning: "Supported with documented limits: some APIs, languages or sources only, or turned off by default." },
  { status: "unavailable", label: "Not available", short: "✗",
    meaning: "Not supported here. The cell's detail says whether the vendor documents it as unsupported or the runtime's Spark version predates it." },
  { status: "unknown", label: "Unknown", short: "?",
    meaning: "The vendor documents nothing either way, and the runtime's Spark version is not stated." },
];

export const STATUS_BY_NAME: Record<Status, (typeof STATUSES)[number]> = Object.fromEntries(
  STATUSES.map((s) => [s.status, s]),
) as Record<Status, (typeof STATUSES)[number]>;

// The only mapping from the underlying per-cell level to the colour axis. Each
// level lands in exactly one status, so there is no precedence tie-break.
const STATUS_OF: Record<Level, Status> = {
  documented: "available",
  ahead: "available",
  inherited: "available",
  preview: "available",
  partial: "partial",
  "off-by-default": "partial",
  unsupported: "unavailable",
  absent: "unavailable",
  undocumented: "unknown",
  unknown: "unknown",
};

export function statusOf(level: Level): Status {
  return STATUS_OF[level];
}

export function statusClass(status: Status): string {
  return `lvl lvl-${status}`;
}

// Markers are independent annotations shown as a small badge on the cell and in
// the detail. They never set the colour.
export type MarkerKind = "provenance" | "caveat";

export interface Marker {
  id: string;
  label: string;
  badge: string;
  kind: MarkerKind;
  meaning: string;
}

export const MARKERS: Marker[] = [
  { id: "in-oss", label: "Included in OSS", badge: "OSS", kind: "provenance",
    meaning: "The runtime's Apache Spark version contains the feature (verified in Spark's source at that release). The vendor's docs say nothing either way." },
  { id: "vendor-documented", label: "Vendor-documented", badge: "DOC", kind: "provenance",
    meaning: "The vendor's documentation states that the feature is supported on this runtime." },
  { id: "ahead", label: "Ahead", badge: "AHD", kind: "provenance",
    meaning: "The vendor documents the feature on a runtime whose Apache Spark base does not have it yet (a backport or vendor build)." },
  { id: "experimental", label: "Experimental", badge: "EXP", kind: "caveat",
    meaning: "Documented as experimental, preview or beta on this runtime." },
  { id: "off-by-default", label: "Off by default", badge: "OFF", kind: "caveat",
    meaning: "Available, but the vendor turns it off by default (for example ANSI mode)." },
];

export const MARKER_BY_ID: Record<string, Marker> = Object.fromEntries(
  MARKERS.map((m) => [m.id, m]),
);

// Provenance and caveat are two independent axes. A cell may carry one of each
// at once, both as neutral badges. All of it still shows in the cell's
// click-through detail, which is left untouched.
export type ColumnKind = "apache" | "vendor";

// Provenance is derived WITH column context, not from the bare level. The Apache
// section is OSS by definition, so its cells never carry a vendor-documented
// badge; they carry no provenance badge at all, since the column header already
// says Apache. In a vendor column the provenance says on whose authority the
// cell gets its status: inherited from the OSS base it tracks, the vendor's own
// documentation, or ahead of Apache.
export function provenanceOf(level: Level, column: ColumnKind): Marker | null {
  if (column === "apache") return null;
  switch (level) {
    case "inherited":
      return MARKER_BY_ID["in-oss"];
    case "ahead":
      return MARKER_BY_ID["ahead"];
    case "documented":
    case "partial":
    case "preview":
    case "off-by-default":
    case "unsupported":
      return MARKER_BY_ID["vendor-documented"];
    default:
      return null; // absent, undocumented, unknown carry no provenance
  }
}

// Caveat is independent of provenance and attaches regardless of it.
export function caveatOf(level: Level): Marker | null {
  if (level === "preview") return MARKER_BY_ID["experimental"];
  if (level === "off-by-default") return MARKER_BY_ID["off-by-default"];
  return null;
}

// Up to one provenance marker plus up to one caveat marker, provenance first.
export function markersFor(level: Level, column: ColumnKind): Marker[] {
  const out: Marker[] = [];
  const p = provenanceOf(level, column);
  if (p) out.push(p);
  const c = caveatOf(level);
  if (c) out.push(c);
  return out;
}
