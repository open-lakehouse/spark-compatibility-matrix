import type { Marker } from "../lib/levels";

const kindClass = (kind: Marker["kind"]) => (kind === "caveat" ? "marker-caveat" : "marker-provenance");

/** One small secondary badge. Never a competing colour. */
export function MarkerBadge({ marker, title }: { marker: Marker; title?: boolean }) {
  return (
    <span className={`marker ${kindClass(marker.kind)}`} title={title ? `${marker.label}: ${marker.meaning}` : undefined}>
      {marker.badge}
    </span>
  );
}

/** A row of marker badges for a cell or detail panel. */
export function MarkerBadges({ markers }: { markers: Marker[] }) {
  if (!markers.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-0.5">
      {markers.map((m) => <MarkerBadge key={m.id} marker={m} title />)}
    </span>
  );
}
