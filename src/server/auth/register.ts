import "server-only";
import { getDb } from "../db";
import { AppError } from "../errors";
import { transaction } from "../services/tx";
import { adminIds, audit, getSettings, notify } from "../services/platform";
import { slugify } from "@/lib/codes";
import { authMode } from "./config";
import { createAuthIdentity, signIn } from "./session";
import { supabaseAdmin } from "./supabase";

export interface StudentRegistration {
  fullName: string;
  email: string;
  password: string;
  studentId: string | null;
  campusId: string;
}

export interface MerchantApplication {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  businessName: string;
  businessCategory: string;
  proposedLocation: string | null;
  operatingHours: string | null;
  fulfilment: ("pickup" | "delivery")[];
  cuisines: string[];
  campusId: string;
}

async function removeIdentity(id: string) {
  try {
    if (authMode() === "supabase") await supabaseAdmin().auth.admin.deleteUser(id);
    else await (await getDb()).query(`delete from auth.users where id = $1`, [id]);
  } catch (e) {
    console.error("[grabbit] could not roll back auth identity", e);
  }
}

function validateBasics(fullName: string, email: string, password: string) {
  if (fullName.trim().length < 2) throw new AppError("Tell us your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new AppError("Enter a valid email address.");
  if (password.length < 8) throw new AppError("Use at least 8 characters for your password.");
}

export async function registerStudent(r: StudentRegistration) {
  validateBasics(r.fullName, r.email, r.password);
  const db = await getDb();
  const campus = await db.one(`select 1 from campuses where id = $1 and is_active`, [r.campusId]);
  if (!campus) throw new AppError("Choose your campus.");
  const id = await createAuthIdentity(r.email, r.password, r.fullName.trim());
  try {
    await transaction(async (q) => {
      await q.query(`insert into profiles(id, email, full_name, role, student_id, campus_id) values ($1, $2, $3, 'student', $4, $5)`, [id, r.email.trim().toLowerCase(), r.fullName.trim(), r.studentId?.trim() || null, r.campusId]);
      await q.query(`insert into rewards_transactions(user_id, kind, coins, description) values ($1, 'bonus', 50, 'Welcome to Grabbit Campus')`, [id]);
    });
  } catch (e) {
    await removeIdentity(id);
    throw e;
  }
  return signIn(r.email, r.password);
}

/**
 * A merchant application creates the owner's account (role merchant), a
 * pending merchant record and a pending outlet. Nothing is visible to
 * students until an admin approves it at /admin/merchants.
 */
export async function registerMerchant(a: MerchantApplication) {
  validateBasics(a.fullName, a.email, a.password);
  if (a.businessName.trim().length < 2) throw new AppError("Enter your outlet's name.");
  if (!/^[+\d][\d\s-]{6,18}$/.test(a.phone.trim())) throw new AppError("Enter a valid phone number.");
  if (!a.businessCategory.trim()) throw new AppError("Pick what you sell.");
  if (!a.fulfilment.length) throw new AppError("Choose pickup, delivery, or both.");
  const db = await getDb();
  const campus = await db.one(`select 1 from campuses where id = $1 and is_active`, [a.campusId]);
  if (!campus) throw new AppError("Choose the campus you want to sell at.");
  const id = await createAuthIdentity(a.email, a.password, a.fullName.trim());
  try {
    await transaction(async (q, after) => {
      const settings = await getSettings(q);
      await q.query(`insert into profiles(id, email, full_name, phone, role, campus_id) values ($1, $2, $3, $4, 'merchant', $5)`, [id, a.email.trim().toLowerCase(), a.fullName.trim(), a.phone.trim(), a.campusId]);
      const m = await q.one<{ id: string }>(
        `insert into merchants(owner_id, business_name, contact_name, email, phone, campus_id, business_category, proposed_location, operating_hours, fulfilment_methods, commission_rate)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [id, a.businessName.trim(), a.fullName.trim(), a.email.trim().toLowerCase(), a.phone.trim(), a.campusId, a.businessCategory.trim(), a.proposedLocation?.trim() || null, a.operatingHours?.trim() || null, a.fulfilment, settings.platform_commission_pct],
      );
      const base = slugify(a.businessName) || "outlet";
      let slug = base;
      for (let i = 2; await q.one(`select 1 from outlets where slug = $1`, [slug]); i++) slug = `${base}-${i}`;
      const o = await q.one<{ id: string }>(
        `insert into outlets(merchant_id, campus_id, slug, name, cuisines, status, supports_pickup, supports_delivery, slot_interval_minutes, max_orders_per_slot, batch_kitchen_enabled, is_demo)
         values ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$9,$10,false) returning id`,
        [m!.id, a.campusId, slug, a.businessName.trim(), a.cuisines.slice(0, 6), a.fulfilment.includes("pickup"), a.fulfilment.includes("delivery"), settings.pickup_slot_interval_min, settings.max_orders_per_slot, settings.batch_kitchen_default],
      );
      await q.query(`insert into outlet_staff(outlet_id, profile_id, staff_role) values ($1, $2, 'owner')`, [o!.id, id]);
      for (let d = 1; d <= 7; d++) await q.query(`insert into outlet_hours(outlet_id, day_of_week, opens, closes) values ($1, $2, '09:00', '22:00')`, [o!.id, d]);
      await audit(q, { id, role: "merchant" }, "merchant.applied", "merchant", m!.id, { after: { business: a.businessName.trim() } });
      await notify(q, after, await adminIds(q), { kind: "merchant_application", title: "New merchant application", body: `${a.businessName.trim()} applied to sell on campus.`, link: "/admin/merchants" });
    });
  } catch (e) {
    await removeIdentity(id);
    throw e;
  }
  return signIn(a.email, a.password);
}
