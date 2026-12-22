# Grabbit Campus: 10-minute walkthrough video script

For the presenter. Each scene has **Do** (what to click) and **Say** (what to speak). The spoken lines are about 1,000 words, roughly 7 minutes at a calm pace, which leaves about 3 minutes for clicks and pauses.

---

## 1. Before you record (about 15 minutes)

1. **Start the app** with `npm run dev` and open http://localhost:3000.
2. **Reset the data.** Sign in as Admin, open **Settings**, click **Reset demo data** and confirm. This restores seeded orders, slots and promo codes.
3. **Check that outlets are open.** You can record at any hour:
   - **Admin → Settings → Relax opening hours** is on by default. Outside posted hours, outlets show "Open · demo hours" and still take orders.
   - Keep the setting on if you record outside 07:30–22:00, the hours of Brew & Bites Café.
4. **Open four windows, one per role:** Student, Merchant, Delivery Partner and Admin.
   - Use a separate browser profile, or a different browser, for each window. Windows in the same profile share one sign-in.
   - In each window, go to `/login` and click **Continue as Student**, **Merchant**, **Delivery Partner** or **Admin**.
5. **Set up the screen:**
   - Window size about 1440 × 900, zoom 100–110%, bookmarks bar hidden.
   - Turn notifications off (Do Not Disturb).
   - Hide or crop the Next.js dev badge in the bottom corner.
6. **Stage the delivery order.** This saves about 45 seconds on camera.
   - As **Student**, order *Chicken Dum Biryani* from **Spice Route Kitchen**. Choose **Campus delivery**, then **Hostel B**, then **UPI**, and pay.
   - As **Merchant**, open **Orders** and click **Accept**, then **Start preparing**, then **Mark ready**.
   - Note the order number.
7. **Swiggy (for scene 7):**
   - In the Student window, open **Profile → Connected accounts → Connect Swiggy** and sign in with *your own* Swiggy account. Swiggy asks for your phone number and an OTP.
   - Check that `/swiggy` lists restaurants.
   - If Swiggy refuses the connection, use the "not connected" lines in scene 7. Swiggy's MCP access is invite-based.
   - Before you hit record, look at `/orders`: it shows your *real* active Swiggy orders. Keep anything personal off screen.
8. **Rehearse once without recording.** Then reset demo data again and redo step 6.

## 2. How to present

- **Problem first, then product.** Judges remember the problem you solve, not the buttons.
- **Narrate outcomes, not clicks.** Say "the slot fills, so it offers the next free one", not "now I click this chip".
- **Slow mouse, short pauses.** Wait about a second after each result appears. Zoom in (Windows **Win + Plus**) on QR codes and short codes.
- **Record scene by scene** and join the clips afterwards. If you stumble, stay silent for two seconds and say the line again; that makes an easy cut point.
- **Show your face (optional)** in a small corner for scenes 1 and 8 only.
- **Say what is simulated before anyone asks.** The lines below already do this. Never say the words in section 5.

## 3. Run of show

| Time | Scene | Window |
|---|---|---|
| 0:00–0:40 | 1. Hook: the campus food problem | Home, signed out |
| 0:40–1:30 | 2. Student home | Student |
| 1:30–3:30 | 3. Order with a Smart Slot | Student |
| 3:30–5:00 | 4. Kitchen side | Merchant, then Student |
| 5:00–6:30 | 5. Campus delivery | Delivery Partner, Merchant, Student |
| 6:30–8:00 | 6. Campus operations | Admin |
| 8:00–9:15 | 7. Beyond campus with Swiggy MCP | Student |
| 9:15–10:00 | 8. How it's built, and close | `/about` or the GitHub README |

## 4. Scenes

### Scene 1 · Hook (0:00–0:40)

**Do:** Show the signed-out home page and scroll slowly through the hero.

**Say:**
> "Between back-to-back lectures, a DTU student has maybe fifteen minutes to eat, and the canteen queue takes ten of them. Outlets get slammed in a two-minute rush, then sit idle. Grabbit Campus is our answer: order from campus outlets, pick a time slot the kitchen can actually meet, and collect with a QR code, or get it delivered to your hostel. It's an independent concept prototype for the Swiggy Innovation Challenge, not an official Swiggy service."

### Scene 2 · Student home (0:40–1:30)

**Do:** In the Student window:
1. Point at the pill showing how many outlets are open, then at the stats row.
2. Click **Copy** on an offer ticket; a toast appears.
3. Scroll past categories, **For you**, the **Campus favourite** spotlight and the **Meal Pass** band.
4. Stop on **Beyond campus**.

**Say:**
> "This is the student home. Nothing here is hard-coded: how many outlets are open right now, the fastest pickup, ratings and this week's orders all come from live data. Offers are real promo codes, and one tap copies the code. Then categories, personal picks, and the campus favourite of the week. Meal Pass is a subscription concept, clearly labelled as simulated billing. And at the bottom, Beyond campus connects to Swiggy itself. I'll come back to that."

