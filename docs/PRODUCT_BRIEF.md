# ZEP product brief

What ZEP is, how the work flows, what runs on its own, and the prompt to use for
future changes. Keep this file short and true; update it when a rule changes.

## 1. The improved prompt

Use this when asking a developer or an AI assistant for the next round of work.

> **Context.** ZEP Tech Solution sells small-business websites in India. Sales
> people (often not highly educated, phone-first, Hindi-speaking) find local
> businesses on Google Maps, call them and save them as leads. Managers confirm
> fixed package prices and assign developers. Developers build and hand over.
> Clients pay through Razorpay links. The founder should need only 5–10
> minutes a day.
>
> **Goal of this change.** _(one sentence)_
>
> **Who it is for.** _(sales / manager / developer / founder / client)_
>
> **Rules that must not break.**
> 1. The database is the security boundary: every write is a `SECURITY DEFINER`
>    function with role and ownership checks; browsers never send roles or prices.
> 2. Money is in paise. Payment status changes only from verified provider events.
>    Nobody can type a discount; package prices are fixed.
> 3. Commission and discounts are never shown on public pages or to clients.
> 4. Clients pay only through ZEP links — never to a person.
> 5. Every screen works on a 375 px phone, with big buttons, few words, and
>    English plus simple Hindi for sales screens.
> 6. Public pages stay static and light (no database client in the browser).
>
> **Done means.** Tests for allowed and refused roles, lint, typecheck, all
> Vitest tests, a production build, and the e2e smoke tests pass. Nothing is
> pushed or deployed without the founder's OK.

## 2. How a website moves through ZEP

| # | Step | Who | Where in the app |
|---|------|-----|------------------|
| 1 | Find the business on Google Maps | Sales | **Find clients** (`/find-clients`) |
| 2 | Save name + number (credited to them) | Sales | Home → **Save a number**, or paste a list |
| 3 | Call, tap what happened, send designs on WhatsApp | Sales | **Calls** (`/calls`) |
| 4 | Fixed-price quote; client accepts online | Manager + client | **Quotes** |
| 5 | Booking payment (~30%) through the secure link | Client | Link created automatically once the quote is accepted |
| 6 | Assign a developer with capacity | Manager | **Projects → Need a developer** |
| 7 | Preview, changes, final payment | Developer + client | Project page; final link is automatic |
| 8 | Launch and hand over | Developer | Project page |

Clients who order directly on the website start at step 5. Their sales share
goes to the founder, and the founder or a manager assigns the developer.

The same flow, in English and Hindi, is public at `/how-we-work` and
`/how-we-work/hi`. Each person's own routine is the first card on **Help & FAQ**.

## 3. The founder's 5–10 minutes

1. **9:00 am IST** — a "Good morning" notification lists what needs you and
   yesterday's calls, new clients and money received.
2. **Home → Your 5-minute check** — four rows, top to bottom:
   approve money · keep projects moving · fix problems · check the team.
   Green rows need nothing. Each amber row opens the exact list.
3. **Sales today** (same card) — who has made no calls yet.

## 4. What runs on its own

- **Booking links** for a quote that staff approved and the client accepted are
  approved by the rules (sales or manager request) and the link is created at
  once. A total typed by a manager, or any refund history, still waits for the
  founder.
- **Final payment links** are created after the manager approves the preview.
- **Payment status** comes only from the verified Razorpay webhook or provider
  reconciliation.
- **Morning reminders** (`/api/cron/lead-reminders`, daily): follow-ups due,
  the founder/manager summary, and each sales person's "calls to make today"
  (or a nudge to Find clients). Each person gets at most one summary per day.
- **Call outcomes** move the client on: no answer / busy → tomorrow's list;
  interested → Interested; not interested / wrong number → closed.

Deliberately **not** automatic: staff payouts, refunds and anything that sends
money out of ZEP. These stay with the founder.

## 5. Payment safety (what we tell clients and staff)

- Pay only through the ZEP link or the website checkout (Razorpay).
- ZEP staff never ask for payment to a personal UPI/bank account, or for an OTP,
  PIN or card number.
- Staff report anything suspicious through **Tell the founder about a payment**
  (founder-only).

## 6. Open decisions for the founder

- Developer pay: fixed amount per website, or the percentage split?
- The ₹5,000 package name: "Website Launch Guidance" vs "hosting included".
- Set `NEXT_PUBLIC_CONTACT_WHATSAPP` so the public WhatsApp button appears.
- The daily goal in sales reminders is 20 calls; change it in
  `public.send_daily_digest` if needed.
- Run `npx supabase db push` to apply `20261120000100_founder_daily_check.sql`
  (the daily check card and morning summary stay hidden until then).
