import { z } from "zod";
import { ROLES } from "./constants";

/**
 * Runtime schemas for admin inputs. Shared by the forms (React Hook Form +
 * zodResolver) and the server actions, which re-parse every payload because
 * a server action is a public endpoint. Services still enforce business
 * rules (state transitions, uniqueness) on top of these shapes.
 */

const blankToNull = (v: unknown) => (v === "" || v === undefined || v === null || (typeof v === "number" && Number.isNaN(v)) ? null : v);
const optText = (max: number) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), z.string().trim().max(max).nullable());
const id = z.uuid();
const optId = z.preprocess(blankToNull, z.uuid().nullable());
const num = (min: number, max: number, msg: string) => z.coerce.number({ error: msg }).min(min, msg).max(max, msg);
const optNum = (min: number, max: number, msg: string) => z.preprocess(blankToNull, z.coerce.number({ error: msg }).min(min, msg).max(max, msg).nullable());

export const roleSchema = z.enum(ROLES);

export const promotionSchema = z
  .object({
    id: id.optional(),
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,24}$/, "Code must be 3–24 letters or digits, no spaces."),
    title: z.string().trim().min(2, "Give the offer a title.").max(80),
    description: optText(240),
    discountType: z.enum(["percent", "flat"]),
    discountValue: num(1, 1000, "Discount must be between 1 and 1000."),
    maxDiscount: optNum(1, 1000, "Max discount must be between ₹1 and ₹1000."),
    minOrderValue: num(0, 5000, "Minimum order must be ₹0–5000."),
    startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Choose a start date and time."),
    endsAt: z.preprocess(blankToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Choose a valid end date.").nullable()),
    usageLimitTotal: optNum(1, 100000, "Total limit must be at least 1."),
    usageLimitPerUser: num(1, 100, "Per-student limit must be 1–100."),
    outletId: optId,
    campusId: optId,
    isActive: z.boolean(),
  })
  .refine((p) => p.discountType !== "percent" || p.discountValue <= 100, { path: ["discountValue"], message: "Percent discounts can't exceed 100%." })
  .refine((p) => !p.endsAt || p.endsAt > p.startsAt, { path: ["endsAt"], message: "End must be after the start." });
export type PromotionForm = z.input<typeof promotionSchema>;
export type PromotionValues = z.output<typeof promotionSchema>;

export const outletPolicySchema = z
  .object({
    status: z.enum(["active", "suspended"]),
    isFeatured: z.boolean(),
    isAcceptingOrders: z.boolean(),
    locationId: optId,
    maxOrdersPerSlot: num(1, 200, "Orders per slot must be 1–200."),
    maxConcurrentPreparing: num(1, 100, "Kitchen capacity must be 1–100."),
    slotIntervalMinutes: z.coerce.number().refine((n) => [5, 10, 15, 20, 30].includes(n), "Slot interval must be 5, 10, 15, 20 or 30."),
    supportsPickup: z.boolean(),
    supportsDelivery: z.boolean(),
    acceptsCash: z.boolean(),
    batchKitchenEnabled: z.boolean(),
  })
  .partial();

export const newOutletSchema = z.object({
  merchantId: id,
  name: z.string().trim().min(2, "Outlet name is required.").max(60),
  locationId: optId,
  cuisines: z.array(z.string().trim().min(1).max(30)).max(8),
});

export const campusSchema = z.object({
  id: id.optional(),
  code: z.string().trim().min(2, "Code is required.").max(12),
  name: z.string().trim().min(2, "Name is required.").max(120),
  shortName: z.string().trim().min(1, "Short name is required.").max(30),
  city: z.string().trim().min(1, "City is required.").max(60),
  address: optText(200),
  isActive: z.boolean(),
  opensAt: z.string().regex(/^\d{2}:\d{2}/, "Use HH:MM."),
  closesAt: z.string().regex(/^\d{2}:\d{2}/, "Use HH:MM."),
  deliveryEnabled: z.boolean(),
  serviceFee: num(0, 100, "Service fee must be ₹0–100."),
  maxActiveOrders: num(1, 20, "Active-order limit must be 1–20."),
});

export const zoneSchema = z.object({
  id: id.optional(),
  campusId: id,
  name: z.string().trim().min(1, "Zone name is required.").max(60),
  description: optText(200),
  deliveryFee: num(0, 200, "Delivery fee must be ₹0–200."),
  etaMinutes: num(1, 120, "ETA must be 1–120 minutes."),
  maxDistanceM: num(50, 20000, "Distance must be 50–20,000 m."),
  isActive: z.boolean(),
});

export const LOCATION_KINDS = ["pickup_point", "hostel", "academic", "food_court", "gate", "library", "sports", "admin"] as const;
export const locationSchema = z.object({
  id: id.optional(),
  campusId: id,
  zoneId: optId,
  name: z.string().trim().min(1, "Location name is required.").max(80),
  kind: z.enum(LOCATION_KINDS),
  description: optText(200),
  mapX: num(0, 100, "Map position must be 0–100."),
  mapY: num(0, 100, "Map position must be 0–100."),
  isPickupPoint: z.boolean(),
  isDeliveryPoint: z.boolean(),
  isActive: z.boolean(),
});

export const settingsSchema = z.record(z.string(), z.union([z.number(), z.boolean()]));
