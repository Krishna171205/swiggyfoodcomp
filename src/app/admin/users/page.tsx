import type { Metadata } from "next";
import { Search, Users } from "lucide-react";
import { adminRequest } from "@/server/admin-context";
import { listUsers } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { UserActions } from "@/components/admin/user-actions";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/constants";
import { fmtDateTime, relativeMinutes } from "@/lib/time";

export const metadata: Metadata = { title: "Users" };

const ROLE_TONE = { admin: "dark", merchant: "brand", delivery_partner: "info", student: "neutral" } as const;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; status?: string }> }) {
  const [sp, { db, actor }] = await Promise.all([searchParams, adminRequest()]);
  const role = (ROLES as readonly string[]).includes(sp.role ?? "") ? (sp.role as Role) : null;
  const status = sp.status === "active" || sp.status === "suspended" ? sp.status : null;
  const users = await listUsers(db, { text: sp.q, role, status });

  return (
    <div>
      <PageHeader title="Users" subtitle="Everyone with a Grabbit Campus account. Passwords and sign-in secrets are never shown here." />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <Input name="q" defaultValue={sp.q ?? ""} placeholder="Name, email or college ID" className="pl-9" aria-label="Search users" />
        </div>
        <Select name="role" defaultValue={role ?? ""} aria-label="Role" className="w-44">
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </Select>
        <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="w-36">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Deactivated</option>
        </Select>
        <Button type="submit" variant="dark">Filter</Button>
      </form>

      {users.length ? (
        <TableWrap>
          <Table>
            <thead>
              <tr><Th>Person</Th><Th>Role</Th><Th>Activity</Th><Th>Last seen</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <p className="font-semibold text-ink-900">{u.full_name}</p>
                    <p className="text-xs text-ink-500">{u.email}{u.student_id ? ` · ${u.student_id}` : ""}</p>
                  </Td>
                  <Td><Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge></Td>
                  <Td className="text-xs text-ink-600">
                    {u.role === "student" ? `${u.orders} orders` : u.role === "delivery_partner" ? `${u.deliveries} deliveries` : u.outlets ?? "—"}
                  </Td>
                  <Td className="text-xs text-ink-500" title={u.last_seen_at ? fmtDateTime(u.last_seen_at) : undefined}>{u.last_seen_at ? relativeMinutes(u.last_seen_at) : "Never"}</Td>
                  <Td>{u.status === "active" ? <Badge tone="success" dot>Active</Badge> : <Badge tone="danger" dot>Deactivated</Badge>}</Td>
                  <Td><UserActions userId={u.id} name={u.full_name} role={u.role} status={u.status} self={u.id === actor.id} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : (
        <EmptyState icon={<Users />} title="No users match" body="Try a different name, role or status." />
      )}
      <p className="mt-3 text-xs text-ink-400">Showing up to 300 people, admins first.</p>
    </div>
  );
}
