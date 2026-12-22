import type { Metadata } from "next";
import { Download, ScrollText, Search } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { auditEntityTypes, auditLogs } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/constants";
import { fmtDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Audit log" };

function Json({ label, value }: { label: string; value: unknown }) {
  if (value == null) return null;
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">{label}</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-sand/60 p-2 text-[11px] leading-relaxed text-ink-700">{JSON.stringify(value, null, 1)}</pre>
    </div>
  );
}

export default async function AdminAuditLogs({ searchParams }: { searchParams: Promise<{ q?: string; entity?: string; role?: string }> }) {
  const [sp, { db }] = await Promise.all([searchParams, adminRequest()]);
  const types = await auditEntityTypes(db);
  const entity = types.includes(sp.entity ?? "") ? sp.entity! : null;
  const role = (ROLES as readonly string[]).includes(sp.role ?? "") || sp.role === "system" ? sp.role! : null;
  const logs = await auditLogs(db, { text: sp.q, entityType: entity, actorRole: role, limit: 300 });

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Every admin action and sensitive change, newest first. Entries are append-only and never contain passwords, tokens or payment credentials." actions={<a href="/api/export/audit" download className={buttonClass("outline", "sm")}><Download className="size-4" /> Export CSV</a>} />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <Input name="q" defaultValue={sp.q ?? ""} placeholder="Action, person or record id" className="pl-9" aria-label="Search audit log" />
        </div>
        <Select name="entity" defaultValue={entity ?? ""} aria-label="Record type" className="w-48">
          <option value="">All record types</option>
          {types.map((t) => <option key={t} value={t}>{t.replaceAll("_", " ")}</option>)}
        </Select>
        <Select name="role" defaultValue={role ?? ""} aria-label="Actor role" className="w-40">
          <option value="">Any actor</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r as Role]}</option>)}
          <option value="system">System</option>
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
      </form>
      {logs.length ? (
        <TableWrap>
          <Table className="min-w-[860px]">
            <thead><tr><Th className="w-44">When</Th><Th>Actor</Th><Th>Action</Th><Th>Record</Th><Th>Details</Th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <Tr key={l.id} className="align-top">
                  <Td className="whitespace-nowrap text-xs text-ink-500">{fmtDateTime(l.created_at)}</Td>
                  <Td><p className="text-sm">{l.actor_name ?? "System"}</p>{l.actor_role ? <p className="text-xs text-ink-500">{l.actor_role.replace("_", " ")}</p> : null}</Td>
                  <Td><Badge tone={l.action.startsWith("admin.") ? "dark" : l.action.includes("reject") || l.action.includes("suspend") || l.action.includes("cancel") || l.action.includes("deactivated") ? "danger" : "neutral"}>{l.action}</Badge></Td>
                  <Td className="text-xs"><p className="font-medium">{l.entity_type.replaceAll("_", " ")}</p>{l.entity_id ? <p className="font-mono text-[10px] text-ink-400">{l.entity_id}</p> : null}</Td>
                  <Td className="max-w-md">
                    {l.before_data != null || l.after_data != null || l.metadata != null ? (
                      <details className="text-xs">
                        <summary className="cursor-pointer select-none font-semibold text-ink-600 hover:text-ink-900">View changes</summary>
                        <div className="mt-2 space-y-2"><Json label="Before" value={l.before_data} /><Json label="After" value={l.after_data} /><Json label="Context" value={l.metadata} /></div>
                      </details>
                    ) : <span className="text-xs text-ink-400">—</span>}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : <EmptyState icon={<ScrollText />} title="No entries match" body="Try clearing the filters." />}
      <p className="mt-3 text-xs text-ink-400">Showing the latest {logs.length} entries (max 300).</p>
    </div>
  );
}
