-- =====================================================================
-- Grabbit Campus — Swiggy MCP connections
--
-- A student can link their own Swiggy account through Swiggy's OAuth 2.1 +
-- PKCE sign-in (https://mcp.swiggy.com). Grabbit then calls a fixed list of
-- READ-ONLY Swiggy MCP tools for that student: restaurant search, menus and
-- tracking of their own active Swiggy orders. It never edits a Swiggy cart,
-- places an order or takes a payment.
--
-- Tokens are encrypted by the server (AES-256-GCM) before they are written
-- here. No client role can read these tables: RLS is on with no policies and
-- anon/authenticated hold no grants. Only server code on the privileged
-- connection touches them, and admins never see token values.
-- =====================================================================

-- OAuth clients obtained through Swiggy's Dynamic Client Registration, one per
-- authorization server + redirect URI (e.g. localhost vs. a deployment).
create table public.swiggy_oauth_clients (
  issuer text not null,
  redirect_uri text not null,
  client_id text not null,
  client_secret_enc text,
  created_at timestamptz not null default now(),
  primary key (issuer, redirect_uri)
);

create table public.swiggy_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  issuer text not null,
  client_id text not null,
  redirect_uri text not null,
  access_token_enc text not null,
  refresh_token_enc text,
  expires_at timestamptz,
  scope text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.swiggy_oauth_clients enable row level security;
alter table public.swiggy_connections enable row level security;
revoke all on public.swiggy_oauth_clients from anon, authenticated;
revoke all on public.swiggy_connections from anon, authenticated;
