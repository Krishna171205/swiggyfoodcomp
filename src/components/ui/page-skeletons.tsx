import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

/**
 * Route-level loading states (used by loading.tsx files). Each one mirrors the
 * rough shape of the screen it stands in for, so content swaps in without the
 * layout jumping. All of them are decorative: screen readers get one status line.
 */

function Busy({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("animate-rise", className)} aria-busy="true">
      <span className="sr-only" role="status">{label}</span>
      {children}
    </div>
  );
}

function Card({ className, children }: { className?: string; children?: React.ReactNode }) {
  return <div className={cn("rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-4 shadow-card", className)}>{children}</div>;
}

/** Generic student page: heading, a highlight card, then a grid of cards. */
export function StudentPageSkeleton() {
  return (
    <Busy label="Loading…" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-40 rounded-[var(--radius-card)] sm:h-48" />
      <div className="scrollbar-none flex gap-3 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex shrink-0 flex-col items-center gap-2">
            <Skeleton className="size-16 rounded-full" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white">
            <Skeleton className="aspect-[16/9] rounded-none" />
            <div className="flex gap-3 p-3.5">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="ml-auto h-3.5 w-16" />
            </div>
          </div>
        ))}
      </div>
    </Busy>
  );
}

/** Outlet page: banner, name block, menu filter row, then dish rows. */
export function OutletSkeleton() {
  return (
    <Busy label="Loading menu…" className="space-y-5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="aspect-[16/7] max-h-72 w-full rounded-[var(--radius-card)]" />
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-40" />
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-7 w-20 rounded-lg" />
          <Skeleton className="h-7 w-24 rounded-lg" />
          <Skeleton className="h-7 w-20 rounded-lg" />
        </div>
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-11 flex-1" />
        <Skeleton className="h-11 w-28" />
      </div>
      <div className="divide-y divide-sand">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex gap-4 py-5">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-3 w-full max-w-xs" />
            </div>
            <Skeleton className="size-28 shrink-0 rounded-2xl sm:size-32" />
          </div>
        ))}
      </div>
    </Busy>
  );
}

/** A list of rows (orders, notifications, history). */
export function ListSkeleton({ rows = 6, heading = true }: { rows?: number; heading?: boolean }) {
  return (
    <Busy label="Loading…" className="mx-auto max-w-3xl space-y-5">
      {heading ? <Skeleton className="h-8 w-44" /> : null}
      <div className="divide-y divide-sand overflow-hidden rounded-[var(--radius-card)] border border-sand-dark/60 bg-white">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Skeleton className="size-12 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
    </Busy>
  );
}

/** Order tracker: status hero, pass/QR card, receipt. */
export function OrderSkeleton() {
  return (
    <Busy label="Loading order…" className="mx-auto max-w-3xl space-y-4">
      <div className="flex justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-36" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="space-y-3 rounded-[var(--radius-card)] bg-ink-900 p-5">
            <div className="h-3 w-32 animate-pulse-soft rounded bg-white/15" />
            <div className="h-7 w-64 max-w-full animate-pulse-soft rounded bg-white/15" />
            <div className="h-4 w-48 animate-pulse-soft rounded bg-white/10" />
            <div className="flex gap-2 pt-1">
              <div className="h-8 w-32 animate-pulse-soft rounded-full bg-white/10" />
              <div className="h-8 w-36 animate-pulse-soft rounded-full bg-white/10" />
            </div>
          </div>
          <Card className="flex flex-col items-center gap-3 py-6">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="size-48" />
            <Skeleton className="h-5 w-28" />
          </Card>
        </div>
        <Card className="space-y-3">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-12" />
            </div>
          ))}
        </Card>
      </div>
    </Busy>
  );
}

/** Merchant/admin dashboards: heading, stat tiles, two panels. */
export function DashboardSkeleton({ tiles = 5 }: { tiles?: number }) {
  return (
    <Busy label="Loading dashboard…" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-8 w-72 max-w-full" />
      </div>
      <div className={cn("grid gap-3 sm:grid-cols-2", tiles >= 5 ? "lg:grid-cols-5" : "lg:grid-cols-4")}>
        {Array.from({ length: tiles }, (_, i) => (
          <Card key={i} className="space-y-3">
            <div className="flex justify-between">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="size-7 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-28" />
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="space-y-4 p-5">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-10 w-14" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
              <Skeleton className="h-9 w-28 rounded-xl" />
            </div>
          ))}
        </Card>
        <Card className="space-y-3 p-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-40" />
        </Card>
      </div>
    </Busy>
  );
}

/** Kanban-style dispatch board. */
export function BoardSkeleton({ columns = 7 }: { columns?: number }) {
  return (
    <Busy label="Loading board…" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="scrollbar-none flex gap-3 overflow-hidden">
        {Array.from({ length: columns }, (_, i) => (
          <div key={i} className="w-52 shrink-0 space-y-2 rounded-2xl bg-sand/70 p-2">
            <Skeleton className="m-1 h-3.5 w-20" />
            {Array.from({ length: i === 0 ? 3 : i % 2 ? 1 : 2 }, (_, j) => (
              <Skeleton key={j} className="h-32 rounded-xl bg-white" />
            ))}
          </div>
        ))}
      </div>
    </Busy>
  );
}

/** Delivery partner app: status block, three stat tiles, job cards. */
export function PartnerSkeleton() {
  return (
    <Busy label="Loading…" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-56" />
      </div>
      <Skeleton className="h-24 rounded-[var(--radius-card)]" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Card key={i} className="space-y-2 p-3">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-6 w-10" />
          </Card>
        ))}
      </div>
      {Array.from({ length: 2 }, (_, i) => (
        <Card key={i} className="space-y-3">
          <div className="flex justify-between">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-12" />
          </div>
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-11 rounded-xl" />
        </Card>
      ))}
    </Busy>
  );
}
