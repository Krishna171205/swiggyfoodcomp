import type { Metadata } from "next";
import { BadgePercent } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { adminOutlets, adminPromotions } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { PromotionFormButton, PromotionToggle } from "@/components/admin/promotion-form";
import { fmtDateTime, toIstInput } from "@/lib/time";
import { inr } from "@/lib/money";

export const metadata: Metadata = { title: "Promotions" };

export default async function AdminPromotions() {
  const { db } = await adminRequest();
  const [promos, outlets] = await Promise.all([adminPromotions(db), adminOutlets(db)]);
  const outletOptions = outlets.map((o) => ({ id: o.id, name: o.name }));
  const now = new Date();

  return (
    <div>
      <PageHeader
        title="Promotions"
        subtitle="Promo codes for students. Discounts apply to food value; usage and expiry are enforced on the server when an order is placed."
        actions={<PromotionFormButton outlets={outletOptions} nowInput={toIstInput(now)} />}
      />
      {promos.length ? (
        <TableWrap>
          <Table className="min-w-[900px]">
            <thead><tr><Th>Code</Th><Th>Offer</Th><Th>Scope</Th><Th>Window</Th><Th className="text-right">Redeemed</Th><Th className="text-right">Discount given</Th><Th>Active</Th><Th /></tr></thead>
            <tbody>
              {promos.map((p) => {
                const expired = p.ends_at && new Date(p.ends_at) < now;
                const upcoming = new Date(p.starts_at) > now;
                const exhausted = p.usage_limit_total != null && p.redemptions >= p.usage_limit_total;
                return (
                  <Tr key={p.id}>
                    <Td>
                      <p className="font-mono text-sm font-bold tracking-wide">{p.code}</p>
                      <div className="mt-0.5 flex gap-1">
                        {expired ? <Badge>Expired</Badge> : upcoming ? <Badge tone="info">Upcoming</Badge> : exhausted ? <Badge tone="warning">Limit reached</Badge> : p.is_active ? <Badge tone="success">Live</Badge> : <Badge>Paused</Badge>}
                      </div>
                    </Td>
                    <Td>
                      <p className="font-semibold">{p.title}</p>
                      <p className="text-xs text-ink-500">
                        {p.discount_type === "percent" ? `${p.discount_value}% off${p.max_discount ? ` up to ${inr(p.max_discount)}` : ""}` : `${inr(p.discount_value)} off`}
                        {p.min_order_value ? ` · min ${inr(p.min_order_value)}` : ""} · {p.usage_limit_per_user}× per student
                      </p>
                    </Td>
                    <Td className="text-xs">{p.outlet ?? "All outlets"}</Td>
                    <Td className="text-xs text-ink-600">{fmtDateTime(p.starts_at)}<br />{p.ends_at ? `→ ${fmtDateTime(p.ends_at)}` : "No end date"}</Td>
                    <Td className="text-right tabular">{p.redemptions}{p.usage_limit_total ? <span className="text-ink-400"> / {p.usage_limit_total}</span> : null}</Td>
                    <Td className="text-right tabular">{inr(p.discount_given)}</Td>
                    <Td><PromotionToggle id={p.id} code={p.code} active={p.is_active} /></Td>
                    <Td className="text-right">
                      <PromotionFormButton
                        outlets={outletOptions}
                        nowInput={toIstInput(now)}
                        initial={{
                          id: p.id, code: p.code, title: p.title, description: p.description ?? "", discountType: p.discount_type, discountValue: p.discount_value,
                          maxDiscount: p.max_discount ?? "", minOrderValue: p.min_order_value, startsAt: toIstInput(p.starts_at), endsAt: p.ends_at ? toIstInput(p.ends_at) : "",
                          usageLimitTotal: p.usage_limit_total ?? "", usageLimitPerUser: p.usage_limit_per_user, outletId: p.outlet_id ?? "", campusId: p.campus_id ?? "", isActive: p.is_active,
                        }}
                      />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      ) : <EmptyState icon={<BadgePercent />} title="No promotions yet" body="Create a code to run a campus offer." />}
    </div>
  );
}
