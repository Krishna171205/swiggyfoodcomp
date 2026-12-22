import { cn } from "@/lib/cn";

type Loc = { id: string; name: string; x: number; y: number; pickup: boolean; delivery: boolean; active: boolean };

/** Schematic campus map (0–100 grid) of configured locations. Not a geographic map. */
export function CampusMap({ locations, className }: { locations: Loc[]; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-2xl border border-sand-dark/60 bg-[#F3EEE6]", className)}>
      <svg viewBox="0 0 100 100" className="block aspect-square w-full" role="img" aria-label="Schematic map of campus locations">
        <defs>
          <pattern id="cm-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#E4DBCD" strokeWidth="0.3" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#cm-grid)" />
        {locations.map((l) => (
          <g key={l.id} opacity={l.active ? 1 : 0.35}>
            <circle cx={l.x} cy={l.y} r={l.pickup ? 2.4 : 1.8} fill={l.pickup ? "#EB5A06" : "#17181C"} stroke="#fff" strokeWidth="0.6" />
            {l.delivery ? <circle cx={l.x} cy={l.y} r="3.8" fill="none" stroke="#17181C" strokeWidth="0.4" strokeDasharray="1 0.8" /> : null}
            <text x={l.x} y={l.y - 4.2} textAnchor="middle" fontSize="2.6" fontWeight="600" fill="#3A3D45">{l.name.length > 22 ? `${l.name.slice(0, 21)}…` : l.name}</text>
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 border-t border-sand-dark/60 bg-white/70 px-3 py-2 text-[11px] text-ink-600">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-brand-600" /> Pickup point</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ink-900" /> Other location</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border border-dashed border-ink-900" /> Delivery drop point</span>
        <span>Faded = inactive · schematic, not to scale</span>
      </figcaption>
    </figure>
  );
}
