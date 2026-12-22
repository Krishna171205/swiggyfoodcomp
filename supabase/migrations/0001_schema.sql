-- =====================================================================
-- Grabbit Campus — core schema
-- Independent concept prototype. Supabase-compatible PostgreSQL.
--
-- Conventions
--   * UUID primary keys (gen_random_uuid, core since PG13)
--   * Money is numeric(10,2) in INR; never floating point in storage
--   * Every status column is a text + CHECK constraint (easy to evolve)
--   * created_at / updated_at timestamptz everywhere it matters
--   * profiles.id references auth.users(id) (Supabase Auth). The local
--     demo database ships a small shim of that table; see
--     src/server/db/local-supabase-shim.sql
-- =====================================================================

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Campus
-- ---------------------------------------------------------------------
create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  short_name text not null,
  city text not null,
  address text,
  timezone text not null default 'Asia/Kolkata',
  is_active boolean not null default true,
  opens_at time not null default '07:00',
  closes_at time not null default '23:59',
  delivery_enabled boolean not null default true,
  service_fee numeric(10,2) not null default 5 check (service_fee >= 0),
  max_active_orders_per_student int not null default 3 check (max_active_orders_per_student between 1 and 20),
  boundary jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id) on delete cascade,
  name text not null,
  description text,
  delivery_fee numeric(10,2) not null default 20 check (delivery_fee >= 0),
  eta_minutes int not null default 12 check (eta_minutes between 1 and 120),
  max_distance_m int not null default 1500 check (max_distance_m > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campus_id, name)
);

create table public.campus_locations (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id) on delete cascade,
  zone_id uuid references public.delivery_zones(id) on delete set null,
  name text not null,
  kind text not null check (kind in ('pickup_point','hostel','academic','food_court','gate','library','sports','admin')),
  description text,
  -- position on the simplified campus map, 0..100 on each axis (not GPS)
  map_x numeric(5,2) not null default 50,
  map_y numeric(5,2) not null default 50,
  is_pickup_point boolean not null default false,
  is_delivery_point boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (campus_id, name)
);

-- ---------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  phone text,
  role text not null default 'student' check (role in ('student','merchant','admin','delivery_partner')),
  status text not null default 'active' check (status in ('active','suspended')),
  student_id text,
  campus_id uuid references public.campuses(id),
  avatar_url text,
  notification_prefs jsonb not null default '{"order_updates": true, "offers": true, "campus_polls": true}',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  location_id uuid not null references public.campus_locations(id) on delete cascade,
  label text not null,
  note text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Merchants and outlets
-- ---------------------------------------------------------------------
create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  business_name text not null,
  contact_name text not null,
  email text not null,
  phone text not null,
  campus_id uuid not null references public.campuses(id),
  business_category text not null,
  proposed_location text,
  operating_hours text,
  fulfilment_methods text[] not null default '{pickup}',
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  commission_rate numeric(5,2) not null default 12.00 check (commission_rate between 0 and 50),
  rejection_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.outlets (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  campus_id uuid not null references public.campuses(id),
  location_id uuid references public.campus_locations(id) on delete set null,
  slug text not null unique,
  name text not null,
  tagline text,
  description text,
  cuisines text[] not null default '{}',
  banner_url text,
  brand_color text not null default '#FF6A13',
  rating numeric(2,1) not null default 4.2 check (rating between 0 and 5),
  rating_count int not null default 0,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  is_accepting_orders boolean not null default true,
  closed_until timestamptz,
  closure_note text,
  min_order_value numeric(10,2) not null default 0 check (min_order_value >= 0),
  packaging_fee numeric(10,2) not null default 0 check (packaging_fee >= 0),
  avg_prep_minutes int not null default 15 check (avg_prep_minutes between 1 and 180),
  slot_interval_minutes int not null default 10 check (slot_interval_minutes in (5,10,15,20,30)),
  max_orders_per_slot int not null default 8 check (max_orders_per_slot between 1 and 200),
  max_concurrent_preparing int not null default 6 check (max_concurrent_preparing between 1 and 100),
  supports_pickup boolean not null default true,
  supports_delivery boolean not null default true,
  accepts_cash boolean not null default false,
  batch_kitchen_enabled boolean not null default true,
  batch_window_minutes int not null default 10 check (batch_window_minutes between 5 and 60),
  is_featured boolean not null default false,
  is_demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (supports_pickup or supports_delivery)
);

