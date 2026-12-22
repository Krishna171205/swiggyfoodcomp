"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/cn";


/*
 * Chart conventions (see the dataviz method): one series per chart, brand-600
 * marks (passes 3:1 on white), thin 2px lines, 4px rounded bar ends, recessive
 * grid, a hover tooltip, and a table view for every chart.
 */
const MARK = "#EB5A06";
const GRID = "#EFE8DD";
const TICK = { fill: "#6B6F7B", fontSize: 11 };

type Fmt = (n: number) => string;
/** Formats are named (not functions) so server components can pass them. */
export type ValueFormat = "number" | "inr";
const FORMATS: Record<ValueFormat, Fmt> = {
  number: (n) => n.toLocaleString("en-IN"),
  inr: (n) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`,
};

function TipCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-sand-dark/60 bg-white px-3 py-2 text-xs shadow-lift">
      <p className="text-ink-500">{label}</p>
      <p className="font-semibold tabular text-ink-900">{value}</p>
    </div>
  );
}

function TableView<T extends Record<string, unknown>>({ rows, x, y, xLabel, yLabel, format }: { rows: T[]; x: keyof T; y: keyof T; xLabel: string; yLabel: string; format: Fmt }) {
  return (
    <details className="mt-2 text-xs text-ink-500">
      <summary className="cursor-pointer select-none font-semibold hover:text-ink-800">View as table</summary>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-sand">
        <table className="w-full">
          <thead className="sticky top-0 bg-cream text-left">
            <tr><th className="px-3 py-1.5 font-semibold">{xLabel}</th><th className="px-3 py-1.5 text-right font-semibold">{yLabel}</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-sand">
                <td className="px-3 py-1.5 text-ink-700">{String(r[x])}</td>
                <td className="px-3 py-1.5 text-right tabular text-ink-900">{format(Number(r[y]))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function BarSeries<T extends Record<string, unknown>>({ data, x, y, xLabel, yLabel, height = 220, format: fk = "number", className }: { data: T[]; x: keyof T & string; y: keyof T & string; xLabel: string; yLabel: string; height?: number; format?: ValueFormat; className?: string }) {
  const format = FORMATS[fk];
  return (
    <div className={className}>
      <div style={{ height }} role="img" aria-label={`${yLabel} by ${xLabel}, bar chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey={x as string} tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={6} />
            <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={44} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
            <Tooltip
              cursor={{ fill: "rgba(23,24,28,0.04)" }}
              content={({ active, payload, label }) => (active && payload?.length ? <TipCard label={`${xLabel} ${label}`} value={`${format(Number(payload[0].value))} ${yLabel.toLowerCase()}`} /> : null)}
            />
            <Bar dataKey={y as string} fill={MARK} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView rows={data} x={x} y={y} xLabel={xLabel} yLabel={yLabel} format={format} />
    </div>
  );
}

export function AreaSeries<T extends Record<string, unknown>>({ data, x, y, xLabel, yLabel, height = 240, format: fk = "number", className }: { data: T[]; x: keyof T & string; y: keyof T & string; xLabel: string; yLabel: string; height?: number; format?: ValueFormat; className?: string }) {
  const format = FORMATS[fk];
  return (
    <div className={className}>
      <div style={{ height }} role="img" aria-label={`${yLabel} by ${xLabel}, area chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={MARK} stopOpacity={0.18} />
                <stop offset="100%" stopColor={MARK} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey={x as string} tick={TICK} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={16} />
            <YAxis tick={TICK} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))} />
            <Tooltip
              cursor={{ stroke: "#17181C", strokeOpacity: 0.25, strokeDasharray: "3 3" }}
              content={({ active, payload, label }) => (active && payload?.length ? <TipCard label={String(label)} value={format(Number(payload[0].value))} /> : null)}
            />
            <Area type="monotone" dataKey={y as string} stroke={MARK} strokeWidth={2} fill="url(#area-fill)" activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2, fill: MARK }} dot={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <TableView rows={data} x={x} y={y} xLabel={xLabel} yLabel={yLabel} format={format} />
    </div>
  );
}

/** Ranked horizontal bars in plain HTML: labels and values in text ink, the bar carries magnitude. */
export function RankBars({ rows, format: fk = "number", className, empty = "No data in this period." }: { rows: { label: string; sub?: string; value: number; display?: string }[]; format?: ValueFormat; className?: string; empty?: string }) {
  const format = FORMATS[fk];
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-400">{empty}</p>;
  return (
    <ol className={cn("space-y-3", className)}>
      {rows.map((r, i) => (
        <li key={i} title={`${r.label}: ${r.display ?? format(r.value)}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink-800">
              <span className="mr-1.5 tabular text-ink-400">{i + 1}.</span>
              {r.label}
              {r.sub ? <span className="text-xs text-ink-400"> · {r.sub}</span> : null}
            </span>
            <span className="shrink-0 font-semibold tabular text-ink-900">{r.display ?? format(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-sand">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: MARK }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
