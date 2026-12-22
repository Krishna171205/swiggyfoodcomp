import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { asUser } from "@/server/db";
import type { Actor } from "@/server/actor";
import { AppError } from "@/server/errors";
import { transaction } from "@/server/services/tx";
import { addToCart, clearCart } from "@/server/services/cart";
import { deliveryOptions, placeOrder, quote } from "@/server/services/checkout";
import { cancelByStudent, merchantTransition, validatePickupCode } from "@/server/services/orders";
import { outletSlotBoard, setSlotOverride } from "@/server/services/slots";
import { acceptFromPool, partnerAdvance, setOnline, verifyDeliveryOtp } from "@/server/services/delivery";
import { adminOrderTransition, reviewMerchant } from "@/server/services/admin";
import { getOutletDetail } from "@/server/services/catalog";
import { getSettings } from "@/server/services/platform";
import { qrPayload } from "@/lib/codes";
import { actorByEmail, freshDb, key } from "../support/db";

let db: Db;
const A: Record<string, Actor> = {};

async function firstItem(slug: string) {
  const r = await db.one<{ id: string; outlet_id: string; price: number }>(
    `select i.id, i.outlet_id, i.price from menu_items i join outlets o on o.id = i.outlet_id
      where o.slug = $1 and i.is_available and i.archived_at is null and (i.sold_out_until is null or i.sold_out_until < now())
        and not exists (select 1 from menu_item_variants v where v.item_id = i.id)
      order by i.sort_order, i.name limit 1`,
    [slug],
  );
  return r!;
}

async function orderFrom(student: Actor, slug: string, opts: { fulfilment?: "pickup" | "delivery"; slotStart?: string; idem?: string; promoCode?: string } = {}) {
  const item = await firstItem(slug);
  await transaction((q) => clearCart(q, student));
  await transaction((q) => addToCart(q, student, { menuItemId: item.id, quantity: 2 }));
  let deliveryLocationId: string | null = null;
  if (opts.fulfilment === "delivery") {
    const settings = await getSettings(db);
    const options = await deliveryOptions(db, student.id, item.outlet_id, settings);
    deliveryLocationId = options.find((o) => o.eligible)!.locationId;
  }
  return placeOrder(student, {
    idempotencyKey: opts.idem ?? key(),
    fulfilment: opts.fulfilment ?? "pickup",
    deliveryLocationId,
    promoCode: opts.promoCode ?? null,
    slotStart: opts.slotStart ?? "asap",
    paymentMethod: "demo_upi",
  });
}

async function expectAppError(p: Promise<unknown>, pattern?: RegExp) {
  const err = await p.then(() => null, (e) => e);
  expect(err).toBeInstanceOf(AppError);
  if (pattern) expect((err as AppError).message).toMatch(pattern);
  return err as AppError;
}

beforeAll(async () => {
  db = await freshDb();
  for (const [k, email] of Object.entries({
    student: "student@grabbit.demo", isha: "isha.kapoor@grabbit.demo", rohan: "rohan.verma@grabbit.demo", priya: "priya.nair@grabbit.demo",
    kabir: "kabir.singh@grabbit.demo", dakshin: "dakshin@grabbit.demo", spice: "merchant@grabbit.demo", admin: "admin@grabbit.demo", rahul: "delivery@grabbit.demo",
  })) A[k] = await actorByEmail(db, email);
  // Seeded live orders belong to random students; lift the per-student cap so flows don't collide with them.
  await db.query(`update campuses set max_active_orders_per_student = 20`);
});

