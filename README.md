# ZEP — Agency Ops Portal

The website and operating system for **ZEP Tech Solution**, a web development agency. It runs the whole path from a visitor's first enquiry to a live website, payment and after-sales support:

- **Public website** (`/`, `/designs`, `/pricing`, `/support-centre`): services, 82 live sample designs across 14 business categories, Basic / Standard / Premium options, online checkout for eligible packages, FAQ, and a quote form that lands in the team's Enquiries inbox.
- **Sales agents** show clients designs, create quotes and guided requests, manage their assigned enquiry pipeline and follow-ups, and track projects. Each agent has a private **referral link**; enquiries that arrive through it are credited to them.
- **Managers** review requests, assign developers, manage the enquiry pipeline and activity history, handle support, prepare quotes, request payments, and **create developer, sales and client accounts** (email + password).
- **Developers** see only their assigned projects, post progress and share preview/live links.
- **The founder (CEO)** has full control: creates and removes managers and anyone else, sets emails and passwords, approves payments and refunds, configures packages and direct-customer discounts, sees the audit log, and can **view the portal as any manager, sales agent or developer** (read-only). New-project commission shares are fixed and recorded by the database.
- **Clients** log in to a separate **client portal** to follow progress, see payments, and raise bug reports, questions, change requests or remote-support requests.
- A built-in **Help assistant** (bottom-right) answers common questions from a hand-written FAQ. It uses **no AI and no external service**.

> **Database setup:** migrations are versioned in `supabase/migrations/`. After linking a Supabase project, run `npx supabase db push` to apply every migration that is not yet installed. The current schema includes client accounts and support, referrals and lead attribution, follow-up reminders and activity history, package pricing and quotes, website tiers, and assignment controls.

> **Status at a glance**
>
> | Area                                               | State                                                                                                                                                                               |
> | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | App, UI, business rules, migrations, RLS policies  | Implemented. Run `npm run check` and review CI for the current verification status.                                                                                                 |
> | Database security (RLS, functions, storage policy) | Verified against real PostgreSQL in-process (PGlite) with Supabase-like roles.                                                                                                      |
> | Website template gallery and public demo previews  | Implemented. 82 live sample designs across 14 categories, with Basic / Standard / Premium tiers, search and filters. The signed-in gallery screens need a Supabase project to view. |
> | Supabase Auth / Storage / email delivery           | Implemented. **Not yet verified against a live Supabase project** (none was connected during development).                                                                          |
> | Razorpay                                           | Implemented (Payment Links, webhooks, refunds, reconciliation). **Not verified against Razorpay.** Default mode is **SIMULATED** (no real money; clearly labelled).                 |
> | Scheduled cleanup                                  | Implemented (dry-run by default). **Not scheduled** until you deploy and set `CRON_SECRET`.                                                                                         |
> | Backups, SMS / phone OTP                           | Not configured. Phone numbers are stored on staff profiles; OTP sign-in is a documented optional enhancement.                                                                       |

---

## 1. Quick look (no accounts needed)

```bash
npm install
```

```bash
npm test
```

```bash
npm run dev
```

Open http://localhost:3000. You will see the sign-in page with a "Setup required" notice, because sign-in needs a Supabase project. `npm test` runs all unit tests plus the database tests. The database tests load the real migrations into an in-memory PostgreSQL and check the access rules.

---

## 2. Full setup (step by step)

### 2.1 What you need

- **Node.js 20.9 or newer.** Developed on Node 24. Check with `node -v`.
- **A Supabase account** (free tier is fine): https://supabase.com
- _Optional:_ **Docker Desktop**, only if you want to run Supabase on your own computer instead of in the cloud.
- _Optional:_ **A Razorpay account**, only for real payment links. The app works in simulated mode without one.

### 2.2 Create the Supabase project

1. In the Supabase Dashboard, click **New project**. Choose a region near your team (e.g. Mumbai) and a strong database password. Save that password in your password manager.
2. Open **Project Settings → API keys** and copy:
   - the **Project URL**
   - the **Publishable key** (`sb_publishable_…`, or the legacy _anon_ key)
   - the **Secret key** (`sb_secret_…`, or the legacy _service_role_ key). **Keep this secret.** It bypasses all access rules.