create table public.outlet_hours (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 1 and 7), -- ISO: 1 = Monday
  opens time not null,
  closes time not null, -- closes < opens means the outlet runs past midnight
  is_closed boolean not null default false,
  unique (outlet_id, day_of_week)
);

create table public.outlet_staff (
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  staff_role text not null default 'owner' check (staff_role in ('owner','manager','staff')),
  created_at timestamptz not null default now(),
  primary key (outlet_id, profile_id)
);

-- ---------------------------------------------------------------------
-- Menus
-- ---------------------------------------------------------------------
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (outlet_id, name)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  category_id uuid references public.menu_categories(id) on delete set null,
  name text not null,
  description text,
  price numeric(10,2) not null check (price >= 0),
  image_url text,
  is_veg boolean not null default true,
  food_category text not null check (food_category in ('north_indian','south_indian','chinese','burgers','pizza','sandwiches','snacks','beverages','desserts','healthy')),
  tags text[] not null default '{}',
  prep_minutes int not null default 10 check (prep_minutes between 1 and 120),
  is_available boolean not null default true,
  sold_out_until timestamptz,
  archived_at timestamptz,
  sort_order int not null default 0,
  rating numeric(2,1) check (rating between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.menu_item_variants (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null check (price >= 0), -- absolute price of this variant
  is_default boolean not null default false,
  sort_order int not null default 0
);

create table public.menu_item_addons (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  is_veg boolean not null default true,
  is_available boolean not null default true,
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------
-- Promotions (before orders, which reference them)
-- ---------------------------------------------------------------------
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and length(code) between 3 and 24),
  title text not null,
  description text,
  discount_type text not null check (discount_type in ('percent','flat')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  max_discount numeric(10,2) check (max_discount is null or max_discount > 0),
  min_order_value numeric(10,2) not null default 0 check (min_order_value >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  usage_limit_total int check (usage_limit_total is null or usage_limit_total > 0),
  usage_limit_per_user int not null default 1 check (usage_limit_per_user > 0),
  campus_id uuid references public.campuses(id) on delete cascade,
  outlet_id uuid references public.outlets(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (ends_at is null or ends_at > starts_at)
);

-- ---------------------------------------------------------------------
-- Cart (server-persisted so prices are always re-read from the menu)
-- ---------------------------------------------------------------------
create table public.carts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.carts(user_id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  variant_id uuid references public.menu_item_variants(id) on delete cascade,
  addon_ids uuid[] not null default '{}',
  quantity int not null check (quantity between 1 and 20),
  instructions text check (instructions is null or length(instructions) <= 200),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Smart Slots: one row per (outlet, slot start). booked_count <= capacity
-- is enforced by the database, so concurrent checkouts cannot overbook.
-- ---------------------------------------------------------------------
create table public.pickup_slots (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  slot_start timestamptz not null,
  capacity int not null check (capacity >= 0),
  booked_count int not null default 0 check (booked_count >= 0),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (outlet_id, slot_start),
  check (booked_count <= capacity)
);

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  student_id uuid not null references public.profiles(id),
  outlet_id uuid not null references public.outlets(id),
  campus_id uuid not null references public.campuses(id),
  fulfilment text not null check (fulfilment in ('pickup','delivery')),
  status text not null default 'placed' check (status in ('placed','accepted','preparing','ready','out_for_delivery','completed','cancelled')),
  slot_id uuid references public.pickup_slots(id),
  scheduled_for timestamptz not null,
  is_asap boolean not null default false,
  pickup_location_id uuid references public.campus_locations(id),
  delivery_location_id uuid references public.campus_locations(id),
  delivery_zone_id uuid references public.delivery_zones(id),
  delivery_note text,
  estimated_delivery_at timestamptz,
  subtotal numeric(10,2) not null check (subtotal >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),            -- promotion discount
  meal_pass_discount numeric(10,2) not null default 0 check (meal_pass_discount >= 0),
  packaging_fee numeric(10,2) not null default 0 check (packaging_fee >= 0),
  service_fee numeric(10,2) not null default 0 check (service_fee >= 0),
  delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0),
  tax numeric(10,2) not null default 0 check (tax >= 0),
  coins_redeemed int not null default 0 check (coins_redeemed >= 0),
  total numeric(10,2) not null check (total >= 0),
  promotion_id uuid references public.promotions(id),
  payment_method text not null check (payment_method in ('demo_upi','demo_card','cash')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','refund_requested','refunded','failed')),
  special_instructions text check (special_instructions is null or length(special_instructions) <= 300),
  idempotency_key text not null,
  cancel_reason text,
  cancelled_by_role text check (cancelled_by_role is null or cancelled_by_role in ('student','merchant','admin','system')),
  placed_at timestamptz not null default now(),
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  out_for_delivery_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  rating smallint check (rating is null or rating between 1 and 5),
  review text,
  is_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, idempotency_key),
  check (fulfilment = 'pickup' or delivery_location_id is not null),
  check (status <> 'out_for_delivery' or fulfilment = 'delivery')
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  item_name text not null,
  variant_name text,
  is_veg boolean not null default true,
  food_category text,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity int not null check (quantity between 1 and 20),
  line_total numeric(10,2) not null check (line_total >= 0),
  instructions text
);

create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  addon_id uuid references public.menu_item_addons(id) on delete set null,
  name text not null,
  price numeric(10,2) not null check (price >= 0)
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid references public.profiles(id),
  actor_role text,
  note text,
  created_at timestamptz not null default now()
);

-- QR pickup token. The QR encodes `token`; staff can also type `short_code`.
-- Single use: status moves active -> used exactly once (guarded update).
create table public.pickup_tokens (
  order_id uuid primary key references public.orders(id) on delete cascade,
  token text not null unique,
  short_code text not null unique,
  status text not null default 'active' check (status in ('active','used','revoked')),
  used_at timestamptz,
  used_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method text not null check (method in ('demo_upi','demo_card','cash')),
  provider text not null default 'demo_simulated',
  status text not null check (status in ('pending','succeeded','failed','refunded')),
  amount numeric(10,2) not null check (amount >= 0),
  reference text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  payment_id uuid references public.payments(id),
  amount numeric(10,2) not null check (amount >= 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested','approved','rejected','processed')),
  requested_by uuid references public.profiles(id),
  processed_by uuid references public.profiles(id),
  note text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  discount_amount numeric(10,2) not null check (discount_amount >= 0),
  status text not null default 'applied' check (status in ('applied','reversed')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Delivery
-- ---------------------------------------------------------------------
create table public.delivery_partners (
  id uuid primary key references public.profiles(id) on delete cascade,
  campus_id uuid not null references public.campuses(id),
  vehicle_type text not null default 'bicycle' check (vehicle_type in ('bicycle','ev_scooter','on_foot')),
  is_online boolean not null default false,
  last_online_at timestamptz,
  rating numeric(2,1) not null default 4.8,
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now()
);

create table public.delivery_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  partner_id uuid not null references public.delivery_partners(id),
  status text not null default 'assigned' check (status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer','delivered','declined','cancelled','failed')),
  source text not null default 'admin' check (source in ('admin','self_accept','system')),
  assigned_by uuid references public.profiles(id),
  earnings numeric(10,2) not null default 0 check (earnings >= 0),
  distance_m int not null default 0,
  decline_reason text,
  cancel_reason text,
  failure_reason text,
  sim_progress int not null default 0 check (sim_progress between 0 and 100),
  assigned_at timestamptz not null default now(),
  accepted_at timestamptz,
  at_merchant_at timestamptz,
  picked_up_at timestamptz,
  en_route_at timestamptz,
  at_customer_at timestamptz,
  delivered_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one live (or successfully delivered) assignment per order:
-- blocks double assignment and duplicate completion at the database level.
create unique index delivery_assignments_one_live_per_order
  on public.delivery_assignments(order_id)
  where status in ('assigned','accepted','at_merchant','picked_up','en_route','at_customer','delivered');

-- A partner carries one accepted job at a time in this prototype.
create unique index delivery_assignments_one_active_per_partner
  on public.delivery_assignments(partner_id)
  where status in ('accepted','at_merchant','picked_up','en_route','at_customer');

create table public.delivery_status_history (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.delivery_assignments(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid references public.profiles(id),
  actor_role text,
  note text,
  created_at timestamptz not null default now()
);

-- Delivery handoff OTP. Visible only to the student who placed the order;
-- verified server-side with an attempt limit.
create table public.delivery_tokens (
  order_id uuid primary key references public.orders(id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  attempts int not null default 0,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Meal Pass, rewards
-- ---------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'meal_pass_monthly' check (plan in ('meal_pass_monthly')),
  status text not null default 'active' check (status in ('active','cancelled','expired')),
  price numeric(10,2) not null default 99,
  started_at timestamptz not null default now(),
  renews_at timestamptz not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index subscriptions_one_active_per_user on public.subscriptions(user_id) where status = 'active';

create table public.rewards_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  kind text not null check (kind in ('earn','redeem','bonus','reversal')),
  coins int not null,
  description text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Administration
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  order_id uuid references public.orders(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.favourite_outlets (
  user_id uuid not null references public.profiles(id) on delete cascade,
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, outlet_id)
);

create table public.favourite_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, menu_item_id)
);

create table public.campus_polls (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses(id) on delete cascade,
  question text not null,
  is_active boolean not null default true,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.campus_polls(id) on delete cascade,
  label text not null,
  sort_order int not null default 0
);

create table public.poll_votes (
  poll_id uuid not null references public.campus_polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

-- ---------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------
create index orders_outlet_status_idx on public.orders(outlet_id, status);
create index orders_student_created_idx on public.orders(student_id, created_at desc);
create index orders_campus_created_idx on public.orders(campus_id, created_at desc);
create index orders_scheduled_idx on public.orders(outlet_id, scheduled_for);
create index orders_status_idx on public.orders(status);
create index order_items_order_idx on public.order_items(order_id);
create index order_status_history_order_idx on public.order_status_history(order_id, created_at);
create index menu_items_outlet_idx on public.menu_items(outlet_id) where archived_at is null;
create index menu_items_category_idx on public.menu_items(food_category);
create index outlets_campus_idx on public.outlets(campus_id, status);
create index pickup_slots_outlet_idx on public.pickup_slots(outlet_id, slot_start);
create index delivery_assignments_partner_idx on public.delivery_assignments(partner_id, status);
create index delivery_assignments_order_idx on public.delivery_assignments(order_id);
create index delivery_status_history_assignment_idx on public.delivery_status_history(assignment_id, created_at);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);
create index rewards_user_idx on public.rewards_transactions(user_id, created_at desc);
create index promotion_redemptions_promo_idx on public.promotion_redemptions(promotion_id, user_id);
create index payments_order_idx on public.payments(order_id);
create index refunds_order_idx on public.refunds(order_id);

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
create trigger campuses_updated before update on public.campuses for each row execute function public.set_updated_at();
create trigger delivery_zones_updated before update on public.delivery_zones for each row execute function public.set_updated_at();
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger merchants_updated before update on public.merchants for each row execute function public.set_updated_at();
create trigger outlets_updated before update on public.outlets for each row execute function public.set_updated_at();
create trigger menu_items_updated before update on public.menu_items for each row execute function public.set_updated_at();
create trigger promotions_updated before update on public.promotions for each row execute function public.set_updated_at();
create trigger orders_updated before update on public.orders for each row execute function public.set_updated_at();
create trigger payments_updated before update on public.payments for each row execute function public.set_updated_at();
create trigger delivery_assignments_updated before update on public.delivery_assignments for each row execute function public.set_updated_at();
