-- =====================================================================
-- Grabbit Campus — Row Level Security
--
-- Threat model
--   The browser only ever holds the anon key (Supabase mode) and the
--   user's own session. Anything a client can reach directly (PostgREST,
--   Realtime) is filtered by these policies.
--
--   Money and state live behind the server: there are NO client insert /
--   update policies on orders, payments, pickup/delivery tokens, slots or
--   assignments. Checkout, status transitions, QR validation and OTP checks
--   run in server code that re-reads prices from the menu, validates state
--   transitions and writes with a privileged connection that never reaches
--   the browser. RLS is the second wall, not the only one.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper predicates. SECURITY DEFINER so policies can consult profiles
-- and staff tables without recursive RLS evaluation.
-- ---------------------------------------------------------------------
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'admin', false)
$$;

create or replace function public.is_outlet_staff(target_outlet uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.outlet_staff s
    join public.profiles p on p.id = s.profile_id and p.status = 'active'
    where s.outlet_id = target_outlet and s.profile_id = auth.uid()
  )
$$;

create or replace function public.owns_order(target_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders o where o.id = target_order and o.student_id = auth.uid())
$$;

create or replace function public.order_outlet(target_order uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select outlet_id from public.orders where id = target_order
$$;

-- Partner currently assigned to an order (any live or completed assignment).
create or replace function public.is_assigned_partner(target_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.delivery_assignments a
    where a.order_id = target_order and a.partner_id = auth.uid()
      and a.status not in ('declined','cancelled')
  )
$$;

-- Partner who is on the way to collect (may see the handoff QR).
create or replace function public.partner_can_collect(target_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.delivery_assignments a
    where a.order_id = target_order and a.partner_id = auth.uid()
      and a.status in ('accepted','at_merchant')
  )
$$;

create or replace function public.can_see_order(target_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
    where o.id = target_order
      and (
        o.student_id = auth.uid()
        or public.is_outlet_staff(o.outlet_id)
        or public.is_admin()
        or exists (
          select 1 from public.delivery_assignments a
          where a.order_id = o.id and a.partner_id = auth.uid()
            and a.status not in ('declined','cancelled')
        )
      )
  )
$$;

-- ---------------------------------------------------------------------
-- Enable RLS on every table
-- ---------------------------------------------------------------------
alter table public.campuses enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.campus_locations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_addresses enable row level security;
alter table public.merchants enable row level security;
alter table public.outlets enable row level security;
alter table public.outlet_hours enable row level security;
alter table public.outlet_staff enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_variants enable row level security;
alter table public.menu_item_addons enable row level security;
alter table public.promotions enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.pickup_slots enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_addons enable row level security;
alter table public.order_status_history enable row level security;
alter table public.pickup_tokens enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;
alter table public.promotion_redemptions enable row level security;
alter table public.delivery_partners enable row level security;
alter table public.delivery_assignments enable row level security;
alter table public.delivery_status_history enable row level security;
alter table public.delivery_tokens enable row level security;
alter table public.subscriptions enable row level security;
alter table public.rewards_transactions enable row level security;
alter table public.platform_settings enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.favourite_outlets enable row level security;
alter table public.favourite_items enable row level security;
alter table public.campus_polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

-- ---------------------------------------------------------------------
-- Public catalogue: campuses, locations, zones, active outlets and menus
-- ---------------------------------------------------------------------
create policy campuses_read on public.campuses for select to anon, authenticated
  using (is_active or public.is_admin());
create policy zones_read on public.delivery_zones for select to anon, authenticated
  using (is_active or public.is_admin());
create policy locations_read on public.campus_locations for select to anon, authenticated
  using (is_active or public.is_admin());

create policy outlets_read on public.outlets for select to anon, authenticated
  using (status = 'active' or public.is_outlet_staff(id) or public.is_admin());
-- Merchants edit their own outlet's operational settings. Commission,
-- status and ownership are changed only by admin server actions.
create policy outlets_staff_update on public.outlets for update to authenticated
  using (public.is_outlet_staff(id)) with check (public.is_outlet_staff(id));

create policy outlet_hours_read on public.outlet_hours for select to anon, authenticated using (true);
create policy outlet_hours_staff_write on public.outlet_hours for all to authenticated
  using (public.is_outlet_staff(outlet_id)) with check (public.is_outlet_staff(outlet_id));

create policy outlet_staff_read on public.outlet_staff for select to authenticated
  using (profile_id = auth.uid() or public.is_admin());

create policy menu_categories_read on public.menu_categories for select to anon, authenticated using (true);
create policy menu_categories_staff_write on public.menu_categories for all to authenticated
  using (public.is_outlet_staff(outlet_id)) with check (public.is_outlet_staff(outlet_id));

create policy menu_items_read on public.menu_items for select to anon, authenticated
  using (archived_at is null or public.is_outlet_staff(outlet_id) or public.is_admin());
create policy menu_items_staff_write on public.menu_items for all to authenticated
  using (public.is_outlet_staff(outlet_id)) with check (public.is_outlet_staff(outlet_id));

create policy variants_read on public.menu_item_variants for select to anon, authenticated using (true);
create policy variants_staff_write on public.menu_item_variants for all to authenticated
  using (public.is_outlet_staff((select outlet_id from public.menu_items i where i.id = item_id)))
  with check (public.is_outlet_staff((select outlet_id from public.menu_items i where i.id = item_id)));

create policy addons_read on public.menu_item_addons for select to anon, authenticated using (true);
create policy addons_staff_write on public.menu_item_addons for all to authenticated
  using (public.is_outlet_staff((select outlet_id from public.menu_items i where i.id = item_id)))
  with check (public.is_outlet_staff((select outlet_id from public.menu_items i where i.id = item_id)));

-- Promotions: shoppers see live campaigns; admins see everything.
create policy promotions_read on public.promotions for select to anon, authenticated
  using ((is_active and (ends_at is null or ends_at > now())) or public.is_admin());

-- Slot capacity is public (it is what the checkout shows); writes are server-only.
create policy pickup_slots_read on public.pickup_slots for select to anon, authenticated using (true);

create policy settings_read on public.platform_settings for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------
-- Profiles: users read and edit their own row; only harmless columns
-- are writable from the client. Role and status changes go through the
-- audited admin server action.
-- ---------------------------------------------------------------------
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (full_name, phone, student_id, campus_id, avatar_url, notification_prefs) on public.profiles to authenticated;

create policy addresses_own on public.user_addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Merchant applications: the applicant can read theirs and file one.
create policy merchants_read on public.merchants for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());
create policy merchants_apply on public.merchants for insert to authenticated
  with check (owner_id = auth.uid() and status = 'pending');

