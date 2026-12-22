import type { Metadata } from "next";
import Link from "next/link";
import { MapPinned } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { campusConfig } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { CampusMap } from "@/components/shared/campus-map";
import { CampusFormButton, LocationFormButton, ZoneFormButton, type LocationValues } from "@/components/admin/campus-forms";
import { LOCATION_KIND_LABEL } from "@/lib/constants";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Campus & zones" };

export default async function AdminCampuses({ searchParams }: { searchParams: Promise<{ campus?: string }> }) {
  const [sp, { db }] = await Promise.all([searchParams, adminRequest()]);
  const { campuses, zones, locations } = await campusConfig(db);
  const campus = campuses.find((c) => c.id === sp.campus) ?? campuses[0];

  if (!campus) {
    return (
      <div>
        <PageHeader title="Campus & zones" actions={<CampusFormButton />} />
        <EmptyState icon={<MapPinned />} title="No campus configured" body="Add a campus to start onboarding outlets." />
      </div>
    );
  }
  const cz = zones.filter((z) => z.campus_id === campus.id);
  const cl = locations.filter((l) => l.campus_id === campus.id);
  const zoneName = new Map(cz.map((z) => [z.id, z.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus & zones"
        subtitle="Campuses, delivery zones and the pickup / drop points students choose at checkout."
        actions={<CampusFormButton />}
      />

      {campuses.length > 1 ? (
        <nav className="flex flex-wrap gap-2" aria-label="Campuses">
          {campuses.map((c) => (
            <Link key={c.id} href={`/admin/campuses?campus=${c.id}`} className={c.id === campus.id ? "rounded-full bg-ink-900 px-3 py-1.5 text-sm font-semibold text-white" : "rounded-full border border-sand-dark bg-white px-3 py-1.5 text-sm font-semibold text-ink-700"}>{c.short_name}</Link>
          ))}
        </nav>
      ) : null}

      <section className="rounded-[var(--radius-card)] border border-sand-dark/60 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-semibold">{campus.name}</h2>
              <Badge tone={campus.is_active ? "success" : "neutral"} dot>{campus.is_active ? "Live" : "Inactive"}</Badge>
              <Badge>{campus.code}</Badge>
            </div>
            <p className="mt-1 text-sm text-ink-500">{campus.address ? `${campus.address}, ` : ""}{campus.city}</p>
          </div>
          <CampusFormButton initial={{
            id: campus.id, code: campus.code, name: campus.name, shortName: campus.short_name, city: campus.city, address: campus.address, isActive: campus.is_active,
            opensAt: campus.opens_at.slice(0, 5), closesAt: campus.closes_at.slice(0, 5), deliveryEnabled: campus.delivery_enabled, serviceFee: campus.service_fee, maxActiveOrders: campus.max_active_orders_per_student,
          }} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
          <Info label="Service hours">{campus.opens_at.slice(0, 5)}–{campus.closes_at.slice(0, 5)}</Info>
          <Info label="Delivery">{campus.delivery_enabled ? "Enabled" : "Pickup only"}</Info>
          <Info label="Service fee">{inr(campus.service_fee)} / order</Info>
          <Info label="Active orders / student">{campus.max_active_orders_per_student}</Info>
          <Info label="Outlets">{campus.outlets}</Info>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Delivery zones</h2>
              <ZoneFormButton campusId={campus.id} />
            </div>
            <TableWrap>
              <Table className="min-w-[560px]">
                <thead><tr><Th>Zone</Th><Th className="text-right">Fee</Th><Th className="text-right">ETA</Th><Th className="text-right">Max distance</Th><Th>Status</Th><Th /></tr></thead>
                <tbody>
                  {cz.map((z) => (
                    <Tr key={z.id}>
                      <Td><p className="font-semibold">{z.name}</p>{z.description ? <p className="text-xs text-ink-500">{z.description}</p> : null}</Td>
                      <Td className="text-right tabular">{inr(z.delivery_fee)}</Td>
                      <Td className="text-right tabular">{z.eta_minutes} min</Td>
                      <Td className="text-right tabular">{z.max_distance_m.toLocaleString("en-IN")} m</Td>
                      <Td><Badge tone={z.is_active ? "success" : "neutral"}>{z.is_active ? "Active" : "Off"}</Badge></Td>
                      <Td className="text-right">
                        <ZoneFormButton campusId={campus.id} initial={{ id: z.id, campusId: campus.id, name: z.name, description: z.description, deliveryFee: z.delivery_fee, etaMinutes: z.eta_minutes, maxDistanceM: z.max_distance_m, isActive: z.is_active }} />
                      </Td>
                    </Tr>
                  ))}
                  {!cz.length ? <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-ink-500">No zones yet. Delivery uses the platform default fee.</td></tr> : null}
                </tbody>
              </Table>
            </TableWrap>
          </section>

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Locations</h2>
              <LocationFormButton campusId={campus.id} zones={cz.map((z) => ({ id: z.id, name: z.name }))} />
            </div>
            <TableWrap>
              <Table className="min-w-[640px]">
                <thead><tr><Th>Location</Th><Th>Type</Th><Th>Zone</Th><Th>Used for</Th><Th /></tr></thead>
                <tbody>
                  {cl.map((l) => {
                    const initial: LocationValues = { id: l.id, campusId: campus.id, zoneId: l.zone_id, name: l.name, kind: l.kind as LocationValues["kind"], description: l.description, mapX: l.map_x, mapY: l.map_y, isPickupPoint: l.is_pickup_point, isDeliveryPoint: l.is_delivery_point, isActive: l.is_active };
                    return (
                      <Tr key={l.id} className={l.is_active ? "" : "opacity-60"}>
                        <Td><p className="font-semibold">{l.name}</p>{l.description ? <p className="text-xs text-ink-500">{l.description}</p> : null}</Td>
                        <Td className="text-xs">{LOCATION_KIND_LABEL[l.kind] ?? l.kind}</Td>
                        <Td className="text-xs">{l.zone_id ? zoneName.get(l.zone_id) ?? "—" : "—"}</Td>
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            {l.is_pickup_point ? <Badge tone="brand">Pickup</Badge> : null}
                            {l.is_delivery_point ? <Badge tone="info">Drop point</Badge> : null}
                            {!l.is_active ? <Badge>Inactive</Badge> : null}
                          </div>
                        </Td>
                        <Td className="text-right"><LocationFormButton campusId={campus.id} zones={cz.map((z) => ({ id: z.id, name: z.name }))} initial={initial} /></Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 font-display text-lg font-semibold">Campus map</h2>
          <CampusMap locations={cl.map((l) => ({ id: l.id, name: l.name, x: l.map_x, y: l.map_y, pickup: l.is_pickup_point, delivery: l.is_delivery_point, active: l.is_active }))} />
        </aside>
      </div>
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-sand/50 px-3 py-2">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">{label}</dt>
      <dd className="font-semibold text-ink-800">{children}</dd>
    </div>
  );
}
