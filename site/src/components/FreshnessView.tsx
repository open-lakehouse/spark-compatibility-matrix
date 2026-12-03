import { useEffect, useMemo, useState } from "react";
import type { Data, Platform, Release, Runtime } from "../types";
import { loadReleases } from "../lib/data";
import { daysBetween, defaultRuntime, minor, newestRuntime, vcmp } from "../lib/versions";

interface Row {
  p: Platform;
  ga?: Runtime;
  newest?: Runtime;
  behind: number;
  gaMinor: string;
  firstAdopted?: string;
  lag?: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PALETTE = ["#f97316", "#8b5cf6", "#10b981", "#0ea5e9", "#e11d48", "#a3a3a3", "#eab308", "#14b8a6", "#6366f1", "#78716c"];

export function FreshnessView({ data }: { data: Data }) {
  const [releases, setReleases] = useState<Release[]>([]);
  useEffect(() => { loadReleases().then(setReleases); }, []);

  const minorDates = useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of [...releases].sort((a, b) => vcmp(a.version, b.version))) {
      if (r.date && !m[r.minor]) m[r.minor] = r.date;
    }
    return m;
  }, [releases]);
  const minors = Object.keys(minorDates).sort(vcmp);
  const latestMinor = minor(data.meta.latest);

  const rows: Row[] = data.platforms
    .filter((p) => p.runtimes.some((r) => r.spark_base))
    .map((p) => {
      const ga = defaultRuntime(p);
      const newest = newestRuntime(p);
      const gaMinor = minor(ga?.spark_base);
      const behind = minors.filter((m) => vcmp(m, gaMinor) > 0).length;
      const adopted = p.runtimes
        .filter((r) => minor(r.spark_base) === gaMinor && r.released && DATE.test(r.released))
        .map((r) => r.released!)
        .sort()[0];
      // Adoption lag floors at 0: a platform whose runtime was available on or
      // before the Apache release date for that line shows 0, never a negative number.
      const rawLag = adopted && minorDates[gaMinor] ? daysBetween(minorDates[gaMinor], adopted) : undefined;
      const lag = rawLag === undefined ? undefined : Math.max(0, rawLag);
      return { p, ga, newest, behind, gaMinor, firstAdopted: adopted, lag };
    })
    .sort((a, b) => vcmp(b.ga?.spark_base, a.ga?.spark_base) || (a.lag ?? 9999) - (b.lag ?? 9999));

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        How current is each platform's Spark? <b>Generally available</b> is the newest runtime the vendor lists as current or supported;
        <b> newest</b> includes previews. <b>Behind</b> counts Apache Spark feature releases newer than the GA runtime's line
        (Apache's latest is {data.meta.latest}). <b>Adoption lag</b> is the days from the Apache release of that line to the vendor's
        first runtime on it, when the vendor publishes a release date. A platform whose runtime was available on or before the Apache release date for that line shows 0.
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left dark:border-border">
              <th className="p-2">Platform</th>
              <th className="p-2">GA runtime</th>
              <th className="p-2">Spark (GA)</th>
              <th className="p-2">Newest incl. preview</th>
              <th className="p-2">Behind Apache {latestMinor}</th>
              <th className="p-2">Apache {""}line released</th>
              <th className="p-2">Vendor first on line</th>
              <th className="p-2">Adoption lag</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, ga, newest, behind, gaMinor, firstAdopted, lag }) => (
              <tr key={p.id} className="border-b border-border">
                <td className="p-2"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.vendor}</div></td>
                <td className="p-2">{ga?.label}{ga?.status ? <span className="ml-1 text-xs text-muted-foreground">({ga.status})</span> : null}</td>
                <td className="mono p-2">{ga?.spark ?? ga?.spark_base}</td>
                <td className="mono p-2">{newest && newest.id !== ga?.id ? `${newest.label}: ${newest.spark_base}` : "same"}</td>
                <td className="p-2"><Behind n={behind} /></td>
                <td className="p-2">{minorDates[gaMinor] ?? ""}</td>
                <td className="p-2">{firstAdopted ?? <span className="text-muted-foreground">no date published</span>}</td>
                <td className="p-2">{lag === undefined ? "" : <span className={lag < 120 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>{lag} days</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Timeline data={data} minorDates={minorDates} />
    </div>
  );
}

function Behind({ n }: { n: number }) {
  if (n === 0) return <span className="chip border-emerald-500 text-emerald-700 dark:text-emerald-300">current line</span>;
  return <span className={`chip ${n >= 3 ? "border-rose-400 text-rose-700 dark:text-rose-300" : "border-amber-400 text-amber-700 dark:text-amber-300"}`}>{n} release{n > 1 ? "s" : ""} behind</span>;
}

function Timeline({ data, minorDates }: { data: Data; minorDates: Record<string, string> }) {
  const from = Date.parse("2022-06-01");
  const to = Date.parse(data.meta.generated) + 30 * 86400000;
  const W = 1000;
  const left = 200;
  const rowH = 18;
  const platforms = data.platforms.filter((p) => p.runtimes.some((r) => r.released && DATE.test(r.released) && r.spark_base));
  const x = (d: string) => left + ((Date.parse(d) - from) / (to - from)) * (W - left - 10);
  const minors = Object.keys(minorDates).sort(vcmp).filter((m) => Date.parse(minorDates[m]) >= from);
  const color = (m: string) => PALETTE[Math.max(0, minors.indexOf(m)) % PALETTE.length];
  const H = 40 + platforms.length * rowH;
  return (
    <div className="card overflow-x-auto">
      <h3 className="mb-2 font-semibold">Runtime releases over time, coloured by Spark line</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[800px]" role="img" aria-label="Timeline of runtime releases by platform">
        {minors.map((m) => (
          <g key={m}>
            <line x1={x(minorDates[m])} x2={x(minorDates[m])} y1={20} y2={H} stroke={color(m)} strokeDasharray="3 3" />
            <text x={x(minorDates[m]) + 2} y={14} fontSize={10} fill={color(m)}>Apache {m}</text>
          </g>
        ))}
        {platforms.map((p, i) => (
          <g key={p.id} transform={`translate(0 ${30 + i * rowH})`}>
            <text x={0} y={4} fontSize={10} className="fill-foreground">{p.name.slice(0, 34)}</text>
            <line x1={left} x2={W - 10} y1={0} y2={0} stroke="currentColor" strokeOpacity={0.08} />
            {p.runtimes.filter((r) => r.released && DATE.test(r.released) && Date.parse(r.released) >= from).map((r) => (
              <circle key={r.id} cx={x(r.released!)} cy={0} r={4} fill={color(minor(r.spark_base))} opacity={0.85}>
                <title>{`${r.label}: Spark ${r.spark_base}, ${r.released}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        {minors.map((m) => <span key={m} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: color(m) }} />Spark {m}</span>)}
      </div>
    </div>
  );
}