3. Open **Authentication → Sign In / Providers**:
   - Turn **OFF "Allow new users to sign up"**. Staff are added only by founder invitations.
   - Keep the **Email** provider enabled. Set the minimum password length to **10**.
4. Open **Authentication → URL Configuration**:
   - For local development, **Site URL:** `http://localhost:3000` and **Redirect URLs:** `http://localhost:3000/auth/confirm`.
   - Before sending production invitations or password resets, change **Site URL** to `https://z-sigma-three.vercel.app` and add `https://z-sigma-three.vercel.app/auth/confirm` to **Redirect URLs**. If the requested redirect is not allow-listed, Supabase can fall back to its Site URL.
5. Open **Authentication → Emails → Templates** and change two templates so their links point at this app's secure confirmation route:
   - **Invite user**: use the content of [`supabase/templates/invite.html`](supabase/templates/invite.html)
   - **Reset password**: use the content of [`supabase/templates/recovery.html`](supabase/templates/recovery.html)

   Without these templates, invitation and reset links will not use this app's secure confirmation route. After changing the production settings, send a new email; previously sent links keep their original destination.

6. **Email delivery:** Supabase's built-in email sender is only for testing and allows very few emails per hour. Before inviting real staff, set up a real email provider under **Authentication → Emails → SMTP Settings** (e.g. Resend, SendGrid, Amazon SES).

### 2.3 Apply the database migrations

The database schema lives in version-controlled SQL files in `supabase/migrations/`. Do not create tables by hand in the dashboard.

```bash
npx supabase login
```

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
```

```bash
npx supabase db push
```

`YOUR_PROJECT_REF` is the id in your project URL (`https://YOUR_PROJECT_REF.supabase.co`). The link step asks for the database password from step 2.2.

**Check it worked:** in the Dashboard, **Table Editor** should list `profiles`, `projects`, `payments` and the other tables, each marked _RLS enabled_. **Storage** should show a **private** bucket called `project-assets`.

<details>
<summary>Alternative: run Supabase locally with Docker</summary>

```bash
npx supabase start
```

This prints a local API URL and keys. `supabase/config.toml` already disables public sign-up, enforces 10-character passwords and uses the invite/recovery templates. Local emails can be read in Inbucket/Mailpit at http://127.0.0.1:54324. To re-create the local database from the migrations at any time:

```bash
npx supabase db reset
```

</details>

### 2.4 Configure environment variables

Copy the example file and fill in the values:

```bash
cp .env.example .env.local
```

| Variable                                  | Public?         | What it is                                                                               |
| ----------------------------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                | public          | Supabase Project URL                                                                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`    | public          | Publishable (anon) key. Safe in the browser because every table has RLS.                 |
| `NEXT_PUBLIC_APP_URL`                     | public          | Canonical app origin. Use `http://localhost:3000` only with local Supabase; when local development uses the production Supabase project, set `https://z-sigma-three.vercel.app`. Vercel production should use the live URL. |
| `SUPABASE_SECRET_KEY`                     | **server only** | Secret / service-role key                                                                |
| `PAYMENT_SIMULATION`                      | **server only** | `demo` (fake in-app payments, no money) or `real` (Razorpay API). Use `rzp_test_…` keys on preview; live keys only for approved production payments. This switch never changes prices. `PAYMENTS_MODE` remains a legacy fallback. |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | **server only** | Razorpay API keys (use `rzp_test_…` first)                                               |
| `RAZORPAY_WEBHOOK_SECRET`                 | **server only** | The secret you type when creating the Razorpay webhook                                   |
| `REFERRAL_SIGNING_SECRET`                 | **server only** | Signs the sales referral cookie. 32+ random characters (falls back to a key derived from `SUPABASE_SECRET_KEY`) |
| `PAYOUTS_MODE`                            | server only     | Staff payouts: `manual` (default) or `razorpayx` (see docs/PAYMENTS.md)                  |
| `RAZORPAYX_ACCOUNT_NUMBER`                | **server only** | RazorpayX business account number, only needed with `PAYOUTS_MODE=razorpayx`            |
| `CRON_SECRET`                             | **server only** | Random string of 32+ characters. Protects the cleanup job and the detailed health check. |
| `CLEANUP_ALLOW_DESTRUCTIVE`               | server only     | Must be exactly `true` before cleanup deletes anything                                   |
| `CLEANUP_DRAFT_RETENTION_DAYS`            | server only     | Days before an untouched draft can be cleaned up (default 60, minimum 14)                |
| `DEMO_USER_PASSWORD`                      | dev only        | Password for demo users created by `npm run seed:demo`                                   |
| `E2E_*`                                   | dev only        | Demo accounts for the Playwright workflow tests                                          |

