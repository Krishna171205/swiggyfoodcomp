/**
 * Platform configuration. Values live in the platform_settings table and
 * are edited at /admin/settings; these defaults apply until an admin
 * changes them (and document what each knob means).
 */
export const DEFAULT_SETTINGS = {
  platform_commission_pct: 12,
  default_prep_buffer_min: 5,
  pickup_slot_interval_min: 10,
  default_service_fee: 5,
  default_delivery_fee: 20,
  delivery_max_distance_m: 2000,
  max_orders_per_slot: 8,
  student_cancel_window_min: 3,
  tax_rate_pct: 5,
  rewards_earn_pct: 5,
  rewards_max_redeem_pct: 20,
  meal_pass_price: 99,
  meal_pass_discount_pct: 10,
  meal_pass_max_discount: 40,
  partner_base_pay: 25,
  slot_horizon_min: 360,
  demo_mode: true,
  demo_relax_hours: true,
  batch_kitchen_default: true,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
export type Settings = { -readonly [K in SettingKey]: (typeof DEFAULT_SETTINGS)[K] extends boolean ? boolean : number };

export const SETTING_META: Record<SettingKey, { label: string; help: string; unit?: string; group: "Money" | "Kitchen & slots" | "Orders" | "Delivery" | "Rewards" | "Demo"; min?: number; max?: number }> = {
  platform_commission_pct: { label: "Platform commission", help: "Default share of food value retained by the platform (estimate, demo).", unit: "%", group: "Money", min: 0, max: 50 },
  default_service_fee: { label: "Default service fee", help: "Per-order platform fee charged to students (campus can override).", unit: "₹", group: "Money", min: 0, max: 100 },
  tax_rate_pct: { label: "GST on food", help: "Applied to food value after discounts.", unit: "%", group: "Money", min: 0, max: 28 },
  default_prep_buffer_min: { label: "Preparation buffer", help: "Added to prep time before the first bookable slot.", unit: "min", group: "Kitchen & slots", min: 0, max: 60 },
  pickup_slot_interval_min: { label: "Default slot interval", help: "Slot length for new outlets (5/10/15/20/30).", unit: "min", group: "Kitchen & slots", min: 5, max: 30 },
  max_orders_per_slot: { label: "Default max orders per slot", help: "Capacity for new outlets; each outlet can tune its own.", group: "Kitchen & slots", min: 1, max: 200 },
  slot_horizon_min: { label: "Booking horizon", help: "How far ahead students can schedule.", unit: "min", group: "Kitchen & slots", min: 30, max: 1440 },
  batch_kitchen_default: { label: "Batch Kitchen for new outlets", help: "Suggest compatible-order batches to merchants by default.", group: "Kitchen & slots" },
  student_cancel_window_min: { label: "Student self-cancel window", help: "Minutes after ordering a student may cancel, only while the outlet hasn't accepted.", unit: "min", group: "Orders", min: 0, max: 60 },
  default_delivery_fee: { label: "Default delivery fee", help: "Used when a zone has no fee configured.", unit: "₹", group: "Delivery", min: 0, max: 200 },
  delivery_max_distance_m: { label: "Delivery distance limit", help: "Orders beyond this distance from the outlet can't choose delivery.", unit: "m", group: "Delivery", min: 100, max: 10000 },
  partner_base_pay: { label: "Partner base pay", help: "Per-delivery base earning shown to partners (demo).", unit: "₹", group: "Delivery", min: 0, max: 200 },
  rewards_earn_pct: { label: "Coins earned", help: "Coins credited per ₹100 of food on completed orders.", unit: "%", group: "Rewards", min: 0, max: 20 },
  rewards_max_redeem_pct: { label: "Max coin redemption", help: "Share of the food bill payable with coins.", unit: "%", group: "Rewards", min: 0, max: 100 },
  meal_pass_price: { label: "Meal Pass price", help: "Monthly price of the concept Meal Pass (simulated).", unit: "₹", group: "Rewards", min: 0, max: 999 },
  meal_pass_discount_pct: { label: "Meal Pass discount", help: "Discount on every order for Meal Pass members.", unit: "%", group: "Rewards", min: 0, max: 50 },
  meal_pass_max_discount: { label: "Meal Pass discount cap", help: "Maximum Meal Pass discount per order.", unit: "₹", group: "Rewards", min: 0, max: 500 },
  demo_mode: { label: "Demo mode", help: "Shows one-click demo logins and the demo-data banner.", group: "Demo" },
  demo_relax_hours: { label: "Relax opening hours", help: "Treat outlets as open at any hour so the demo works around the clock. Manual open/close still applies.", group: "Demo" },
};