-- ---------------------------------------------------------------------
-- Carts and favourites: owner only
-- ---------------------------------------------------------------------
create policy carts_own on public.carts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_own on public.cart_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fav_outlets_own on public.favourite_outlets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fav_items_own on public.favourite_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Orders: read-only to the people involved. No client writes.
-- ---------------------------------------------------------------------
create policy orders_read on public.orders for select to authenticated
  using (
    student_id = auth.uid()
    or public.is_outlet_staff(outlet_id)
    or public.is_admin()
    or public.is_assigned_partner(id)
  );
create policy order_items_read on public.order_items for select to authenticated
  using (public.can_see_order(order_id));
create policy order_item_addons_read on public.order_item_addons for select to authenticated
  using (public.can_see_order((select order_id from public.order_items oi where oi.id = order_item_id)));
create policy order_history_read on public.order_status_history for select to authenticated
  using (public.can_see_order(order_id));

-- The pickup QR token is visible to the student who ordered it and, for
-- delivery orders, to the assigned partner (who shows it at the counter).
-- Merchants never read tokens: they submit a scanned/typed code to the
-- server, which validates it.
create policy pickup_tokens_read on public.pickup_tokens for select to authenticated
  using (
    public.owns_order(order_id)
    or public.partner_can_collect(order_id)
  );

-- The delivery OTP is visible to the student only. Never the partner.
create policy delivery_tokens_read on public.delivery_tokens for select to authenticated
  using (public.owns_order(order_id));

create policy payments_read on public.payments for select to authenticated
  using (public.owns_order(order_id) or public.is_admin()
         or public.is_outlet_staff(public.order_outlet(order_id)));
create policy refunds_read on public.refunds for select to authenticated
  using (public.owns_order(order_id) or public.is_admin());
create policy redemptions_read on public.promotion_redemptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------
-- Delivery
-- ---------------------------------------------------------------------
create policy partners_read on public.delivery_partners for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy assignments_read on public.delivery_assignments for select to authenticated
  using (
    partner_id = auth.uid()
    or public.is_admin()
    or public.owns_order(order_id)
    or public.is_outlet_staff(public.order_outlet(order_id))
  );
create policy delivery_history_read on public.delivery_status_history for select to authenticated
  using (public.can_see_order(order_id));

-- ---------------------------------------------------------------------
-- Meal Pass, rewards, notifications, support, polls
-- ---------------------------------------------------------------------
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy rewards_read on public.rewards_transactions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy notifications_own_read on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy support_own on public.support_tickets for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy support_create on public.support_tickets for insert to authenticated
  with check (user_id = auth.uid());

create policy polls_read on public.campus_polls for select to anon, authenticated using (true);
create policy poll_options_read on public.poll_options for select to anon, authenticated using (true);
create policy poll_votes_own on public.poll_votes for select to authenticated using (user_id = auth.uid());
create policy poll_votes_cast on public.poll_votes for insert to authenticated with check (user_id = auth.uid());

-- Audit logs: admins read; nobody writes from a client.
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());
