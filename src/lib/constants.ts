export const ROLES = ["student", "merchant", "admin", "delivery_partner"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  student: "Student",
  merchant: "Merchant",
  admin: "Admin",
  delivery_partner: "Delivery partner",
};

/** Where each role lands after login. */
export const ROLE_HOME: Record<Role, string> = {
  student: "/",
  merchant: "/merchant",
  admin: "/admin",
  delivery_partner: "/delivery",
};

export const FOOD_CATEGORIES = [
  { id: "north_indian", label: "North Indian", image: "/images/food/veg-thali.jpg" },
  { id: "south_indian", label: "South Indian", image: "/images/food/masala-dosa.jpg" },
  { id: "chinese", label: "Chinese", image: "/images/food/veg-hakka-noodles.jpg" },
  { id: "burgers", label: "Burgers", image: "/images/food/double-smash-burger.jpg" },
  { id: "pizza", label: "Pizza", image: "/images/food/margherita.jpg" },
  { id: "sandwiches", label: "Sandwiches", image: "/images/food/club-sandwich.jpg" },
  { id: "snacks", label: "Snacks", image: "/images/food/samosa.jpg" },
  { id: "beverages", label: "Beverages", image: "/images/food/iced-mocha.jpg" },
  { id: "desserts", label: "Desserts", image: "/images/food/brownie-sundae.jpg" },
  { id: "healthy", label: "Healthy", image: "/images/food/chicken-salad-bowl.jpg" },
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number]["id"];
export const FOOD_CATEGORY_IDS = FOOD_CATEGORIES.map((c) => c.id) as unknown as readonly [FoodCategory, ...FoodCategory[]];
export const foodCategoryLabel = (id: string) => FOOD_CATEGORIES.find((c) => c.id === id)?.label ?? id;

export const ITEM_TAGS = ["bestseller", "budget", "combo", "new", "spicy", "chef_special", "fast"] as const;
export const TAG_LABEL: Record<string, string> = {
  bestseller: "Bestseller",
  budget: "Budget pick",
  combo: "Combo",
  new: "New",
  spicy: "Spicy",
  chef_special: "Chef's special",
  fast: "Quick bite",
};

export const ORDER_STATUSES = ["placed", "accepted", "preparing", "ready", "out_for_delivery", "completed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const FULFILMENTS = ["pickup", "delivery"] as const;
export type Fulfilment = (typeof FULFILMENTS)[number];

export const PAYMENT_METHODS = ["demo_upi", "demo_card", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  demo_upi: "UPI (simulated)",
  demo_card: "Card (simulated)",
  cash: "Pay at counter",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  paid: "Paid (simulated)",
  refund_requested: "Refund requested",
  refunded: "Refunded (simulated)",
  failed: "Failed",
};

export const DELIVERY_STATUSES = [
  "assigned",
  "accepted",
  "at_merchant",
  "picked_up",
  "en_route",
  "at_customer",
  "delivered",
  "declined",
  "cancelled",
  "failed",
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  assigned: "Assigned",
  accepted: "Accepted",
  at_merchant: "At outlet",
  picked_up: "Picked up",
  en_route: "On the way",
  at_customer: "Reached you",
  delivered: "Delivered",
  declined: "Declined",
  cancelled: "Cancelled",
  failed: "Failed",
};

export const CANCEL_REASONS_MERCHANT = [
  "Item out of stock",
  "Kitchen at capacity",
  "Outlet closing early",
  "Unable to meet the pickup time",
  "Other",
] as const;

export const DECLINE_REASONS_PARTNER = ["Too far for me right now", "Finishing my shift", "Vehicle issue", "Other"] as const;
export const FAILURE_REASONS = ["Customer unavailable", "Wrong or unreachable location", "Order damaged in transit", "Other"] as const;

export const LOCATION_KIND_LABEL: Record<string, string> = {
  pickup_point: "Pickup point",
  hostel: "Hostel",
  academic: "Academic block",
  food_court: "Food court",
  gate: "Gate",
  library: "Library",
  sports: "Sports",
  admin: "Admin block",
};

export const DEMO_PASSWORD_HINT = "Demo accounts share the documented password in README.md";