Never put a secret in a variable that starts with `NEXT_PUBLIC_`; those values are sent to every browser.

To generate a strong secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2.5 Create the first founder account

There is no public sign-up and no password in the code. The founder account is created once with a script. The founder chooses their own password from a one-time link.

```bash
npm run bootstrap:founder -- --email you@youragency.com --name "Your Name"
```

This sends an invitation email, which needs the email templates from step 2.2.5. If email is not set up yet, print the one-time link in your terminal instead and open it yourself. Treat that link like a password.

```bash
npm run bootstrap:founder -- --email you@youragency.com --name "Your Name" --print-link
```

If you already created the user in **Dashboard → Authentication → Users**, attach the founder role to it with `--existing`. The script **refuses to run if a founder already exists**, and the database enforces the same rule. Add everyone else from the **Team** page inside the app.

### 2.6 Start the app

```bash
npm run dev
```

Sign in at http://localhost:3000. As the founder, open **Team → Invite staff** to add managers, sales agents and developers.

### 2.7 Optional: demo data (local or throwaway projects only)

Set `DEMO_USER_PASSWORD` in `.env.local` (12+ characters with letters and digits), then:

```bash
npm run seed:demo
```

This creates demo staff (`demo.founder@example.test`, `demo.manager@…`, `demo.sales@…`, `demo.sales2@…`, `demo.dev@…`, `demo.dev2@…`) and three projects named "[DEMO] …", each with a design template selected. It refuses to run in production, and refuses non-local Supabase projects unless you add `--allow-remote`.

### 2.8 Updating an existing installation

Pull the latest application code, then apply all migrations that are not yet installed:

```bash
npx supabase db push
```

This advances the existing database through the versioned schema changes. Review the migration files in `supabase/migrations/` before applying changes to a production project. Recent migrations include design snapshots, client accounts and support, referral attribution and the lead CRM, team assignment, payment integrity, quotes and packages, and website tiers. No new environment variables or external services are needed for these features.

---

## 3. ZEP website, accounts and client portal

**Public website.** `/` (home), `/designs` (gallery with category filter and search), `/pricing`, `/checkout/<package>`, and `/support-centre` are public. Every design opens a live sample at `/demo/<design>`. "I like this design" and "Ask for a quote" pre-fill the enquiry form. The form is protected by a hidden honeypot field, a minimum fill time and database rate limits (3 per phone per day, 5 per network per hour). Submissions are stored by the server with the service role (`submit_public_lead`) and appear under **Enquiries** (`/leads`).

**Commission and direct-customer discount (internal only).** Nothing about this appears on public pages or in the client portal, and client accounts cannot read the rates.

- A project created by a sales agent, or an enquiry that came through an agent's referral link (`/?ref=CODE`, remembered for 30 days in an http-only cookie), is marked **agent** / **agent referral** and earns that agent the commission rate.
- A customer who comes directly (website without a referral, or a request created by a manager/founder) is marked **direct** and gets the direct-customer discount rate.
- The founder sets both rates (0–50%) in **Settings → Business settings**. Each project keeps the rate it was created with; founders and managers can correct the source on the project page ("Source & commission"). **Reports → Agent commission** totals commission on money actually received after refunds.

**Accounts.** Founder → managers → everyone else. **Team & accounts** (`/team`) lets the founder create, edit, deactivate or reactivate any account and change emails/passwords; managers can do the same for developer, sales and client accounts only. Accounts can be created with a password you set (shared privately) or with an emailed invitation. Client accounts are linked to their projects with **Projects access**.

**View as.** The founder can open the portal as any active manager, sales agent or developer from the "View as" menu. It is **read-only**: every action is refused until you press **Exit**.

