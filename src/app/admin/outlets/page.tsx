import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ExternalLink, Star } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { adminOutlets, campusConfig, listMerchants } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { NewOutletButton, OutletPolicyButton, type OutletPolicy } from "@/components/admin/outlet-admin";
import { fmtTime } from "@/lib/time";

export const metadata: Metadata = { title: "Outlets" };

export default async function AdminOutlets() {
  const { db } = await adminRequest();
  const [outlets, config, merchants] = await Promise.all([adminOutlets(db), campusConfig(db), listMerchants(db)]);
  const locations = config.locations.filter((l) => l.is_active).map((l) => ({ id: l.id, name: l.name }));
  const now = new Date();

  return (
    <div>
      <PageHeader
        title="Outlets"
        subtitle="Every food counter on the platform. Visibility, capacity and fulfilment rules set here apply on top of the merchant's own settings."
        actions={<NewOutletButton merchants={merchants.filter((m) => m.status !== "rejected").map((m) => ({ id: m.id, name: m.business_name, status: m.status }))} locations={locations} />}
      />
      {outlets.length ? (
        <TableWrap>
          <Table className="min-w-[900px]">
            <thead>
              <tr><Th>Outlet</Th><Th>Status</Th><Th>Location</Th><Th>Capacity</Th><Th>Fulfilment</Th><Th className="text-right">Menu</Th><Th className="text-right">Today</Th><Th className="text-right">Actions</Th></tr>
            </thead>
            <tbody>
              {outlets.map((o) => {
                const paused = o.closed_until && new Date(o.closed_until) > now;
                const policy: OutletPolicy = {
                  status: o.status as OutletPolicy["status"], isFeatured: o.is_featured, isAcceptingOrders: o.is_accepting_orders, locationId: o.location_id,
                  maxOrdersPerSlot: o.max_orders_per_slot, maxConcurrentPreparing: o.max_concurrent_preparing, slotIntervalMinutes: o.slot_interval_minutes,
                  supportsPickup: o.supports_pickup, supportsDelivery: o.supports_delivery, acceptsCash: o.accepts_cash, batchKitchenEnabled: o.batch_kitchen_enabled,
                };
                return (
                  <Tr key={o.id}>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        {o.status === "active" ? (
                          <Link href={`/outlets/${o.slug}`} target="_blank" className="inline-flex items-center gap-1 font-semibold text-ink-900 hover:text-brand-600">{o.name} <ExternalLink className="size-3" /></Link>
                        ) : <span className="font-semibold text-ink-900">{o.name}</span>}
                        {o.is_featured ? <Star className="size-3.5 fill-brand-500 text-brand-500" aria-label="Featured" /> : null}
                      </div>
                      <p className="text-xs text-ink-500">{o.merchant}{o.staff ? ` · ${o.staff}` : ""}</p>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={o.status === "active" ? "success" : o.status === "pending" ? "warning" : "danger"} dot>{o.status}</Badge>
                        {o.status === "active" ? (
                          paused ? <span className="text-[11px] text-amber-700">Closed until {fmtTime(o.closed_until!)}</span>
                          : !o.is_accepting_orders ? <span className="text-[11px] text-amber-700">Paused by outlet</span>
                          : <span className="text-[11px] text-leaf-700">Taking orders</span>
                        ) : null}
                      </div>
                    </Td>
                    <Td className="text-xs">{o.location ?? <span className="text-amber-700">Not set</span>}</Td>
                    <Td className="text-xs text-ink-600">{o.max_orders_per_slot}/slot · {o.slot_interval_minutes} min<br />{o.max_concurrent_preparing} cooking at once</Td>
                    <Td className="text-xs text-ink-600">
                      {[o.supports_pickup && "Pickup", o.supports_delivery && "Delivery", o.accepts_cash && "Cash"].filter(Boolean).join(" · ")}
                      {o.batch_kitchen_enabled ? <><br />Batch Kitchen on</> : null}
                    </Td>
                    <Td className="text-right tabular">{o.items}</Td>
                    <Td className="text-right text-xs tabular">{o.orders_today} orders<br /><span className="text-ink-500">{o.active_orders} active</span></Td>
                    <Td className="text-right">
                      <OutletPolicyButton id={o.id} name={o.name} policy={policy} merchantApproved={o.merchant_status === "approved"} locations={locations} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      ) : <EmptyState icon={<Building2 />} title="No outlets yet" body="Approve a merchant application or add an outlet." />}
    </div>
  );
}
