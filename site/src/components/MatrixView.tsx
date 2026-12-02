import { Fragment, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Data, Feature, Platform, Runtime } from "../types";
import { STATUS_BY_NAME, hasIt, markersFor, statusClass, statusOf, type ColumnKind, type Level } from "../lib/levels";
import { apacheLevel, cellFor, featureIndex, matchesSearch, vendorCell, vendorRows, type CellInfo } from "../lib/matrix";
import { compareByCurrency, defaultRuntime, minor, vcmp } from "../lib/versions";
import { CellDetails, type Selection } from "./CellDetails";
import { FeatureDetails } from "./FeatureDetails";
import { Legend } from "./Legend";
import { MarkerBadges } from "./Markers";

// Three-line "sandwich" icon for the sidebar toggle.
function HamburgerIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <line x1="2.5" y1="4" x2="13.5" y2="4" />
      <line x1="2.5" y1="8" x2="13.5" y2="8" />
      <line x1="2.5" y1="12" x2="13.5" y2="12" />
    </svg>
  );
}

// A small right-pointing chevron that rotates down when its section is open.
function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 3 11 8 6 13" />
    </svg>
  );
}

// A concise runtime identifier for inline use (chips, column header): the label
// up to the first comma, with any trailing parenthetical dropped. The full,
// verbose label stays available in the panel's dropdown options.
const shortRuntime = (r?: Runtime) =>
  r ? r.label.replace(/\s*\(.*\)$/, "").split(",")[0].trim() : "No runtime";

// The runtime's full label for the rail: the trailing parenthetical dropped, the
// Spark base appended. It wraps in the rail rather than being clipped, so the
// whole value stays readable.
const runtimeText = (r?: Runtime) =>
  r ? `${r.label.replace(/\s*\(.*\)$/, "")}${r.spark_base ? `, Spark ${r.spark_base}` : ""}` : "No runtime";

interface Tip {
  x: number;
  y: number;
  /** When true the card is anchored by its bottom edge (y) and grows upward, so a
   *  row near the viewport bottom does not push the card off-screen. */
  above?: boolean;
  heading: string;
  category?: string;
  text?: string;
  configTeaser?: string;
  links: { label: string; href: string }[];
}