### Scene 3 · Order with a Smart Slot (1:30–3:30)

**Do:**
1. Open **Brew & Bites Café**.
2. Add **Cold Brew** (₹149) and **Walnut Brownie** (₹99), then open the cart and go to checkout.
3. Choose **Smart Slot pickup**, point at the capacity on the slot chips, and pick the earliest slot.
4. Tap the **BREWHAPPY** offer, or type it and press **Apply**. A toast confirms ₹30 off.
5. Under Payment, choose **UPI** ("Simulated · no money moves") and point at the line that says payments are simulated.
6. Click **Pay ₹… (simulated)**.
7. On the tracker, show the status timeline, the **Pickup pass** QR, and the short code under "Or tell the counter this code".

**Say:**
> "Let's do a coffee run from Brew & Bites Café. Every dish has a prep time, and that prep time drives the slot logic.
>
> At checkout I choose Smart Slot pickup. Each slot shows the real capacity left in that window. Outlets set how many orders they can handle per slot, and booking is atomic, so two students can't grab the last place at once. If a slot fills while you're paying, Grabbit offers the nearest free alternatives instead of failing.
>
> The BREWHAPPY offer takes thirty rupees off. Promo rules such as minimum order, per-student limits and which outlet the code works at are checked on the server, not in the browser.
>
> I'll pay with UPI. To be clear, payments are simulated. There's no payment gateway, no money moves, and the screen says so.
>
> Done. The tracker follows the kitchen as it works. This QR is a single-use pickup pass for this order only, and if the scanner's down the student can just read out the short code."

### Scene 4 · Kitchen side (3:30–5:00)

**Do:**
1. In the Merchant window, open the dashboard (`/merchant`) and point at the **Batch Kitchen** card and the prep queue.
2. Open **Orders**, find the new order, then click **Accept**, **Start preparing** and **Mark ready**.
3. Flash the Student window: the tracker now says "Ready! Head to the counter".
4. Open **Smart Slots** and point at per-slot capacity, including a blocked or reduced slot.
5. Back on **Orders**, click **Verify pickup & hand over**, type the short code, and click **Verify**. It shows "Verified".
6. Student window: the pass now reads "Pickup code used — this QR can't be scanned again."

**Say:**
> "Now the kitchen. Harpreet runs Spice Route Kitchen and Brew & Bites Café from one account. The dashboard shows the prep queue, and Batch Kitchen groups compatible orders so they can be made together.
>
> Here's our order. Accept. Start preparing: Grabbit won't let a kitchen start more orders than it can cook at once. Mark ready, and the student's tracker updates by itself.
>
> In Smart Slots, the outlet controls capacity per window, and can block or shrink a slot when it's short-staffed.
>
> At the counter, the student shows the QR. I'll type the short code. Verified. The code works once, and the student's pass now shows it's been used. No more 'which one is yours?' at the counter."

### Scene 5 · Campus delivery (5:00–6:30)

This uses the delivery order you staged before recording.

**Do:**
1. In the Delivery Partner window, open `/delivery`. The partner is online. Find the staged order under requests and click **Accept job**.
2. Open the job and click **I've reached the outlet**. The handoff code appears.
3. In the Merchant window, open **Orders**, click **Verify Rahul's handoff code**, type the code and click **Verify**.
4. Back on the partner screen, which updates by itself:
   1. Click **Start delivery**.
   2. Click **Advance simulated route (demo)** once or twice.
   3. Click **I've arrived at the drop point**.
5. In the Student window, open that order and read out the 4-digit delivery OTP.
6. On the partner screen, enter the OTP and click **Verify & complete delivery**.

**Say:**
> "Delivery adds two handoffs. I placed this hostel order before recording to save time. Rahul, a student delivery partner, is online and accepts the job from open requests.
>
> At the outlet he shows a single-use handoff code, and the kitchen verifies it, so food only goes to the assigned partner.
>
> Start delivery. The route here is simulated. We don't pretend to have live GPS, so this demo button moves the route forward.
>
> At Hostel B, the student reads out a four-digit OTP, with a limited number of attempts. Verify, and the delivery is complete. If anything goes wrong, the partner can report a failed delivery and the order goes back for re-dispatch."

### Scene 6 · Campus operations (6:30–8:00)

**Do:**
1. In the Admin window, open `/admin` and show the KPI cards and charts.
2. Open **Dispatch** (`/admin/deliveries`) and point at the **Assign** button and the "Routes are simulated" note.
3. Open **Merchants**, find **The Waffle Lab** (Pending review), click **Approve** and confirm.
4. Open **Settings** and point at the Swiggy MCP status card and campus rules.
5. Open **Audit logs** and show the latest entries.

