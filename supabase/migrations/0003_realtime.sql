-- =====================================================================
-- Supabase Realtime
-- Publishes row changes the app listens to. Realtime enforces the RLS
-- policies above, so a student only receives their own notifications.
-- The local demo database has no publication; there the app uses its
-- built-in event stream (src/server/realtime) instead.
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
    alter publication supabase_realtime add table public.orders;
    alter publication supabase_realtime add table public.delivery_assignments;
  end if;
end $$;
