"use server";

import { cookies } from "next/headers";
import { actorFor, getActor } from "@/server/auth/session";
import { run } from "@/server/action";
import { transaction } from "@/server/services/tx";
import { getDb } from "@/server/db";
import { badRequest } from "@/server/errors";
import { addToCart, adjustItemQuantity, cartSummary, clearCart, setLineQuantity, type AddToCartInput } from "@/server/services/cart";
import { placeOrder, quote, type PlaceOrderInput, type QuoteInput } from "@/server/services/checkout";
import { cancelByStudent, createSupportTicket, rateOrder, requestRefund } from "@/server/services/orders";
import {
  addAddress, cancelMealPass, listNotifications, markNotificationsRead, removeAddress, unreadCount, setDefaultAddress, subscribeMealPass, toggleFavouriteItem, toggleFavouriteOutlet, updateProfile, votePoll,
} from "@/server/services/student";

const student = () => actorFor(["student"]);

// ---------------- campus ----------------
export async function setCampusAction(campusId: string) {
  return run(async () => {
    const db = await getDb();
    const ok = await db.one(`select 1 from campuses where id = $1 and is_active`, [campusId]);
    if (!ok) throw badRequest("Choose an active campus.");
    (await cookies()).set("gc_campus", campusId, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    const actor = await getActor();
    if (actor?.role === "student") await db.query(`update profiles set campus_id = $2 where id = $1`, [actor.id, campusId]);
  });
}

// ---------------- cart ----------------
export async function addToCartAction(input: AddToCartInput) {
  return run(async () => {
    const a = await student();
    await transaction((q) => addToCart(q, a, input));
    return cartSummary(await getDb(), a.id);
  });
}

export async function setLineQuantityAction(lineId: string, quantity: number) {
  return run(async () => {
    const a = await student();
    await transaction((q) => setLineQuantity(q, a, lineId, quantity));
  });
}

export async function adjustItemAction(menuItemId: string, delta: number) {
  return run(async () => {
    const a = await student();
    await transaction((q) => adjustItemQuantity(q, a, menuItemId, delta));
  });
}

export async function clearCartAction() {
  return run(async () => {
    const a = await student();
    await transaction((q) => clearCart(q, a));
  });
}

// ---------------- checkout ----------------
export async function quoteAction(input: QuoteInput) {
  return run(async () => {
    const a = await student();
    return quote(await getDb(), a, input);
  }, { refresh: false });
}

export async function placeOrderAction(input: PlaceOrderInput) {
  return run(async () => {
    const a = await student();
    return placeOrder(a, input);
  }, { refresh: false });
}

// ---------------- orders ----------------
export async function cancelOrderAction(orderId: string, reason: string) {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => cancelByStudent(q, after, a, orderId, reason));
  }, { message: "Order cancelled. Any simulated payment was refunded." });
}

export async function rateOrderAction(orderId: string, rating: number, review: string | null) {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => rateOrder(q, after, a, orderId, rating, review));
  }, { message: "Thanks for the rating!" });
}

export async function requestRefundAction(orderId: string, reason: string) {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => requestRefund(q, after, a, orderId, reason));
  }, { message: "Refund requested. Campus support will review it." });
}

export async function supportAction(input: { orderId?: string | null; subject: string; message: string }) {
  return run(async () => {
    const a = await actorFor();
    await transaction((q, after) => createSupportTicket(q, after, a, input));
  }, { message: "Support request sent." });
}

// ---------------- favourites ----------------
export async function toggleFavouriteOutletAction(outletId: string) {
  return run(async () => {
    const a = await student();
    return transaction((q) => toggleFavouriteOutlet(q, a, outletId));
  });
}

export async function toggleFavouriteItemAction(itemId: string) {
  return run(async () => {
    const a = await student();
    return transaction((q) => toggleFavouriteItem(q, a, itemId));
  });
}

// ---------------- notifications (any role) ----------------
export async function markNotificationsReadAction(id?: string | null) {
  return run(async () => {
    const a = await actorFor();
    await transaction((q) => markNotificationsRead(q, a, id));
  });
}

// ---------------- profile ----------------
export async function updateProfileAction(input: { fullName: string; phone: string | null; studentId: string | null; campusId: string | null; notificationPrefs?: Record<string, boolean> }) {
  return run(async () => {
    const a = await student();
    await transaction((q) => updateProfile(q, a, input));
  }, { message: "Profile saved." });
}

export async function addAddressAction(input: { locationId: string; label: string; note: string | null; makeDefault: boolean }) {
  return run(async () => {
    const a = await student();
    await transaction((q) => addAddress(q, a, input));
  }, { message: "Drop point saved." });
}

export async function removeAddressAction(id: string) {
  return run(async () => {
    const a = await student();
    await transaction((q) => removeAddress(q, a, id));
  });
}

export async function setDefaultAddressAction(id: string) {
  return run(async () => {
    const a = await student();
    await transaction((q) => setDefaultAddress(q, a, id));
  });
}

// ---------------- rewards ----------------
export async function subscribeMealPassAction() {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => subscribeMealPass(q, after, a));
  }, { message: "Meal Pass activated (simulated payment — nothing charged)." });
}

export async function cancelMealPassAction() {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => cancelMealPass(q, after, a));
  }, { message: "Meal Pass cancelled." });
}

export async function votePollAction(pollId: string, optionId: string) {
  return run(async () => {
    const a = await student();
    await transaction((q, after) => votePoll(q, after, a, pollId, optionId));
  }, { message: "Vote counted." });
}

export async function listNotificationsAction() {
  return run(async () => {
    const a = await actorFor();
    const db = await getDb();
    const [items, unread] = await Promise.all([listNotifications(db, a.id, 20), unreadCount(db, a.id)]);
    return { items, unread };
  }, { refresh: false });
}