**Say:**
> "Finally, campus operations. The admin dashboard shows orders, revenue, peak hours and top items, so the campus can see where the rush really is.
>
> Dispatch puts every delivery order in one view. Admins can assign, reassign or unassign partners before pickup.
>
> New outlets apply through the app. The Waffle Lab is waiting for review. Approve. An outlet can't go live until its merchant is approved, so no unvetted outlet ever appears to students.
>
> Settings holds the campus rules and shows the live status of the Swiggy integration.
>
> And every sensitive action, such as approvals, refunds, role changes and order transitions, is written to the audit log, without passwords, tokens or payment details."

### Scene 7 · Beyond campus with Swiggy MCP (8:00–9:15)

**Do (connected):**
1. In the Student window, click **Beyond campus** (or go to `/swiggy`). Show "Restaurants delivering to …", the cuisine chips, the result cards and "Powered by Swiggy".
2. Open a restaurant to show its read-only menu, and point at the note that ordering happens in the Swiggy app.
3. Search **biryani** to show campus results with the **Beyond campus** section underneath.
4. Open **Profile → Connected accounts** to show it's connected and the Disconnect button. Don't click Disconnect.

**Say (connected):**
> "Campus outlets can't cover every craving, so Grabbit connects to Swiggy's official MCP server, the interface Swiggy opened up for AI assistants and builders.
>
> Each student links their own Swiggy account with OAuth 2.1 and PKCE, and Swiggy handles the phone login. Then Beyond campus shows real Swiggy restaurants delivering to the DTU campus, with ratings, delivery times and offers, plus each restaurant's live menu. Search falls through to Swiggy too, and the orders page tracks your active Swiggy orders.
>
> It's read-only by design. The app keeps an allowlist of read-only tools, and cart, order and payment tools are refused in code before any request leaves our server. Tokens are encrypted with AES-256, hidden from the browser and from admins, and the student can disconnect at any time."

**Do (not connected):** Show the **Connect Swiggy** panel on `/swiggy`, then **Profile → Connected accounts**.

**Say (not connected):** Replace the second paragraph of the connected script with:
> "Each student links their own Swiggy account with OAuth 2.1 and PKCE. Production access to Swiggy's MCP is invite-based through Swiggy's Builders Club, so here I'm showing the connect screen. The full flow, from sign-in and token refresh to every tool call, is covered by automated tests against a mock of Swiggy's documented endpoints."

### Scene 8 · How it's built, and close (9:15–10:00)

**Do:** Show `/about` or the GitHub README. A face camera is optional here.

**Say:**
> "Under the hood: Next.js 16 and React 19 on Postgres with row-level security, so every role sees only its own data, even if someone edits a URL. Every state-changing action is validated on the server, and seventy-five automated tests cover checkout, slots, delivery, security policies and the Swiggy flow.
>
> The README spells out what's real and what's simulated: payments and GPS are simulated, the outlets are fictional, and Swiggy is read-only.
>
> Grabbit Campus: order between lectures, collect on time, skip the queue. Thank you."

## 5. Honesty: never say these

- "real payments" or "UPI integration". Payments are **simulated**.
- "live GPS" or "real-time tracking of the rider". The route is **simulated**.
- "our partner outlets at DTU". The outlets are **fictional**.
- "official Swiggy app" or "built with Swiggy". It's an **independent concept prototype**.
- "order from Swiggy inside Grabbit". The Swiggy integration is **read-only**; ordering happens in the Swiggy app.

## 6. If something goes wrong on camera

| Problem | Fix |
|---|---|
| A slot fills and alternatives appear | Keep going and narrate it: "this is the alternatives feature." |
| An outlet shows "Closed" | Turn on Admin → **Settings → Relax opening hours**, or use **Spice Route Kitchen** with **SPICE15** or **LUNCH20**. |
| The promo is refused | Use **LUNCH20** (needs ₹149 or more). |
| "Go online to accept delivery requests" | Turn the partner's online toggle on, then accept again. |
| Swiggy shows a reconnect notice | Switch to the "not connected" lines in scene 7. |
| The data gets messy | Admin → **Settings → Reset demo data**, then redo step 6 of section 1. |

## 7. Likely judge questions

- **Why slots instead of "deliver now"?** Campus demand comes in spikes between lectures. Slots spread the load to match kitchen capacity, so food is ready when the student arrives.
- **Does it work for other campuses?** Yes. Campus is a first-class field throughout: outlets, delivery points, settings and the Swiggy search location are per campus.
- **What's needed for production?** A real payment gateway, Swiggy Builders Club approval for the deployed redirect URL, and real outlet onboarding. The Supabase setup is already documented in the README.
- **How do you protect student data?** Row-level security in the database, server-side checks on every action, encrypted Swiggy tokens, and audit logs that never store secrets.
