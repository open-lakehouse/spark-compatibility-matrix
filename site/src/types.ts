export interface Meta {
  generated: string;
  latest: string;
  versions: string[];
  tags: string[];
  categories: Record<string, { title: string; blurb: string }>;
}

export interface EvidenceRule {
  kind: string;
  pattern: string;
  required: boolean;
  since: string | null;
  in: string[];
  url?: string;
  path?: string;
}

export interface Feature {
  id: string;
  title: string;
  category: string;
  summary: string;
  since: string | null;
  in: string[];
  vendor_only: boolean;
  docs: string | null;
  evidence: EvidenceRule[];
}

export interface Runtime {
  id: string;
  label: string;
  spark?: string;
  spark_base?: string;
  spark_minor?: string | null;
  scala?: string;
  java?: string;
  python?: string;
  released?: string;
  status?: string;
  end_of_support?: string;
  source?: string;
  apache_date?: string | null;
  lag_days?: number;
  note?: string;
  spark_via?: { runtime: string; label: string; quote?: string; source?: string };
}

export interface Claim {
  feature: string;
  applies_to?: string | string[];
  status: string;
  note?: string;
  quote?: string;
  source?: string;
  runtimes: string[];
}

export interface Platform {
  id: string;
  name: string;
  vendor: string;
  kind: string;
  docs_url?: string;
  provider: string;
  retrieved?: string;
  runtimes: Runtime[];
  claims: Claim[];
  open_questions?: string[];
}

export interface MatrixRow {
  levels: string;
  claims: Record<string, number[]>;
  other: number[];
  /** The paired runtime (spark_from) whose claims this row inherits, and for which features. */
  from?: { platform: string; runtime: string };
  inherited?: string[];
  other_from?: number[];
}

export interface MatrixData {
  meta: Meta;
  codes: Record<string, string>;
  features: string[];
  rows: Record<string, Record<string, MatrixRow>>;
}

export interface ReleaseNote {
  version: string;
  section: string;
  subsection: string;
  jira: string[];
  text: string;
}

export interface Release {
  version: string;
  minor: string;
  date: string | null;
  url: string | null;
  intro: string[];
  runs_on: string | null;
  notes: ReleaseNote[];
  tag_url: string;
}

export interface InventoryItem {
  kind: string;
  key: string;
  name: string;
  since: string;
  in: string[];
  removed?: string;
  evidence: { tag: string; path: string; line: number; url: string };
  [extra: string]: unknown;
}

export interface Inventory {
  meta: Meta;
  kinds: string[];
  items: Record<string, InventoryItem[]>;
}

export interface Data {
  features: Feature[];
  meta: Meta;
  platforms: Platform[];
  matrix: MatrixData;
}
