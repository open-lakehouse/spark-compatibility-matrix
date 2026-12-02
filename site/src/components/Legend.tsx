import { MARKERS, STATUSES, statusClass } from "../lib/levels";
import { MarkerBadge } from "./Markers";

export function Legend({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "space-y-1.5" : "space-y-4"}>
      <ul className={compact ? "flex flex-wrap gap-x-4 gap-y-1 text-xs" : "grid gap-2 sm:grid-cols-2"}>
        {STATUSES.map((s) => (
          <li key={s.status} className="flex items-start gap-2">
            <span className={`${statusClass(s.status)} h-5 w-7 shrink-0`}>{s.short}</span>
            <span>
              <span className="font-medium">{s.label}</span>
              {!compact && <span className="text-muted-foreground"> {s.meaning}</span>}
            </span>
          </li>
        ))}
      </ul>
      <div className={compact ? "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" : "space-y-1"}>
        <span className="text-xs font-medium text-muted-foreground">Markers{compact ? ":" : " (annotations, not a colour)"}</span>
        <ul className={compact ? "flex flex-wrap gap-x-3 gap-y-1 text-xs" : "grid gap-1.5 sm:grid-cols-2"}>
          {MARKERS.map((m) => (
            <li key={m.id} className="flex items-start gap-2">
              <MarkerBadge marker={m} />
              <span>
                <span className="font-medium">{m.label}</span>
                {!compact && <span className="text-muted-foreground"> {m.meaning}</span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