export function MatrixView({ data }: { data: Data }) {
  const idx = useMemo(() => featureIndex(data), [data]);
  const withRuntimes = useMemo(
    () => data.platforms.filter((p) => p.runtimes.some((r) => r.spark_base) || p.runtimes.length),
    [data],
  );

  // Every platform offered in the picker, ordered by version currency: the
  // platform whose newest runtime tracks Apache Spark closest comes first, the
  // most-trailing last. Apache is the base and is shown as its own columns, not
  // in this picker.
  const pickerPlatforms = useMemo(
    () => [...withRuntimes].sort(compareByCurrency),
    [withRuntimes],
  );

  // The left rail groups platforms under a vendor heading. Vendors appear in the
  // order their most-current platform does, and platforms within a vendor keep
  // the same version-currency order, so the rail mirrors the column ordering.
  const platformsByVendor = useMemo(() => {
    const groups: { vendor: string; items: Platform[] }[] = [];
    for (const p of pickerPlatforms) {
      const g = groups.find((x) => x.vendor === p.vendor);
      if (g) g.items.push(p);
      else groups.push({ vendor: p.vendor, items: [p] });
    }
    return groups;
  }, [pickerPlatforms]);

  // The matrix opens with Apache columns plus a few managed platforms so a
  // first-time visitor sees a useful comparison immediately. Readers can add,
  // remove, or clear any platform. `selected` holds platform ids; column order
  // follows the version-currency sort, so these show after the Apache columns in
  // currency order, not the order listed here. Only ids present in the data are
  // kept, so a data change that drops one does not leave a dangling selection.
  const defaultSelected = useMemo(() => {
    const wanted = ["databricks-connect", "aws-emr-ec2", "azure-fabric-spark"];
    return wanted.filter((id) => withRuntimes.some((p) => p.id === id));
  }, [withRuntimes]);
  const [selected, setSelected] = useState<string[]>(defaultSelected);
  // The picker is a persistent left filter rail: open by default so adding
  // platforms to compare is visible immediately, collapsible to reclaim width.
  const [pickerOpen, setPickerOpen] = useState(true);
  // Capability filter: a multi-select set of category ids. It starts with every
  // category checked (the full view); deselecting narrows. A feature shows when
  // its category is still in the set, so clearing everything shows nothing.
  const [catFilter, setCatFilter] = useState<string[]>(() => Object.keys(data.meta.categories));
  const toggleCat = (id: string) =>
    setCatFilter((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const [q, setQ] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  // Which Apache Spark release lines show as columns, held as minor strings
  // (e.g. "4.3"). Defaults to every line the data carries, so the starting view
  // matches the previous always-on Apache columns; the Open Source rail section
  // toggles individual versions.
  const [apacheSel, setApacheSel] = useState<string[]>(() => {
    const ms = [...new Set(data.meta.versions.map(minor))].sort((a, b) => vcmp(b, a));
    return ms.slice(0, 5);
  });
  const toggleApache = (m: string) =>
    setApacheSel((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]));
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Selection | null>(null);
  const [featSel, setFeatSel] = useState<Feature | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const tipTimer = useRef<number | undefined>(undefined);
  // Rail accordions. Vendor groups and the capabilities section each default to
  // expanded; a vendor id present and true in `vendorClosed` is collapsed.
  const [vendorClosed, setVendorClosed] = useState<Record<string, boolean>>({});
  const [capsOpen, setCapsOpen] = useState(true);
  const [osOpen, setOsOpen] = useState(true);
  const [platformOpen, setPlatformOpen] = useState(true);
  const toggleVendor = (v: string) => setVendorClosed((m) => ({ ...m, [v]: !m[v] }));

  // Opening either detail sheet closes the other, so the two bottom-right panels
  // never stack on top of one another.
  const openCell = (s: Selection) => { setFeatSel(null); setSel(s); };
  const openFeature = (f: Feature) => { setSel(null); setFeatSel(f); };

  const keepTip = () => window.clearTimeout(tipTimer.current);
  const dropTip = () => {
    keepTip();
    tipTimer.current = window.setTimeout(() => setTip(null), 180);
  };

  // The hover card is positioned in viewport coordinates, so any scroll closes it.
  useEffect(() => {
    const close = () => setTip(null);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, []);

  const apacheMinors = useMemo(() => {
    const ms = [...new Set(data.meta.versions.map(minor))].sort((a, b) => vcmp(b, a));
    return ms.slice(0, 5);
  }, [data]);
  // The Apache release lines actually shown, in column order (most-current first).
  const shownApache = apacheMinors.filter((m) => apacheSel.includes(m));

  const runtimeOf = (p: Platform) => p.runtimes.find((r) => r.id === picked[p.id]) ?? defaultRuntime(p);

  // Selected columns in version-currency order (most-current first).
  const cols = selected
    .map((id) => withRuntimes.find((p) => p.id === id))
    .filter((p): p is Platform => Boolean(p))
    .sort(compareByCurrency);
  const vendor = vendorRows(cols).filter((v) => matchesVendor(v.title, q));

  const cats = Object.entries(data.meta.categories);
  const allCatsOn = catFilter.length === cats.length;
  // Feature count per capability (over the full catalogue, independent of the
  // current search), shown Sephora-style beside each filter option.
  const catCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of data.features) counts[f.category] = (counts[f.category] ?? 0) + 1;
    return counts;
  }, [data]);
  const features = data.features.filter((f) => catFilter.includes(f.category) && matchesSearch(f, q));

  const cells = (f: Feature) =>
    cols.map((p) => {
      const r = runtimeOf(p);
      return r ? cellFor(data, idx, p, r.id, f) : ({ level: "unknown", claims: [] } as CellInfo);
    });

  // With fewer than two comparison columns there is nothing to differ against, so
  // the filter must not hide every row: ignore it until it can apply.
  const visible = features.filter((f) => {
    if (!onlyDiff || cols.length < 2) return true;
    const got = cells(f).map((c) => hasIt(c.level));
    return got.some(Boolean) && got.some((x) => !x);
  });

  const addPlatform = (id: string) => setSelected((s) => (s.includes(id) ? s : [...s, id]));
  const removePlatform = (id: string) => setSelected((s) => s.filter((x) => x !== id));
  const setRuntime = (pid: string, rid: string) => setPicked((prev) => ({ ...prev, [pid]: rid }));

  const canDiff = cols.length >= 2;
  const colSpan = 1 + shownApache.length + cols.length;

  // Reset the "only rows that differ" toggle when it can no longer apply (for
  // example after removing platforms back to Apache-only), so the control state
  // matches its disabled appearance and all features show.
  useEffect(() => {
    if (onlyDiff && !canDiff) setOnlyDiff(false);
  }, [onlyDiff, canDiff]);

  // One delegated hover handler for the feature-name cards.
  const onTableOver = (e: MouseEvent<HTMLTableElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("th[data-feat]");
    if (!el) return dropTip();
    keepTip();
    const f = data.features.find((x) => x.id === el.dataset.feat);
    if (!f) return;
    const box = el.getBoundingClientRect();
    const configKeys = f.evidence.filter((e) => e.kind === "config").map((e) => e.pattern);
    const configTeaser = configKeys.length
      ? `${configKeys[0]}${configKeys.length > 1 ? ` +${configKeys.length - 1} more` : ""}`
      : undefined;
    // Quick links straight from the hover card, so docs and source are one click
    // away without first opening the detail sheet.
    const links: Tip["links"] = [];
    if (f.docs) links.push({ label: "Spark documentation", href: f.docs });
    const ev = f.evidence.find((x) => x.url);
    if (ev?.url) links.push({ label: "Apache source", href: ev.url });
    // Flip the card above the row when there is not enough room below it, so a
    // near-bottom feature's card stays fully on-screen.
    const above = window.innerHeight - box.bottom < 300;
    setTip({
      x: Math.min(box.left, window.innerWidth - 336),
      y: above ? box.top - 6 : box.bottom + 6,
      above,
      heading: f.title,
      // A lighter teaser: the fuller surface is the click-through feature detail.
      category: data.meta.categories[f.category]?.title,
      text: f.summary,
      configTeaser,
      links,
    });
  };

  // Clicking a feature name opens the feature detail. Delegated from the table so
  // the per-row header does not need its own handler wiring. Vendor-addition rows
  // have no catalog Feature, so a lightweight synthetic one is built for them.
  const onTableClick = (e: MouseEvent<HTMLTableElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-feat-open]");
    if (el) {
      const f = data.features.find((x) => x.id === el.dataset.featOpen);
      if (f) openFeature(f);
      return;
    }
    const vel = (e.target as HTMLElement).closest<HTMLElement>("[data-vadd]");
    if (vel) {
      const v = vendor.find((x) => x.id === vel.dataset.vadd);
      if (v) openFeature(vendorAdditionFeature(v));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn inline-flex items-center gap-1.5 ${pickerOpen ? "btn-on" : ""}`}
          onClick={() => setPickerOpen((o) => !o)}
          aria-expanded={pickerOpen}
          aria-controls="platform-picker"
          aria-label={pickerOpen ? "Hide filters" : "Show filters"}
          title={pickerOpen ? "Hide filters" : "Show filters"}
        >
          <HamburgerIcon />
          {cols.length > 0 && <span className="text-xs font-semibold">{cols.length}</span>}
        </button>
        <input className="input w-56" placeholder="Search features" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search features" />
        <label className={`flex items-center gap-1 text-sm ${canDiff ? "" : "opacity-50"}`}>
          <input type="checkbox" checked={onlyDiff && canDiff} disabled={!canDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Only rows that differ
        </label>
      </div>

      {cols.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Showing Apache Spark releases only. Open the <span className="font-medium text-foreground">filters</span> sidebar to add a managed Spark service and choose its runtime.
        </p>
      )}
      <Legend compact />

      {/* Two-column layout: a persistent left filter rail grouped by vendor, and
          the matrix to its right. The rail is sticky so it stays in view as the
          matrix scrolls, and collapsible to give the matrix the full width. */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        {!pickerOpen && (
          // A hamburger stays at the top-left of the matrix area so the rail can be
          // reopened once collapsed.
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="Show filters"
            aria-expanded={false}
            aria-controls="platform-picker"
            title="Show filters"
            className="btn inline-flex h-8 w-8 shrink-0 items-center justify-center self-start p-0 md:sticky md:top-4"
          >
            <HamburgerIcon />
          </button>
        )}
        {pickerOpen && (
          <aside
            id="platform-picker"
            aria-label="Filters"
            className="w-full shrink-0 self-start rounded-lg border border-border bg-card shadow-sm md:sticky md:top-4 md:max-h-[calc(100vh-2rem)] md:w-72 md:overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border p-3">
              <h2 className="text-sm font-semibold">Filters</h2>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Hide filters"
                aria-expanded
                aria-controls="platform-picker"
                title="Hide filters"
                className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <HamburgerIcon />
              </button>
            </div>

            {/* Capabilities: a multi-select filter, each option carrying its
                feature count. Ticking several ORs them; none ticked means no
                filter. Collapsible, like a faceted-search filter group. */}
            <div className="border-b border-border p-3">
              <button
                type="button"
                onClick={() => setCapsOpen((o) => !o)}
                aria-expanded={capsOpen}
                className="flex w-full items-center gap-1.5 text-left text-sm font-semibold"
              >
                <Chevron open={capsOpen} />
                Capabilities
                {!allCatsOn && <span className="text-xs font-normal text-muted-foreground">({catFilter.length})</span>}
              </button>
              {capsOpen && (
                <>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{allCatsOn ? "All capabilities" : catFilter.length === 0 ? "None selected" : `${catFilter.length} of ${cats.length} selected`}</span>
                    <span className="flex gap-2">
                      {!allCatsOn && (
                        <button type="button" onClick={() => setCatFilter(cats.map(([id]) => id))} className="link">All</button>
                      )}
                      {catFilter.length > 0 && (
                        <button type="button" onClick={() => setCatFilter([])} className="link">Clear</button>
                      )}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {cats.map(([id, c]) => (
                      <li key={id}>
                        <label className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2">
                            <input type="checkbox" checked={catFilter.includes(id)} onChange={() => toggleCat(id)} />
                            <span>{c.title}</span>
                          </span>
                          <span className="text-xs text-muted-foreground">({catCounts[id] ?? 0})</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Open Source: one checkbox per Apache Spark release line. All are
                checked by default, matching the previous always-on Apache
                columns, and any can be unchecked to focus on a single line. */}
            <div className="border-b border-border p-3">
              <button
                type="button"
                onClick={() => setOsOpen((o) => !o)}
                aria-expanded={osOpen}
                className="flex w-full items-center gap-1.5 text-left text-sm font-semibold"
              >
                <Chevron open={osOpen} />
                Open Source
                {apacheSel.length < apacheMinors.length && <span className="text-xs font-normal text-muted-foreground">({apacheSel.length})</span>}
              </button>
              {osOpen && (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">Apache Spark release lines shown as columns.</p>
                  <ul className="mt-2 space-y-1">
                    {apacheMinors.map((m) => (
                      <li key={m}>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={apacheSel.includes(m)} onChange={() => toggleApache(m)} />
                          <span>Apache Spark {m}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="p-3">
              <button
                type="button"
                onClick={() => setPlatformOpen((o) => !o)}
                aria-expanded={platformOpen}
                className="flex w-full items-center gap-1.5 text-left text-sm font-semibold"
              >
                <Chevron open={platformOpen} />
                Platform
                {cols.length > 0 && <span className="text-xs font-normal text-muted-foreground">({cols.length})</span>}
              </button>
              {platformOpen && (
                <>
              <p className="mb-3 mt-1 text-xs text-muted-foreground">Pick the managed Spark services to show beside Apache Spark, and each one's runtime. Listed by how current their newest Spark version is.</p>
              <div className="space-y-3">
              {platformsByVendor.map((group) => {
                const vOpen = !vendorClosed[group.vendor];
                return (
                <div key={group.vendor}>
                  <button
                    type="button"
                    onClick={() => toggleVendor(group.vendor)}
                    aria-expanded={vOpen}
                    className="mb-1.5 flex w-full items-center gap-1.5 text-left text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                  >
                    <Chevron open={vOpen} />
                    {group.vendor}
                  </button>
                  {vOpen && (
                  <ul className="space-y-2.5">
                    {group.items.map((p) => {
                      const on = selected.includes(p.id);
                      const r = runtimeOf(p);
                      return (
                        <li key={p.id} className="flex flex-col gap-1">
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => (on ? removePlatform(p.id) : addPlatform(p.id))}
                            />
                            <span className="font-medium text-foreground">{p.name}</span>
                          </label>
                          {p.runtimes.length > 1 ? (
                            // Runtime control, subordinate to the platform name: a
                            // smaller font, and a transparent native select overlaid
                            // on a wrapping label so the full value shows without the
                            // closed control clipping it.
                            <div className="relative ml-6 rounded border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
                              <span className="block whitespace-normal py-1 pl-1.5 pr-5 text-[0.7rem] font-normal leading-snug text-muted-foreground">
                                {runtimeText(r)}{r?.status === "eol" ? " (EOL)" : ""}
                              </span>
                              <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 text-[0.6rem] text-muted-foreground">▾</span>
                              <select
                                id={`picker-rt-${p.id}`}
                                className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                                value={r?.id}
                                onChange={(e) => setRuntime(p.id, e.target.value)}
                                aria-label={`${p.name} runtime`}
                              >
                                {p.runtimes.map((rt) => (
                                  <option key={rt.id} value={rt.id}>
                                    {rt.label}{rt.spark_base ? `, Spark ${rt.spark_base}` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span className="ml-6 block whitespace-normal text-[0.7rem] font-normal leading-snug text-muted-foreground">
                              {runtimeText(r)}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  )}
                </div>
                );
              })}
              </div>
                </>
              )}
            </div>
          </aside>
        )}

        {/* The matrix scrolls horizontally within this box so the left rail stays
            put. The table takes its natural width (w-max) and each platform column
            keeps a readable minimum, so added columns extend the matrix to the
            right and expose a horizontal scrollbar instead of compressing. The box
            is also the vertical scroll surface, which keeps the header row and the
            feature column sticky (to the box) whether the rail is open or collapsed. */}
        <div className="min-w-0 flex-1 overflow-auto overscroll-x-contain max-h-[calc(100vh-1rem)]">
      <table className="w-max border-separate border-spacing-0 text-sm" onMouseOver={onTableOver} onMouseLeave={dropTip} onClick={onTableClick}>
        <thead className="sticky top-0 z-20 bg-muted">
          <tr>
            <th className="sticky left-0 z-30 min-w-[17rem] border-b border-border bg-muted p-2 text-left align-bottom">
              Feature <span className="font-normal text-muted-foreground">({visible.length + vendor.length})</span>
            </th>
            {shownApache.map((m) => (
              <th key={m} className="w-14 border-b border-border p-1.5 align-bottom">
                <div className="text-[0.6rem] font-semibold uppercase tracking-wide text-primary">Apache</div>
                <div className="text-sm font-semibold leading-tight text-foreground">{m}</div>
              </th>
            ))}
            {cols.map((p) => {
              const r = runtimeOf(p);
              return (
                <th key={p.id} scope="col" className="w-48 min-w-[12rem] border-b border-l border-border px-1.5 py-1 align-top">
                  {/* A flat, low-profile header: no card fill or border (the
                      column's left border already separates it), tight spacing,
                      with the remove control pinned consistently to the top-right. */}
                  <div className="relative flex flex-col pr-4 text-left">
                    <button
                      type="button"
                      onClick={() => removePlatform(p.id)}
                      aria-label={`Remove ${p.name}`}
                      title={`Remove ${p.name}`}
                      className="absolute -right-0.5 top-0 inline-flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                        <line x1="4" y1="4" x2="12" y2="12" />
                        <line x1="12" y1="4" x2="4" y2="12" />
                      </svg>
                    </button>
                    {/* Type hierarchy: vendor (small, muted, uppercase) sits above
                        the platform name (the dominant label), then the runtime and
                        a de-emphasised Spark base. */}
                    <div className="text-[0.55rem] font-semibold uppercase leading-none tracking-wide text-muted-foreground">{p.vendor}</div>
                    {/* The name clamps to two lines and reserves that height, so the
                        header stays the same height whether or not a name wraps. */}
                    <div className="mt-0.5 line-clamp-2 min-h-[2.1em] text-[0.8rem] font-semibold leading-[1.05] text-foreground" title={p.name}>{shortName(p)}</div>
                    {p.runtimes.length > 1 ? (
                      // Compact runtime picker, synced with the sidebar: both the
                      // header select and the rail write the same picked runtime.
                      <select
                        className="mt-1 w-full max-w-full rounded border border-input bg-background px-1 py-px text-[0.65rem] font-normal text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        value={r?.id}
                        onChange={(e) => setRuntime(p.id, e.target.value)}
                        aria-label={`${p.name} runtime`}
                      >
                        {p.runtimes.map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            {rt.label.replace(/\s*\(.*\)$/, "")}{rt.spark_base ? `, Spark ${rt.spark_base}` : ""}{rt.status === "eol" ? " (EOL)" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="mt-1 text-[0.65rem] font-normal leading-tight text-muted-foreground">
                        {shortRuntime(r)}{r?.status === "eol" ? " (EOL)" : ""}
                      </div>
                    )}
                    <div className="mt-0.5 text-[0.6rem] font-normal leading-none text-muted-foreground">
                      Spark {r?.spark_base ?? "?"}
                      {r?.spark_via && (
                        <span className="cursor-help" title={`Spark version of ${r.spark_via.label}, which the vendor says this runtime corresponds to`}>*</span>
                      )}
                    </div>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {cats.map(([cid, c]) => {
            const rows = visible.filter((f) => f.category === cid);
            if (!rows.length) return null;
            return (
              <Fragment key={cid}>
                <tr>
                  <td colSpan={colSpan} className="sticky left-0 border-b border-border bg-secondary px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                    {c.title} <span className="font-normal normal-case tracking-normal text-muted-foreground">{c.blurb}</span>
                  </td>
                </tr>
                {rows.map((f) => {
                  const cs = cells(f);
                  return (
                    <tr key={f.id} className="hover:bg-primary/10">
                      <th scope="row" data-feat={f.id} className="sticky left-0 z-10 w-[17rem] border-b border-border bg-card p-2 text-left font-normal">
                        {/* The feature name is the click target: it opens the rich
                            feature detail. The hover card stays a lighter teaser. */}
                        <button
                          type="button"
                          data-feat-open={f.id}
                          className="max-w-64 break-words text-left font-medium hover:text-primary hover:underline"
                        >
                          {f.title}
                        </button>
                        {/* Teaser clamped to two lines; full text is in the hover card. */}
                        <p className="mt-0.5 line-clamp-2 max-w-64 break-words text-xs leading-snug text-muted-foreground">{f.summary}</p>
                        {f.vendor_only && <div className="text-xs text-muted-foreground">vendor capability</div>}
                      </th>
                      {shownApache.map((m) => {
                        const level = apacheLevel(f, m);
                        return (
                          <td key={m} className="border-b border-border p-1 text-center">
                            <CellButton level={level} column="apache" onClick={() => openCell({ title: f.title, feature: f, apacheMinor: m, level, claims: [] })} label={`${f.title} in Apache Spark ${m}`} />
                          </td>
                        );
                      })}
                      {cols.map((p, i) => {
                        const cell = cs[i];
                        const r = runtimeOf(p);
                        return (
                          <td key={p.id} className="border-b border-l border-border p-1 text-center">
                            <CellButton level={cell.level} column="vendor" onClick={() => openCell({ title: f.title, feature: f, platform: p, runtime: r, level: cell.level, claims: cell.claims, via: cell.via })} label={`${f.title} on ${p.name} ${r?.label ?? ""}`} />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
          {catFilter.includes("platform") && vendor.length > 0 && (
            <>
              <tr>
                <td colSpan={colSpan} className="sticky left-0 border-b border-border bg-secondary px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                  Vendor additions <span className="font-normal normal-case tracking-normal text-muted-foreground">Things a vendor documents that are not Apache Spark features: its own engines, pipeline products, catalogs and limits. Blank where that vendor's docs say nothing.</span>
                </td>
              </tr>
              {vendor.map((v) => (
                <tr key={v.id} className="hover:bg-primary/10">
                  <th scope="row" className="sticky left-0 z-10 w-[17rem] border-b border-border bg-card p-2 text-left font-normal">
                    <button
                      type="button"
                      data-vadd={v.id}
                      className="max-w-64 break-words text-left font-medium hover:text-primary hover:underline"
                    >
                      {v.title}
                    </button>
                    <div className="max-w-64 break-words text-xs text-muted-foreground">{v.vendors.join(", ")} only</div>
                  </th>
                  {shownApache.map((m) => <td key={m} className="border-b border-border" />)}
                  {cols.map((p) => {
                    const r = runtimeOf(p);
                    const c = r ? vendorCell(data, p, r.id, v.id) : { level: "undocumented" as Level, claims: [] };
                    return (
                      <td key={p.id} className="border-b border-l border-border p-1 text-center">
                        {c.level !== "undocumented" && <CellButton level={c.level} column="vendor" onClick={() => openCell({ title: v.title, platform: p, runtime: r, level: c.level, claims: c.claims, via: c.via })} label={`${v.title} on ${p.name}`} />}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </>
          )}
        </tbody>
        <tfoot className="sticky bottom-0 bg-muted">
          <tr>
            <th className="sticky left-0 border-t border-border bg-muted p-2 text-left text-xs"><span className="block max-w-64 break-words">Features available (of {visible.filter((f) => !f.vendor_only).length} Spark features shown)</span></th>
            {shownApache.map((m) => (
              <td key={m} className="border-t border-border p-1 text-center text-xs font-semibold">
                {visible.filter((f) => !f.vendor_only && apacheLevel(f, m) === "documented").length}
              </td>
            ))}
            {cols.map((p) => {
              const r = runtimeOf(p);
              const n = r ? visible.filter((f) => !f.vendor_only && hasIt(cellFor(data, idx, p, r.id, f).level)).length : 0;
              return <td key={p.id} className="border-l border-t border-border p-1 text-center text-xs font-semibold">{n}</td>;
            })}
          </tr>
        </tfoot>
      </table>
        </div>
      </div>

      {tip && (
        <div
          role="tooltip"
          className="fixed z-[60] w-80 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
          style={{ left: Math.max(8, tip.x), top: tip.y, transform: tip.above ? "translateY(-100%)" : undefined }}
          onMouseEnter={keepTip}
          onMouseLeave={dropTip}
        >
          <p className="font-semibold">{tip.heading}</p>
          {tip.category && <p className="mt-0.5 text-[0.65rem] uppercase tracking-wide text-muted-foreground">{tip.category}</p>}
          {tip.text && <p className="mt-1 text-muted-foreground">{tip.text}</p>}
          {tip.configTeaser && (
            <p className="mt-2 text-muted-foreground">
              <span className="font-medium text-foreground">Config: </span>
              <code className="mono break-all">{tip.configTeaser}</code>
            </p>
          )}
          {tip.links.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {tip.links.map((l) => (
                <li key={l.href + l.label}>
                  <a className="link" href={l.href} target="_blank" rel="noreferrer">{l.label}</a>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[0.65rem] text-muted-foreground">Click the feature name for full detail.</p>
        </div>
      )}

      {sel && <CellDetails sel={sel} onClose={() => setSel(null)} />}
      {featSel && <FeatureDetails data={data} feature={featSel} onClose={() => setFeatSel(null)} />}
    </div>
  );
}

function CellButton({ level, column, onClick, label }: { level: Level; column: ColumnKind; onClick: () => void; label: string }) {
  const status = statusOf(level);
  const meta = STATUS_BY_NAME[status];
  // Cells show only the status glyph. All provenance and caveat markers (OSS,
  // vendor-documented, ahead, experimental, off-by-default) are dropped from the
  // cell to reduce noise; they remain in the cell detail and the legend.
  const markers = markersFor(level, column).filter(() => false);
  const markerText = markers.map((m) => m.label).join(", ");
  const describe = markerText ? `${meta.label} (${markerText})` : meta.label;
  return (
    <button
      className={`${statusClass(status)} h-8 w-full min-w-[2.5rem] cursor-pointer flex-col gap-0.5 py-0.5 leading-none hover:ring-2 hover:ring-primary`}
      onClick={onClick}
      title={`${describe}: ${label}`}
      aria-label={`${label}: ${describe}`}
    >
      <span aria-hidden>{meta.short}</span>
      {markers.length > 0 && <MarkerBadges markers={markers} />}
    </button>
  );
}

function matchesVendor(title: string, q: string): boolean {
  return !q || title.toLowerCase().includes(q.toLowerCase());
}

// A vendor-addition row is not a catalog Feature (it comes from `other:` claims),
// so build a minimal, honest Feature for its detail: a platform capability, not an
// Apache Spark feature, with the per-vendor claims left to the per-cell detail.
function vendorAdditionFeature(v: { id: string; title: string; vendors: string[] }): Feature {
  return {
    id: v.id,
    title: v.title,
    category: "platform",
    summary: `A vendor capability documented by ${v.vendors.join(", ")}. Not part of Apache Spark; open each vendor's cell for its specific claim.`,
    since: null,
    in: [],
    vendor_only: true,
    docs: null,
    evidence: [],
  };
}

function shortName(p: Platform): string {
  return p.name.replace(/^(Amazon|AWS|Microsoft|Azure|Google Cloud|Databricks|Oracle|IBM|Alibaba Cloud) /, "")
    .replace("Managed Service for Apache Spark", "Managed Spark")
    .replace(/\s*\(formerly[^)]*\)/g, "");
}
