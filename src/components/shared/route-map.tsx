import { Info } from "lucide-react";
import { cn } from "@/lib/cn";

type Pt = { x: number; y: number; label: string };

/**
 * A schematic campus map (0–100 grid) with a straight-line route.
 * Progress comes from the delivery status the partner reports — there is no GPS.
 */
export function RouteMap({ from, to, progress, className, caption = true }: { from: Pt; to: Pt; progress: number; className?: string; caption?: boolean }) {
  const p = Math.max(0, Math.min(100, progress)) / 100;
  // A gentle curve so the line reads as a path, not a ruler.
  const mx = (from.x + to.x) / 2 + (to.y - from.y) * 0.18;
  const my = (from.y + to.y) / 2 - (to.x - from.x) * 0.18;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * mx + t ** 2 * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * my + t ** 2 * to.y,
  });
  const rider = at(p);
  const path = `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
  return (
    <figure className={cn("overflow-hidden rounded-2xl border border-sand-dark/60 bg-[#F3EEE6]", className)}>
      <svg viewBox="0 0 100 100" className="block aspect-[16/10] w-full" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Schematic route from ${from.label} to ${to.label}`}>
        <defs>
          <pattern id="rm-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#E4DBCD" strokeWidth="0.3" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#rm-grid)" />
        {/* campus blocks, purely decorative */}
        <g fill="#E8DFD2">
          <rect x="24" y="26" width="16" height="10" rx="2" />
          <rect x="52" y="24" width="14" height="12" rx="2" />
          <rect x="40" y="40" width="18" height="12" rx="2" />
          <rect x="14" y="66" width="14" height="14" rx="2" />
          <rect x="62" y="70" width="16" height="12" rx="2" />
          <circle cx="82" cy="58" r="7" />
        </g>
        <path d={path} fill="none" stroke="#D8CBB8" strokeWidth="2.2" strokeLinecap="round" />
        <path d={path} fill="none" stroke="#FF6A13" strokeWidth="2.2" strokeLinecap="round" pathLength={1} strokeDasharray={`${p} 1`} />
        <circle cx={from.x} cy={from.y} r="3.2" fill="#17181C" />
        <circle cx={to.x} cy={to.y} r="3.2" fill="#16A34A" />
        <circle cx={to.x} cy={to.y} r="5.5" fill="none" stroke="#16A34A" strokeWidth="0.6" opacity="0.5" />
        {p > 0 && p < 1 ? (
          <g>
            <circle cx={rider.x} cy={rider.y} r="4.2" fill="#FF6A13" opacity="0.25" className="animate-pulse-soft" />
            <circle cx={rider.x} cy={rider.y} r="2.4" fill="#FF6A13" stroke="#fff" strokeWidth="0.8" />
          </g>
        ) : null}
        <text x={from.x} y={from.y - 5} textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#17181C">{from.label}</text>
        <text x={to.x} y={to.y + 8.5} textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#166534">{to.label}</text>
      </svg>
      {caption ? (
        <figcaption className="flex items-center gap-1.5 border-t border-sand-dark/60 bg-white/70 px-3 py-2 text-[11px] text-ink-500">
          <Info className="size-3.5 shrink-0" /> Simulated route on a schematic map. Progress follows the partner&apos;s status updates — live GPS is not connected.
        </figcaption>
      ) : null}
    </figure>
  );
}