**Client portal** (`/portal`): progress, stage timeline, preview/live links, payment links and receipts, support requests (bug, question, remote support, change request) with replies from the team, notifications and password change. Staff handle requests in **Support desk** (`/support`); internal notes there are never shown to clients.

**Enquiry CRM** (`/leads`): new → contacted → qualified → quote sent → won / lost pipeline, assigned owner, next follow-up date, overdue reminders, notes and call/status activity history. Original referral and creator attribution stays attached when the owner changes. Sales users see their own or assigned enquiries; managers and the founder can review the full pipeline.

## 4. Website template gallery

Sales agents can show clients real website designs on a phone or laptop, then send the exact choice to developers.

- **Where:** "Website templates" in the menu (`/templates`), and the **Design** step of every new request.
- **What's included:** 82 designs across 14 business categories: Gym / Fitness, Restaurant / Café, Hospital / Clinic, Catering, Salon / Spa, Coaching / Education, Hotel / Travel, Local shop / Retail, Professional / Home services, Real estate / Builder, Photography / Studio, Automobile / Garage, Interior design, and Events / Wedding planner. **Other business** can use any design, or **Custom design / No template**.
- **Preview:** each design renders live (not a screenshot) at **Desktop, Tablet and Mobile** widths. Cards show the design itself, its style, who it suits, its default pages and features. Search by name, style or feature (e.g. "dark", "menu", "WhatsApp").
- **Customer link:** "Copy link" or "Open customer view" gives a public page at `/demo/<design>`. It contains **only fixed sample content** (a fictional business, labelled "SAMPLE DESIGN"), with no client, project, payment or staff information and no working phone numbers. It is safe to send on WhatsApp.
- **Selecting:** choosing a design fills the request's recommended pages from that design (still fully editable). The project stores the design id, version and a **snapshot**, so later catalog changes never silently change an agreed request.
- **Managers** see the chosen design on the project and can change it with **Correct requirements**. The change is recorded in the requirement history, the activity feed and the audit log.
- **Developers** see the design, version, pages and a preview, with a clear note that it is a **design reference, not a built website**. The portal does not generate or deploy client websites; developers still share their own preview and live URLs.
- **India-friendly details:** bilingual (English + Hindi) labels on key intake fields and sample content; prices in ₹; Indian mobile/landline validation; optional state, city and PIN code; and on the project page, click-to-call, WhatsApp click-to-chat and Google Maps directions links built from the client's real number and address. These are plain links: no API key or paid service.