describe("pickup journey", () => {
  it("orders, cooks, and hands over with a single-use QR", async () => {
    const placed = await orderFrom(A.isha, "dakshin-express");
    const o = await db.one<{ status: string; payment_status: string; slot_id: string; total: number; subtotal: number }>(`select status, payment_status, slot_id, total, subtotal from orders where id = $1`, [placed.orderId]);
    expect(o).toMatchObject({ status: "placed", payment_status: "paid" });
    expect(o!.slot_id).toBeTruthy();
    const item = await firstItem("dakshin-express");
    expect(o!.subtotal).toBe(item.price * 2); // price came from the database
    const cart = await db.one(`select 1 from carts where user_id = $1`, [A.isha.id]);
    expect(cart).toBeNull();

    for (const to of ["accepted", "preparing", "ready"] as const) await transaction((q, after) => merchantTransition(q, after, A.dakshin, placed.orderId, to));
    const tok = await db.one<{ token: string }>(`select token from pickup_tokens where order_id = $1`, [placed.orderId]);

    const r = await transaction((q, after) => validatePickupCode(q, after, A.dakshin, qrPayload(tok!.token)));
    expect(r.kind).toBe("collected");
    expect((await db.one<{ status: string }>(`select status from orders where id = $1`, [placed.orderId]))!.status).toBe("completed");
    const coins = await db.one<{ n: number }>(`select count(*) as n from rewards_transactions where order_id = $1 and kind = 'earn'`, [placed.orderId]);
    expect(coins!.n).toBe(1);

    await expectAppError(transaction((q, after) => validatePickupCode(q, after, A.dakshin, qrPayload(tok!.token))), /Duplicate collection blocked/);
  });

  it("blocks another outlet's staff and keeps admins inside the state machine", async () => {
    const placed = await orderFrom(A.rohan, "dakshin-express");
    await expectAppError(transaction((q, after) => merchantTransition(q, after, A.spice, placed.orderId, "accepted")), /don't manage/);
    await transaction((q, after) => adminOrderTransition(q, after, A.admin, placed.orderId, "accepted"));
    await expectAppError(transaction((q, after) => adminOrderTransition(q, after, A.admin, placed.orderId, "completed")));
    const audit = await db.one<{ n: number }>(`select count(*) as n from audit_logs where entity_id = $1 and action = 'order.accepted'`, [placed.orderId]);
    expect(audit!.n).toBe(1);
  });

  it("won't hand over an order that isn't ready", async () => {
    const placed = await orderFrom(A.priya, "dakshin-express");
    const tok = await db.one<{ short_code: string }>(`select short_code from pickup_tokens where order_id = $1`, [placed.orderId]);
    await expectAppError(transaction((q, after) => validatePickupCode(q, after, A.dakshin, tok!.short_code)), /isn't ready/);
  });
});

describe("checkout safety", () => {
  it("replays the same order for a repeated idempotency key", async () => {
    const idem = key();
    const first = await orderFrom(A.kabir, "dakshin-express", { idem });
    const again = await placeOrder(A.kabir, { idempotencyKey: idem, fulfilment: "pickup", slotStart: "asap", paymentMethod: "demo_upi" });
    expect(again.replayed).toBe(true);
    expect(again.orderId).toBe(first.orderId);
    const n = await db.one<{ n: number }>(`select count(*) as n from orders where student_id = $1 and idempotency_key = $2`, [A.kabir.id, idem]);
    expect(n!.n).toBe(1);
  });

  it("rejects add-ons from a different item and invalid quantities", async () => {
    const item = await firstItem("dakshin-express");
    const foreignAddon = await db.one<{ id: string }>(`select a.id from menu_item_addons a where a.item_id <> $1 limit 1`, [item.id]);
    await expectAppError(transaction((q) => addToCart(q, A.student, { menuItemId: item.id, quantity: 1, addonIds: [foreignAddon!.id] })));
    await expectAppError(transaction((q) => addToCart(q, A.student, { menuItemId: item.id, quantity: 0 })));
    await expectAppError(transaction((q) => addToCart(q, A.student, { menuItemId: item.id, quantity: -3 })));
  });

  it("enforces the one-outlet cart rule", async () => {
    const a = await firstItem("dakshin-express");
    const b = await firstItem("wok-this-way");
    await transaction((q) => clearCart(q, A.student));
    await transaction((q) => addToCart(q, A.student, { menuItemId: a.id, quantity: 1 }));
    const err = await expectAppError(transaction((q) => addToCart(q, A.student, { menuItemId: b.id, quantity: 1 })));
    expect((err.data as { reason: string }).reason).toBe("different_outlet");
    await transaction((q) => addToCart(q, A.student, { menuItemId: b.id, quantity: 1, replaceCart: true }));
    const outlet = await db.one<{ outlet_id: string }>(`select outlet_id from carts where user_id = $1`, [A.student.id]);
    expect(outlet!.outlet_id).toBe(b.outlet_id);
  });

  it("validates promo codes server-side", async () => {
    const item = await firstItem("spice-route-kitchen");
    await transaction((q) => clearCart(q, A.student));
    await transaction((q) => addToCart(q, A.student, { menuItemId: item.id, quantity: 3 }));
    const expired = await quote(db, A.student, { fulfilment: "pickup", promoCode: "EXAMWEEK" });
    expect(expired.promo).toMatchObject({ ok: false });
    expect(expired.totals.promoDiscount).toBe(0);
    const inactive = await quote(db, A.student, { fulfilment: "pickup", promoCode: "MIDNIGHT25" });
    expect(inactive.promo!.ok).toBe(false);
    const bogus = await quote(db, A.student, { fulfilment: "pickup", promoCode: "FREEFOOD" });
    expect(bogus.promo!.ok).toBe(false);
  });

  it("never overbooks a slot, and offers alternatives", async () => {
    const outlet = await db.one<{ id: string }>(`select id from outlets where slug = 'dakshin-express'`);
    const board = await outletSlotBoard(db, outlet!.id, { prepMinutes: 10 });
    const target = board.slots.filter((s) => s.status === "available" && s.booked === 0)[3];
    await transaction((q, after) => setSlotOverride(q, after, A.dakshin, outlet!.id, target.start, { capacity: 1 }));

    const first = await orderFrom(A.priya, "dakshin-express", { slotStart: target.start.toISOString() });
    expect(first.orderId).toBeTruthy();
    const err = await expectAppError(orderFrom(A.rohan, "dakshin-express", { slotStart: target.start.toISOString() }));
    expect(err.code).toBe("conflict");
    const slot = await db.one<{ booked_count: number; capacity: number }>(`select booked_count, capacity from pickup_slots where outlet_id = $1 and slot_start = $2`, [outlet!.id, target.start]);
    expect(slot).toEqual({ booked_count: 1, capacity: 1 });
  });

  it("caps how many active orders a student can hold", async () => {
    await db.query(`update campuses set max_active_orders_per_student = 1`);
    try {
      await expectAppError(orderFrom(A.priya, "dakshin-express"), /active order/);
    } finally {
      await db.query(`update campuses set max_active_orders_per_student = 20`);
    }
  });

  it("refunds and frees the slot when a student cancels in time", async () => {
    await transaction(async (q) => q.query(`update orders set status = 'completed' where student_id = $1 and status <> 'cancelled'`, [A.student.id]));
    const placed = await orderFrom(A.student, "dakshin-express");
    const before = await db.one<{ slot_id: string }>(`select slot_id from orders where id = $1`, [placed.orderId]);
    const booked = await db.one<{ booked_count: number }>(`select booked_count from pickup_slots where id = $1`, [before!.slot_id]);
    await transaction((q, after) => cancelByStudent(q, after, A.student, placed.orderId, "Changed my mind"));
    const o = await db.one<{ status: string; payment_status: string }>(`select status, payment_status from orders where id = $1`, [placed.orderId]);
    expect(o).toEqual({ status: "cancelled", payment_status: "refunded" });
    const refund = await db.one<{ status: string }>(`select status from refunds where order_id = $1`, [placed.orderId]);
    expect(refund!.status).toBe("processed");
    const after = await db.one<{ booked_count: number }>(`select booked_count from pickup_slots where id = $1`, [before!.slot_id]);
    expect(after!.booked_count).toBe(booked!.booked_count - 1);
    const token = await db.one<{ status: string }>(`select status from pickup_tokens where order_id = $1`, [placed.orderId]);
    expect(token!.status).toBe("revoked");
  });

  it("lets a student cancel an unaccepted order once its slot arrives, not before", async () => {
    const placed = await orderFrom(A.priya, "dakshin-express");
    // Outside the self-cancel window, slot still ahead: the student has to wait for the outlet.
    await db.query(`update orders set placed_at = now() - interval '10 minutes', scheduled_for = now() + interval '20 minutes' where id = $1`, [placed.orderId]);
    await expectAppError(transaction((q, after) => cancelByStudent(q, after, A.priya, placed.orderId, "Taking too long")), /Self-cancellation/);
    // The slot time arrives and the outlet still hasn't accepted: cancelling is allowed and refunds.
    await db.query(`update orders set scheduled_for = now() - interval '5 minutes' where id = $1`, [placed.orderId]);
    await transaction((q, after) => cancelByStudent(q, after, A.priya, placed.orderId, "Outlet never accepted"));
    const o = await db.one<{ status: string; payment_status: string }>(`select status, payment_status from orders where id = $1`, [placed.orderId]);
    expect(o).toEqual({ status: "cancelled", payment_status: "refunded" });
  });
});

describe("delivery journey", () => {
  it("runs assignment → handoff → OTP with attempt counting", async () => {
    await transaction(async (q) => q.query(`update orders set status = 'completed' where student_id = $1 and status not in ('cancelled','completed')`, [A.isha.id]));
    const placed = await orderFrom(A.isha, "dakshin-express", { fulfilment: "delivery" });
    for (const to of ["accepted", "preparing", "ready"] as const) await transaction((q, after) => merchantTransition(q, after, A.dakshin, placed.orderId, to));

    await transaction((q, after) => setOnline(q, after, A.rahul, true));
    const assignmentId = await transaction((q, after) => acceptFromPool(q, after, A.rahul, placed.orderId));
    // A second partner can't take the same job.
    const vikram = await actorByEmail(db, "arjun.d@grabbit.demo");
    await transaction((q, after) => setOnline(q, after, vikram, true));
    await expectAppError(transaction((q, after) => acceptFromPool(q, after, vikram, placed.orderId)));

    await transaction((q, after) => partnerAdvance(q, after, A.rahul, assignmentId, "at_merchant"));
    // OTP can't be used before reaching the customer.
    await expectAppError(transaction((q, after) => verifyDeliveryOtp(q, after, A.rahul, assignmentId, "0000")));

    const tok = await db.one<{ token: string }>(`select token from pickup_tokens where order_id = $1`, [placed.orderId]);
    const handoff = await transaction((q, after) => validatePickupCode(q, after, A.dakshin, qrPayload(tok!.token)));
    expect(handoff.kind).toBe("handed_to_partner");
    expect((await db.one<{ status: string }>(`select status from orders where id = $1`, [placed.orderId]))!.status).toBe("out_for_delivery");

    await transaction((q, after) => partnerAdvance(q, after, A.rahul, assignmentId, "en_route"));
    await transaction((q, after) => partnerAdvance(q, after, A.rahul, assignmentId, "at_customer"));

    const otp = await db.one<{ code: string }>(`select code from delivery_tokens where order_id = $1`, [placed.orderId]);
    const wrong = otp!.code === "1111" ? "2222" : "1111";
    const bad = await transaction((q, after) => verifyDeliveryOtp(q, after, A.rahul, assignmentId, wrong));
    expect(bad.ok).toBe(false);
    expect((await db.one<{ attempts: number }>(`select attempts from delivery_tokens where order_id = $1`, [placed.orderId]))!.attempts).toBe(1);

    const good = await transaction((q, after) => verifyDeliveryOtp(q, after, A.rahul, assignmentId, otp!.code));
    expect(good.ok).toBe(true);
    const o = await db.one<{ status: string }>(`select status from orders where id = $1`, [placed.orderId]);
    expect(o!.status).toBe("completed");
    const a = await db.one<{ status: string }>(`select status from delivery_assignments where id = $1`, [assignmentId]);
    expect(a!.status).toBe("delivered");
  });

  it("locks the OTP after too many wrong attempts", async () => {
    const live = await db.one<{ id: string; order_id: string }>(`select id, order_id from delivery_assignments where status = 'en_route' limit 1`);
    const partner = await db.one<{ email: string }>(`select p.email from delivery_assignments a join profiles p on p.id = a.partner_id where a.id = $1`, [live!.id]);
    const actor = await actorByEmail(db, partner!.email);
    await transaction((q, after) => partnerAdvance(q, after, actor, live!.id, "at_customer"));
    await transaction(async (q) => q.query(`update delivery_tokens set attempts = 5 where order_id = $1`, [live!.order_id]));
    const otp = await db.one<{ code: string }>(`select code from delivery_tokens where order_id = $1`, [live!.order_id]);
    await expectAppError(transaction((q, after) => verifyDeliveryOtp(q, after, actor, live!.id, otp!.code)), /Too many wrong attempts/);
  });
});

describe("admin", () => {
  it("approving a merchant publishes its outlet", async () => {
    const m = await db.one<{ id: string }>(`select id from merchants where business_name = 'Sharma Ji Chaat Corner'`);
    expect(await getOutletDetail(db, "sharma-ji-chaat-corner")).toBeNull();
    await transaction((q, after) => reviewMerchant(q, after, A.admin, m!.id, "approve"));
    const detail = await getOutletDetail(db, "sharma-ji-chaat-corner");
    expect(detail?.name).toBe("Sharma Ji Chaat Corner");
    const log = await db.one<{ n: number }>(`select count(*) as n from audit_logs where action = 'merchant.approve' and entity_id = $1`, [m!.id]);
    expect(log!.n).toBe(1);
  });

  it("rejection requires a reason", async () => {
    const m = await db.one<{ id: string }>(`select id from merchants where business_name = 'The Waffle Lab'`);
    await expectAppError(transaction((q, after) => reviewMerchant(q, after, A.admin, m!.id, "reject", "")), /reason/);
  });
});

describe("row level security", () => {
  it("students only see their own orders and tokens", async () => {
    const mine = await asUser(db, A.isha.id, (q) => q.query<{ student_id: string }>(`select student_id from orders`));
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((o) => o.student_id === A.isha.id)).toBe(true);
    const tokens = await asUser(db, A.isha.id, (q) => q.query<{ order_id: string }>(`select t.order_id from pickup_tokens t`));
    const own = await db.query<{ id: string }>(`select id from orders where student_id = $1`, [A.isha.id]);
    const ownIds = new Set(own.map((o) => o.id));
    expect(tokens.every((t) => ownIds.has(t.order_id))).toBe(true);
  });

  it("anonymous visitors see menus but no orders", async () => {
    const orders = await asUser(db, null, (q) => q.query(`select id from orders`));
    expect(orders).toHaveLength(0);
    const outlets = await asUser(db, null, (q) => q.query(`select id from outlets`));
    expect(outlets.length).toBeGreaterThan(0);
  });

  it("users can't promote themselves or write orders directly", async () => {
    await expect(asUser(db, A.isha.id, (q) => q.query(`update profiles set role = 'admin' where id = $1`, [A.isha.id]))).rejects.toThrow();
    await expect(asUser(db, A.isha.id, (q) => q.query(`update orders set total = 1 where student_id = $1`, [A.isha.id]))).resolves.toBeDefined();
    const changed = await db.one<{ n: number }>(`select count(*) as n from orders where student_id = $1 and total = 1`, [A.isha.id]);
    expect(changed!.n).toBe(0);
  });
});
