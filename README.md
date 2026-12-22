# Grabbit Campus

**Your campus food. Your time. Zero unnecessary waiting.**

> **Independent concept prototype for the Swiggy Innovation Challenge — not an official Swiggy product or service.**
> Every outlet, menu, person and order in the demo is fictional sample data. No outlet is a real DTU vendor or Swiggy partner, the campus map is illustrative, and **all payments are simulated** — no money moves and no payment gateway is connected.

Grabbit Campus is a campus food platform. Students order ahead into a **Smart Slot**, then pick up with a QR code or get a campus delivery. Merchants run a live kitchen board with **Batch Kitchen** suggestions. Admins operate the campus. Delivery partners run verified handoffs. All four roles share one backend and one database, and changes made in one dashboard appear in the others live.

**Live demo:** https://grabbit-campus-bay.vercel.app (quick-look mode: every demo account works, but use a local run for the full ordering flow; see [Deploying to Vercel](#deploying-to-vercel)).

---

## Contents

1. [Quick start](#quick-start)
2. [Demo accounts](#demo-accounts)
3. [A five-minute demo](#a-five-minute-demo)
4. [What is real, simulated, or future](#what-is-real-simulated-or-future)
5. [Features and routes](#features-and-routes)
6. [How Smart Slots and Batch Kitchen work](#how-smart-slots-and-batch-kitchen-work)
7. [Architecture](#architecture)
8. [Security model](#security-model)
9. [Swiggy MCP integration status](#swiggy-mcp-integration-status)
10. [Running on Supabase](#running-on-supabase)
11. [Deploying to Vercel](#deploying-to-vercel)
12. [Commands](#commands)
13. [Testing](#testing)
14. [Known limitations](#known-limitations)
15. [Project structure](#project-structure)

---

## Quick start

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and use a **Continue as …** button on `/login`.

No accounts, keys or database server are needed. With no environment variables set, the app runs in **local demo mode**:

- **Database:** a real PostgreSQL (PGlite, WebAssembly) stored in `.data/pglite`, which survives restarts.
- **First start:** applies the same SQL migrations as production, including the Row Level Security policies, and seeds DTU demo data.
- **Auth:** a built-in demo auth provider (scrypt-hashed passwords and a signed, HTTP-only session cookie).

To start the demo again from scratch, use **Admin → Settings → Reset demo data** while the app is running. Alternatively, stop the dev server and run `npm run db:reset -- --yes`.

## Demo accounts

All demo accounts share the password **`grabbit-demo`** (override with `DEMO_PASSWORD`). The quick-login buttons on `/login` sign you in with one click.

| Role | Email | Who |
|---|---|---|
| Student | `student@grabbit.demo` | Aarav Mehta. Hostel B, has order history, coins and favourites |
| Merchant | `merchant@grabbit.demo` | Harpreet Singh. Runs **Spice Route Kitchen** and **Brew & Bites Café** |
| Admin | `admin@grabbit.demo` | Kavya Iyer. Campus operations |
| Delivery partner | `delivery@grabbit.demo` | Rahul Yadav. Bicycle |

Other seeded logins (same password):

- **Merchants:**
  - `dakshin@grabbit.demo`: Dakshin Express and Night Canteen.
  - `wok@grabbit.demo`: Wok This Way and Green Bowl Co.
  - `stack@grabbit.demo`: Stack & Bun and Slice Society.
- **Delivery partners:** `vikram.d@grabbit.demo`, `neha.d@grabbit.demo` and `arjun.d@grabbit.demo`.
- **Merchant applicants:**
  - Pending: `chaat@grabbit.demo` (Sharma Ji Chaat Corner) and `waffle@grabbit.demo` (The Waffle Lab).
  - Rejected: `juice@grabbit.demo` (Juice Junction).

These are documented demo credentials for a prototype. They are not privileged production credentials. Turn the quick-login buttons off with `DEMO_LOGIN=off` or **Admin → Settings → Demo mode**.

## A five-minute demo

Use two browser windows, for example a normal window and a private one, so two roles can be signed in at once.

**Pickup journey (student → merchant):**
1. As the **student**, open **Brew & Bites Café**, add a coffee and go to checkout.
2. Pick a **Smart Slot**. Full slots are disabled and alternatives are suggested.
3. Pay with simulated UPI and open the order tracker, which shows the QR and short code.
4. As the **merchant**, on `/merchant/orders`, run **Accept → Start preparing → Mark ready**. The student's tracker updates live.
5. The merchant enters the student's short code (or scans the QR). The order completes and the code can't be used again.

**Delivery journey (student → merchant → partner):**
1. The **student** orders with **Campus delivery** to a hostel.
2. The **merchant** accepts the order.
3. The **delivery partner**, on `/delivery`, goes online, accepts it from the open pool and taps **I've reached the outlet**. This shows a handoff code and QR.
4. The **merchant** marks the order ready and verifies the partner's handoff code. Only then does the order count as picked up.
5. The **partner** taps **Start delivery**, then **Advance simulated route (demo)**, then **Arrived**. They enter the student's 4-digit OTP from the student's tracker. A wrong OTP costs one of 5 attempts.

**Admin journey:**
1. **Approve The Waffle Lab** on `/admin/merchants`. Approval creates a paused outlet for the new merchant.
2. **Create a promo** on `/admin/promotions`.
3. Assign a delivery on the **Dispatch** board at `/admin/deliveries`.
4. Every action appears in `/admin/audit-logs`.

## What is real, simulated, or future

| | What it covers |
|---|---|
| **Fully functional** | Accounts and role-based access. Read-only **Swiggy MCP** link per student: Swiggy restaurants and menus near campus, and tracking of the student's own Swiggy orders (needs the student's Swiggy sign-in; see [below](#swiggy-mcp-integration-status)). Menus and search. Cart and one-outlet rule. Server-side pricing. Smart Slot capacity with race-safe booking. Order state machine. QR / short-code pickup verification. Delivery dispatch, merchant handoff and OTP verification. Merchant menu CRUD with image upload. Outlet settings and slot blocking. Batch Kitchen suggestions. Admin user, merchant, outlet, campus, promo, refund and settings management. Audit log. Analytics from real order data and CSV export. Notifications. Live updates. |
| **Simulated, and labelled in the UI** | **Payments**: "Demo UPI", "Demo card" and cash on pickup; refunds are ledger entries only. **Delivery route**: a progress bar the partner advances; no GPS is connected. **Partner earnings figures.** **Meal Pass subscription billing.** **Historical orders**: the last 30 days, generated by the seed so analytics have something to show; flagged `is_seed`. **Baseline poll counts** on Campus Cravings. |
| **Needs credentials** | Supabase Postgres, Auth, Realtime and Storage (see [Running on Supabase](#running-on-supabase)). Password-reset emails need Supabase Auth; in local mode, `/forgot-password` explains that reset is unavailable. Swiggy data needs each student's own Swiggy sign-in; a deployed (non-localhost) redirect URI needs Swiggy's Builders Club approval. |
| **Not built (future work)** | A real payment gateway. Live GPS. Ordering or paying through Swiggy: the Swiggy integration is read-only by design. Push/SMS notifications. Multi-campus self-serve onboarding. ML-based demand forecasting. Smart Slots and Batch Kitchen are explainable rules today. |

## Features and routes

**Student (mobile-first):**

| Route | What it does |
|---|---|
| `/` | Home: hero with live campus stats and real dishes, active orders, coupon offers with copy-code, recommendations, campus-favourite spotlight, Meal Pass, Beyond campus |
| `/swiggy` | Beyond campus (Powered by Swiggy): Swiggy restaurants delivering to campus and the student's active Swiggy orders, read live from Swiggy's MCP |
| `/swiggy/restaurants/[id]` | A Swiggy restaurant's menu, read-only |
| `/explore` | Outlets with filters |
| `/search` | Search dishes and outlets |
| `/outlets/[id]` | Outlet page with menu, variants and add-ons |
| `/cart` | Cart; one outlet per cart |
| `/checkout` | Pickup or delivery, Smart Slot, promo, coins, Meal Pass, simulated payment |
| `/orders` | Order list |
| `/orders/[id]` | Live tracker, pickup QR, delivery OTP, cancel within the window (or any time once the slot arrives if the outlet still hasn't accepted), "running late" warnings, rate, report a problem |
| `/profile` | Details, saved campus addresses, favourites, support tickets, connected accounts (Connect / Disconnect Swiggy) |
| `/rewards` | Coins ledger, Meal Pass, offers |
| `/campus-cravings` | Campus trends and polls |
| `/notifications` | Notifications |
| `/about` | About the concept |

**Merchant (desktop dashboard):**

| Route | What it does |
|---|---|
| `/merchant` | Today at a glance and prep queue risk |
| `/merchant/orders` | Live board: accept, prep, ready, verify pickup or partner handoff, cancel with a reason; Batch Kitchen |
| `/merchant/orders/[id]` | Order detail |
| `/merchant/menu` | Menu CRUD: categories, availability, sold out today, archive |
| `/merchant/menu/new` | New item, with variants, add-ons and image upload |
| `/merchant/menu/[id]` | Edit an item |
| `/merchant/slots` | Today's Smart Slots: capacity, booked, block/unblock |
| `/merchant/analytics` | Sales, orders by hour, top items, with tables and CSV |
| `/merchant/settings` | Outlet profile, hours, prep and slot rules, fulfilment, pause ordering |

**Admin (desktop dashboard):**

| Route | What it does |
|---|---|
| `/admin` | KPIs. **GMV is shown apart from platform revenue**, which is an estimate from commission and fees |
| `/admin/users` | Users: search, role change, deactivate |
| `/admin/merchants` | Merchants: approve, reject, suspend, reactivate, commission |
| `/admin/outlets` | Outlets and their policy |
| `/admin/campuses` | Campus, zones and pickup or drop points, with a schematic map |
| `/admin/orders` | Orders, refunds and support tickets |
| `/admin/orders/[id]` | Order detail |
| `/admin/deliveries` | Dispatch board: Unassigned, Assigned, At merchant, Picked up, En route, Delivered, Failed |
| `/admin/promotions` | Promotions |
| `/admin/analytics` | Analytics with date ranges and CSV |
| `/admin/settings` | Platform settings, system status, demo reset |
| `/admin/audit-logs` | Audit log |

**Delivery partner (mobile-first):**

| Route | What it does |
|---|---|
| `/delivery` | Online/offline, current job, offers, open pool |
| `/delivery/assignments` | Jobs |
| `/delivery/assignments/[id]` | Job flow with handoff QR, simulated route, OTP, "Couldn't deliver" with a reason, report an issue |
| `/delivery/history` | History |
| `/delivery/profile` | Profile |

**Auth:** `/login` (with the demo account selector), `/register` (student or merchant application) and `/forgot-password`.

**API:**

| Route | What it does |
|---|---|
| `/api/health` | Database and auth status |
| `/api/events` | Live updates (Server-Sent Events) |
| `/api/export/[report]` | Role-checked CSV exports |
| `/api/uploads/[name]` | Locally stored menu images |
| `/api/integrations/swiggy/connect` | Starts Swiggy sign-in (OAuth 2.1 + PKCE); students only |
| `/api/integrations/swiggy/callback` | Swiggy's redirect back; checks state, PKCE and user before storing encrypted tokens |

## How Smart Slots and Batch Kitchen work

Both are plain, explainable rules (`src/lib/slots.ts` and `src/lib/kitchen.ts`), not machine learning.

**Smart Slots.** A slot is the window in which an order will be ready.

- **First bookable slot:** the cart's longest prep time, plus the platform buffer, plus extra wait when the kitchen is at its concurrent-prep limit, rounded up to the outlet's slot interval.
- **Constraints:** slots also respect opening hours and the booking horizon.
- **Capacity:** each slot has a capacity (`max_orders_per_slot`), and merchants can block slots.
- **Race safety:** booking increments `pickup_slots.booked_count` under a database check, `booked_count <= capacity`. If two students race for the last place, exactly one succeeds. The other is offered the nearest open alternatives.
- **Cancellation:** cancelling an order frees its place. Students can self-cancel for a few minutes after ordering, and at any time if the outlet still hasn't accepted when the slot time arrives, so an order can't get stuck on an unresponsive outlet.

**Batch Kitchen.** On the merchant board, accepted orders whose slots fall within the outlet's batch window are grouped, up to the kitchen's concurrent-prep limit. The suggestion shows combined quantities per dish, such as "3× Cappuccino across 2 orders". Only the cooking is combined: every order keeps its own status, code, slot and customer.

## Architecture

- **Next.js 16 App Router** (React 19, TypeScript, Tailwind 4) with Server Components and Server Actions. There is no separate API server; mutations are server actions that call framework-agnostic services in `src/server/services`.
- **One `Db` interface, two engines** (`src/server/db`):
  - With `DATABASE_URL` set, it uses node-postgres against Supabase Postgres.
  - Otherwise it uses PGlite, a real Postgres in WebAssembly, persisted to disk.
  - Both run the same migrations in `supabase/migrations`, including RLS. Locally, a small shim (`src/server/db/local-supabase-shim.sql`) provides `auth.users`, `auth.uid()` and the `anon`/`authenticated` roles.
- **Two auth providers** behind one session API (`src/server/auth`):
  - With Supabase configured, it uses Supabase Auth via `@supabase/ssr`.
  - Otherwise, demo auth stores scrypt hashes in the local `auth.users` and uses an HS256-signed, HTTP-only cookie.
  - Either way, a user's **role is read from `public.profiles` on the server**, never from the client.
- **Services and transactions:**
  - Each mutation runs in one transaction: validate, check the state machine, write, write audit or notification rows.
  - Live events are published only after commit.
  - Input is validated with Zod (`src/lib/schemas.ts`, re-parsed on the server in `src/server/validate.ts`).
- **Live updates.** After commit, services publish to an in-process event bus. `/api/events` streams events to signed-in browsers over Server-Sent Events, and the page refreshes its server data. With Supabase configured, browsers also subscribe to Supabase Realtime on `notifications`, `orders` and `delivery_assignments`, filtered by RLS, which works across serverless instances. Every client also polls as a fallback: every 10 seconds when the stream is down, every 60 seconds otherwise.
- **`src/proxy.ts`** (Next 16's replacement for middleware) redirects signed-out visitors away from protected areas and refreshes Supabase sessions. It is only an optimistic gate: **every page and action checks the role again on the server.**
- **Charts:** Recharts, one series per chart, each with a table view for accessibility.

## Security model

- **Prices come from the database.** Checkout re-reads every item, variant, add-on, fee, promo and coin balance on the server; the browser's totals are only a preview. Quantities, add-on ownership, one-outlet carts and per-student active-order caps are validated on the server.
- **Idempotency.** Checkout requires an idempotency key, and a unique index on `(student_id, idempotency_key)` makes a double-submit return the same order.
- **State machines** (`src/lib/order-state.ts` and `src/lib/delivery-state.ts`):
  - Every status change is checked by role, inside the same transaction as the write.
  - `completed` is only reachable through a valid pickup QR or code, or a delivery OTP.
  - `picked_up` is only reachable through the merchant-verified handoff code.
  - Admins use the same checks; they cannot skip verification.
- **Codes:**
  - Pickup tokens are single-use and revoked on cancel.
  - Delivery OTPs are 4 digits, compared on the server, and limited to 5 attempts.
  - Tokens are never returned by public order queries.
- **Role isolation:**
  - Each area's layout and every server action resolve the actor and role on the server.
  - Merchants can only act on outlets where they are staff.
  - Partners can only act on their own assignments.
  - Changing the URL leads to a redirect or a `forbidden` error.
- **Row Level Security** (`supabase/migrations/0002_rls.sql`) is the second wall. The anon key in the browser can read public menus and a user's own rows. There are **no client write policies** on orders, payments, tokens, slots or assignments. Integration tests run real queries as the `anon` and `authenticated` roles to prove it.
- **Secrets:**
  - The Supabase service-role key is used only in server code and `scripts/db.ts`; only `NEXT_PUBLIC_*` variables reach the browser.
  - Admins can't see passwords.
  - Audit logs record before and after values of business data, never secrets or payment details.
- **Uploads** are checked by content (JPG, PNG or WebP magic bytes), limited to 2 MB, and stored under random names. Path traversal is rejected.
- **Demo reset** requires typing `RESET` and admin role. On Supabase it is also disabled unless `ALLOW_DEMO_RESET=true`.

## Swiggy MCP integration status

**Connected, read-only, per student.** Grabbit uses Swiggy's official MCP server, documented at [mcp.swiggy.com/builders](https://mcp.swiggy.com/builders/docs/):

- **Server:** `https://mcp.swiggy.com/food`, using Streamable HTTP and JSON-RPC in Swiggy's stateless JSON mode.
- **Sign-in:** OAuth 2.1 with PKCE (S256). Endpoints come from Swiggy's RFC 8414 metadata. The app registers itself with Dynamic Client Registration, or uses `SWIGGY_MCP_CLIENT_ID` if Swiggy issued one.
- **What Swiggy's docs define:** tool names and fields come from Swiggy's published Food tool reference, not from guesses.

| Where | Swiggy tool | What the student sees |
|---|---|---|
| `/swiggy`, and Beyond campus on `/search` | `search_restaurants` (at the campus location) | Swiggy restaurants delivering to campus: rating, ETA, distance, cost for two, offers, open state |
| `/swiggy/restaurants/[id]` | `get_restaurant_menu` | That restaurant's menu, read-only |
| `/swiggy` and `/orders` | `track_food_order` | The student's own active Swiggy orders, with "Track on Swiggy" links |
| Profile → Connected accounts | OAuth sign-in, `/auth/logout` | Connect or disconnect; Swiggy's own page handles phone and OTP |

**Read-only by design.** `READ_ONLY_TOOLS` in `src/server/integrations/swiggy/mcp.ts` is the only list of tools the app can call. Cart, order, payment and address tools are refused in code before any request is sent. Grabbit never places, confirms or pays for a Swiggy order; ordering from Swiggy restaurants happens in the Swiggy app. Campus outlets remain Grabbit's own fictional demo outlets.

**Security:**
- **Token storage:** tokens are encrypted with AES-256-GCM using a key derived from `SESSION_SECRET`, and stored in `swiggy_connections` (`supabase/migrations/0004_swiggy_mcp.sql`). That table has RLS on, no policies and no client grants, so neither the browser nor admins can read tokens.
- **Sign-in checks:** the sign-in state and PKCE verifier live in a sealed, HTTP-only, 10-minute cookie bound to the student.
- **Refresh tokens:** they rotate, and only one refresh per student runs at a time. A refused refresh disconnects the account cleanly.
- **Audit log:** it records connect and disconnect, never tokens.
- **Attribution:** every Swiggy view says "Powered by Swiggy". Swiggy's brand guidelines also ask for its square logo; add the official asset from Swiggy's brand kit once access is approved, because this repo does not redraw it.

**Availability:**
- **Local development:** works on `http://localhost:3000` with a student's own Swiggy account. Swiggy allows localhost redirect URIs for local development.
- **Deployments:** Swiggy MCP is invite-based for production. Apply at [mcp.swiggy.com/builders/access](https://mcp.swiggy.com/builders/access/) to allowlist the deployed redirect URI (`https://<your-domain>/api/integrations/swiggy/callback`). Staging is at `https://mcp-staging.swiggy.com` (set `SWIGGY_MCP_BASE_URL`).
- **Turning it off:** `SWIGGY_MCP=off` hides every Swiggy surface. Everything else in the app works without Swiggy.
- **Admin → Settings** shows live status: metadata reachability and the number of connected students.

**Assumptions to verify on first connection:**
- **Price units:** Swiggy's docs don't state the unit of menu `price`. The app shows rupees; if a live menu shows paise, set `SWIGGY_PRICE_DIVISOR=100`.
- **Campus pin:** DTU is at 28.7499, 77.117. Override it with `SWIGGY_SEARCH_LAT` and `SWIGGY_SEARCH_LNG`.

**Tests:** `tests/integration/swiggy-mcp.test.ts` runs the whole flow against a local mock of Swiggy's documented endpoints: registration, PKCE code exchange, encrypted storage, tool calls, token refresh with rotation, state and user checks, and disconnect. `tests/unit/swiggy.test.ts` covers sealing, PKCE, result parsing and the read-only guard. No test contacts Swiggy.

## Running on Supabase

1. **Create a Supabase project.**
2. **Configure `.env.local`.** Copy `.env.example` to `.env.local` and fill in `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. All four must be set to leave local demo mode.
3. **Apply migrations and seed:**
   ```bash
   npm run db:seed      # applies migrations, then seeds the demo (creates confirmed demo users in Supabase Auth)
   ```
   `npm run db:migrate` applies migrations only. `npm run db:reset -- --yes` wipes app data and re-seeds; existing demo Auth users are reused.
4. **Create Storage.** Create a **public** Storage bucket named `menu-images`, or set `SUPABASE_STORAGE_BUCKET`, for menu photo uploads.
5. **Realtime.** Migration `0003_realtime.sql` adds the live tables to the `supabase_realtime` publication. Check that Realtime is enabled for the project.
6. **Auth emails.** In Supabase Auth settings, set the Site URL to your deployment so password-reset emails link back correctly (`NEXT_PUBLIC_SITE_URL`).

## Deploying to Vercel

1. Import the repository into Vercel; the Next.js preset works as is.
2. Add the Supabase variables from `.env.example`. Use the **pooler** connection string (port 6543) for `DATABASE_URL`.
3. Run `npm run db:seed` once from your machine against the same database.
4. Deploy. `/api/health` should report `"database":"postgres","auth":"supabase"`.

A deployment without Supabase variables still runs in local demo mode, but on serverless it is **only good for a quick look**:

- PGlite lives in `/tmp` and resets on cold starts.
- Each serverless instance seeds its own copy. Seeded ids are stable on Vercel (`stableSeedIds` in `src/server/seed/index.ts`), so sign-in and every seeded page work on any instance.
- New writes (carts, orders, status changes) stay on the instance that handled them, so ordering can fail with "Your cart is empty", and roles may not see each other's changes.
- Set `SESSION_SECRET` there. `vercel.json` pins the Next.js framework preset; without it, a CLI-created project serves only `public/`.

Use Supabase for any shared demo.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server. Over plain http, set `ALLOW_INSECURE_COOKIES=true` |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL`, or to the local PGlite database |
| `npm run db:seed` | Migrate, then seed if the database is empty |
| `npm run db:reset -- --yes` | Wipe and re-seed demo data |

In local mode, stop `npm run dev` before running `db:*` commands, because PGlite allows one process at a time. While the app is running, use the reset in Admin → Settings instead.

All environment variables are documented in [`.env.example`](.env.example). Every one is optional.

## Testing

```bash
npm test
```

- **Unit tests** (`tests/unit`) cover pricing and promos, Smart Slot generation and capacity, the order and delivery state machines, kitchen queue risk, Batch Kitchen grouping, and code generation.
- **Integration tests** (`tests/integration/flows.test.ts`) run the real services against an in-memory Postgres (PGlite) with all migrations and RLS applied. They cover:
  - the full pickup and delivery journeys;
  - idempotent checkout and invalid add-ons or quantities;
  - promo validation;
  - slot overbooking under contention, with alternatives offered;
  - the active-order cap and refund-on-cancel;
  - OTP attempt lockout;
  - cross-outlet staff isolation;
  - admin state-machine limits and merchant approval;
  - RLS for students, anonymous visitors and self-promotion attempts.
- **Swiggy MCP tests** (`tests/integration/swiggy-mcp.test.ts`, `tests/unit/swiggy.test.ts`) run against a local mock of Swiggy's documented OAuth and MCP endpoints; see [Swiggy MCP integration status](#swiggy-mcp-integration-status).

Beyond the automated tests, the three demo journeys above were run end to end in a real browser across all four dashboards, at phone and desktop widths, with the browser console checked for errors.

## Known limitations

- **Simulated payments and GPS:** payments, refunds, Meal Pass billing and delivery routes are simulated by design. See [What is real, simulated, or future](#what-is-real-simulated-or-future).
- **One campus seeded:** the data model supports several campuses, but only DTU is seeded, and the admin UI manages one campus at a time.
- **Live updates without Supabase:** the in-process event bus reaches only browsers connected to the same server process. That is fine for `npm run dev` or `npm start`. On serverless it relies on Supabase Realtime, or on polling.
- **Orphaned Supabase Auth users:** on Supabase, a reset keeps demo Auth users but doesn't delete Auth users who registered during a demo. Their profiles are gone, so they can't use the app until they register again. Remove them in the Supabase dashboard if needed.
- **Seeded history:** analytics include 30 days of seeded history, flagged `is_seed` in the database, alongside real orders placed in the app.
- **Map:** the campus map is schematic, not to scale, and not an official DTU layout.
- **Photos:** food photos in `public/images` are illustrative stock photos from [Unsplash](https://unsplash.com), under the Unsplash License, resized for the app. They do not show the fictional outlets' actual food.

## Project structure

```
src/
  app/                 routes: (student), (auth), merchant/, admin/, delivery/, api/, actions/ (server actions)
  components/          ui/ kit, shared/, student/, merchant/, admin/, delivery/, charts/
  lib/                 pure logic shared by server and client: pricing, slots, kitchen, state machines, schemas, time (IST)
  server/
    db/                Db interface, PGlite and node-postgres engines, migration runner, local Supabase shim
    auth/              session API, local and Supabase providers, registration
    services/          business logic (checkout, orders, delivery, merchant, admin, analytics, ...)
    realtime/          live-event bus
    seed/              DTU demo data and seeding (local and Supabase Auth)
    integrations/      Swiggy MCP: read-only client, OAuth 2.1 + PKCE, encrypted token store
  proxy.ts             optimistic auth gate (Next 16 proxy)
supabase/migrations/   schema, RLS, realtime publication, Swiggy connections
docs/                  walkthrough video script
scripts/db.ts          migrate / seed / reset CLI
tests/                 unit and integration tests
```