To add or change designs, see [docs/TEMPLATE_SOURCES.md](docs/TEMPLATE_SOURCES.md#adding-a-new-design).

---

## 5. Payments (Razorpay)

Set `PAYMENT_SIMULATION=demo` for the fake in-app flow. It moves no money and is blocked from creating demo payment links in production. Set `PAYMENT_SIMULATION=real` to use Razorpay; `rzp_test_…` keys test the provider without charging real money, while `rzp_live_…` keys make live transactions.

Prices are never reduced to ₹1 for testing. Public package totals are read and recalculated by database functions from the approved package records; project and quote payments are requested against the confirmed server-side totals. Browser-sent totals are checked against the database result and are never used as the charge amount.

To collect real payments, follow **[docs/PAYMENTS.md](docs/PAYMENTS.md)**: test mode first, then live mode. Key rules the code enforces:

- Booking requests retain their current founder-approval or package pre-approval rules. After a manager approves a staged project's preview, the database automatically approves the exact remaining-balance request and the manager action creates its payment link; the founder is informed when that link is ready. Refunds and exceptions still require founder approval.
- A payment is marked **Paid** only from a **signature-verified webhook**, or from a server-to-server check against Razorpay's API, and only if the amount and currency match. Browser redirects and screenshots are never trusted.
- Duplicate and out-of-order webhook events are handled safely. Each event id is processed once.
- Refunds need founder approval and count only after Razorpay confirms them. Only one open refund request is allowed per payment.
- Failures, mismatches and disputes automatically open a **Payment issue**.
- The booking payment is **exactly 30%** of the agreed total for new agreements; older projects keep their original rounded rule.
- Sales referral links are signed and the **first valid link wins**; conflicts go to *Enquiries → Attribution reviews*. Changing the agent on a project needs a written reason and is audited.
- New projects created after migration `20261113000100` split each confirmed, tax-exclusive payment **30% referring Sales / 30% founder / 15% assigned manager / 25% assigned developer**. Founder earnings are linked to the project and payment. Developer and manager amounts are recorded per payment and credited to assigned people when the project is completed. Unattributed or unassigned shares stay in the company reserve. Older projects keep their frozen rules. Staff add a UPI ID in Settings behind a wrong-UPI warning; money for anyone without a **verified** UPI ID stays held in the company account. Optional automatic RazorpayX UPI payouts run daily and can be paused instantly.
- **Commission** is written to an append-only earnings ledger only when Razorpay confirms a payment (at the rate frozen on the project) and reversed automatically on refunds and disputes. **Staff payouts** are prepared by a manager, then approved and recorded by the founder (manual bank/UPI transfer by default; RazorpayX optional). Staff see only their own earnings on *My earnings*.

### 5.1 Packages, quotes and online checkout

- **Settings → Packages** (founder only): base price, included pages and features, add-ons, extra-page price, GST (added on top / included / none, rate in %), delivery estimate, terms, active flag, and mode **Instant checkout** or **Quote on request**. Prices are stored in paise; any price change bumps the package's price version and records which founder approved it.
- **Quotes** (founder/manager prepare and approve; sales can read quotes for their own enquiries/projects): every quote is priced by the database (`private.price_package`) from the package record. Discounts or extra charges need a reason. Each change is a new, immutable **version** recording who set the price and why. An approved quote gets a private customer link (`/proposal/<token>`, 64 random hex characters, expires after 1–60 days, only its SHA-256 hash is stored). The customer accepts (typing their name) or declines there; internal notes and reasons are never shown. **Accepted quotes are locked** by a trigger. Booking requests follow the existing approval rules; after preview approval, the final balance is automatically approved for the exact remaining amount and the manager creates the payment link.
- **Public checkout** (`/pricing` → `/checkout/<package>` → `/proposal/<token>`): the customer chooses an instant package, extra pages, add-ons and a design, fills in the quote-form details and reviews the price calculated by the server. On confirm the server re-prices the order (a changed price is refused, never silently charged) and creates an enquiry, a submitted project, an accepted quote and a **payment request**. If the package is pre-approved, the payment link is created at once and the customer sees "Pay securely"; otherwise the founder approves it in the payment ledger first. Nothing is marked paid until a verified Razorpay event (or the labelled simulation outside production).

---

## 6. Testing

| Command            | What it covers                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`         | Unit tests (validation, transitions, permissions, money, URLs, uploads, signatures, webhooks, help bot) **and** database tests. The database tests apply the real migrations to in-memory PostgreSQL and check RLS, cross-role denial, privilege escalation, idempotent payments, refunds, storage access and cleanup safety.                                |
| `npm run test:e2e` | Playwright. **Smoke tests** always run (auth redirects, webhook signature rejection, security headers). **Workflow tests** (sales → manager → developer → delivery, access denial, staff management, simulated payment and refund) run only when the `E2E_*` variables point at demo users in a non-production Supabase project; otherwise they are skipped. |
| `npm run check`    | Lint + type check + all Vitest tests                                                                                                                                                                                                                                                                                                                         |

`e2e/checkout.spec.ts` checks the public pricing, checkout and quote pages without Supabase. Its full purchase test (package → design → server price → payment page, never marked paid) also runs when `E2E_CHECKOUT=1` is set against a seeded, simulated-mode test project (`npm run seed:demo` creates the pre-approved "Starter Website" package).

To run the workflow tests: complete setup steps 2.2–2.7 against a **test** Supabase project with `PAYMENT_SIMULATION=demo`. Then set in `.env.local`, or export in your shell:

```
E2E_FOUNDER_EMAIL=demo.founder@example.test
E2E_MANAGER_EMAIL=demo.manager@example.test
E2E_SALES_EMAIL=demo.sales@example.test
E2E_DEVELOPER_EMAIL=demo.dev@example.test
E2E_OTHER_DEVELOPER_EMAIL=demo.dev2@example.test
E2E_PASSWORD=<same as DEMO_USER_PASSWORD>
```

---

## 7. Project structure

```
.
├── src/
│   ├── app/
│   │   ├── (auth)/            login, forgot-password, update-password, auth actions
│   │   ├── (app)/             signed-in area (layout = sidebar + help assistant)
│   │   │   ├── dashboard/     role-specific dashboards (live counts only)
│   │   │   ├── projects/      list, new (intake wizard), [id] detail, [id]/edit, actions
│   │   │   ├── payments/      ledger, [id] detail, payment/refund/issue actions
│   │   │   ├── templates/     template gallery + [slug] full-size preview (signed in)
│   │   │   ├── refunds/  issues/  reports/  team/  audit/  settings/  notifications/  help/
│   │   ├── api/               webhooks/razorpay, cron/cleanup, health, assets/[id]
│   │   ├── auth/confirm/      verifies invite/recovery tokens
│   │   ├── demo/[slug]/       PUBLIC customer-safe design previews (static sample content only)
│   │   ├── pay/               payment callback, status and simulated pages (public)
│   │   └── forbidden/, not-found.tsx, error.tsx
│   ├── components/            app shell, badges, dialogs, help assistant, shadcn/ui,
│   │                          site-templates/ (shared design renderer, gallery, preview frame)
│   ├── lib/
│   │   ├── domain/            roles, project status rules, page templates, money, uploads, urls
│   │   ├── payments/          Razorpay client, signatures, webhook parsing, payment service
│   │   ├── maintenance/       cleanup job, cron auth
│   │   ├── site-templates/    template catalog (82 designs), tiers, types, selection rules
│   │   ├── help/              Q&A knowledge base + matcher (no AI)
│   │   ├── supabase/          server / browser / admin clients
│   │   ├── auth/session.ts    data-access layer (who is signed in, role checks)
│   │   └── validation/        Zod schemas for the intake form
│   └── proxy.ts               session refresh + sign-in redirect (Next 16 "middleware")
├── supabase/
│   ├── migrations/            schema, security (RLS), functions, storage
│   ├── templates/             invite and recovery email templates
│   └── config.toml            local Supabase config (sign-up disabled)
├── scripts/                   bootstrap-founder, seed-demo, cleanup
├── tests/                     unit/ and db/ (PGlite) Vitest suites
├── e2e/                       Playwright smoke + workflow tests
├── docs/                      ARCHITECTURE, PAYMENTS, DEPLOYMENT, OPERATIONS, TEMPLATE_SOURCES
└── .github/workflows/ci.yml   lint, typecheck, tests, audit, build, e2e
```

## 8. More documentation

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**: technology choices, security model, tables and relationships, role matrix, project lifecycle
- **[docs/PAYMENTS.md](docs/PAYMENTS.md)**: Razorpay test and live setup, webhooks, event → status mapping, refunds
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**: Vercel deployment, production checklist, backups, rollback
- **[docs/TEMPLATE_SOURCES.md](docs/TEMPLATE_SOURCES.md)**: where the template designs come from, licences, adding new designs
- **[docs/OPERATIONS.md](docs/OPERATIONS.md)**: cleanup and retention, scheduling, health checks, troubleshooting
- **[docs/DELIVERY_WORKFLOW.md](docs/DELIVERY_WORKFLOW.md)**: company GitHub repository access, preview review, payments and handover

## 9. Assumptions made

- Template designs live in TypeScript (`src/lib/site-templates/`), not in database tables; projects store a snapshot of the chosen design. Photo areas in designs are stylised artwork labelled "Sample photo"; real photos come from the client.
- Currency is INR. Amounts are stored as integer paise; the schema accepts any 3-letter currency for future use.
- Customer-facing payments use **Razorpay Payment Links**: no checkout page to host, and the link can be shared on WhatsApp. Order signature verification is also implemented for a future Standard Checkout flow.
- Allowed uploads: PNG, JPG, WebP, GIF, PDF, at most 10 MB each and 20 per project. SVG is refused because it can contain scripts.
- Sales agents can see the payment _summary_ (amount and status) of their own projects but cannot create or change payments.
- Managers can raise refund requests; only the founder can approve them.
- Default retention: abandoned drafts after 60 days, read notifications after 90 days, orphaned uploads after 24 hours. Payments, refunds, webhook events, audit logs and submitted projects are never deleted by cleanup.
