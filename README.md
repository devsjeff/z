# Agency Ops Portal

An internal operating system for a web development agency. It runs the whole path from the first client conversation to a live website and payment:

- **Sales agents** fill in a guided client request (pages, deadline, logo/photos) and track their projects.
- **Managers** review requests, assign developers, review the work and request payments.
- **Developers** see only their assigned projects, post progress and share preview/live links.
- **The founder** controls staff access and approves payments and refunds. There is also an audit log.
- A built-in **Help assistant** (bottom-right) answers common questions from a hand-written FAQ. It uses **no AI and no external service**.

> **Status at a glance**
>
> | Area | State |
> |---|---|
> | App, UI, business rules, migrations, RLS policies | Implemented. Unit and database tests pass locally. |
> | Database security (RLS, functions, storage policy) | Verified against real PostgreSQL in-process (PGlite) with Supabase-like roles. |
> | Supabase Auth / Storage / email delivery | Implemented. **Not yet verified against a live Supabase project** (none was connected during development). |
> | Razorpay | Implemented (Payment Links, webhooks, refunds, reconciliation). **Not verified against Razorpay.** Default mode is **SIMULATED** (no real money; clearly labelled). |
> | Scheduled cleanup | Implemented (dry-run by default). **Not scheduled** until you deploy and set `CRON_SECRET`. |
> | Backups, SMS / phone OTP | Not configured. Phone numbers are stored on staff profiles; OTP sign-in is a documented optional enhancement. |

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
- *Optional:* **Docker Desktop**, only if you want to run Supabase on your own computer instead of in the cloud.
- *Optional:* **A Razorpay account**, only for real payment links. The app works in simulated mode without one.

### 2.2 Create the Supabase project

1. In the Supabase Dashboard, click **New project**. Choose a region near your team (e.g. Mumbai) and a strong database password. Save that password in your password manager.
2. Open **Project Settings → API keys** and copy:
   - the **Project URL**
   - the **Publishable key** (`sb_publishable_…`, or the legacy *anon* key)
   - the **Secret key** (`sb_secret_…`, or the legacy *service_role* key). **Keep this secret.** It bypasses all access rules.
3. Open **Authentication → Sign In / Providers**:
   - Turn **OFF "Allow new users to sign up"**. Staff are added only by founder invitations.
   - Keep the **Email** provider enabled. Set the minimum password length to **10**.
4. Open **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` for now. Change it to your real domain when you deploy.
   - **Redirect URLs:** add `http://localhost:3000/auth/confirm`, and later `https://YOUR-DOMAIN/auth/confirm`.
5. Open **Authentication → Emails → Templates** and change two templates so their links point at this app's secure confirmation route:
   - **Invite user**: use the content of [`supabase/templates/invite.html`](supabase/templates/invite.html)
   - **Reset password**: use the content of [`supabase/templates/recovery.html`](supabase/templates/recovery.html)

   Without this change, invitation and reset links will not sign people in.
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

**Check it worked:** in the Dashboard, **Table Editor** should list `profiles`, `projects`, `payments` and the other tables, each marked *RLS enabled*. **Storage** should show a **private** bucket called `project-assets`.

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

| Variable | Public? | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Publishable (anon) key. Safe in the browser because every table has RLS. |
| `NEXT_PUBLIC_APP_URL` | public | This app's URL, e.g. `http://localhost:3000` |
| `SUPABASE_SECRET_KEY` | **server only** | Secret / service-role key |
| `PAYMENTS_MODE` | server only | `simulated` (default) or `razorpay` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | **server only** | Razorpay API keys (use `rzp_test_…` first) |
| `RAZORPAY_WEBHOOK_SECRET` | **server only** | The secret you type when creating the Razorpay webhook |
| `CRON_SECRET` | **server only** | Random string of 32+ characters. Protects the cleanup job and the detailed health check. |
| `CLEANUP_ALLOW_DESTRUCTIVE` | server only | Must be exactly `true` before cleanup deletes anything |
| `CLEANUP_DRAFT_RETENTION_DAYS` | server only | Days before an untouched draft can be cleaned up (default 60, minimum 14) |
| `DEMO_USER_PASSWORD` | dev only | Password for demo users created by `npm run seed:demo` |
| `E2E_*` | dev only | Demo accounts for the Playwright workflow tests |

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

This creates demo staff (`demo.founder@example.test`, `demo.manager@…`, `demo.sales@…`, `demo.sales2@…`, `demo.dev@…`, `demo.dev2@…`) and three projects named "[DEMO] …". It refuses to run in production, and refuses non-local Supabase projects unless you add `--allow-remote`.

---

## 3. Payments (Razorpay)

The app starts in **simulated mode**. Payment links are fake, pages carry a "SIMULATED — no real money" label, and staff can press "Simulate: customer pays". Simulation is switched off automatically in production builds.

To collect real payments, follow **[docs/PAYMENTS.md](docs/PAYMENTS.md)**: test mode first, then live mode. Key rules the code enforces:

- The founder approves every payment request before a link is created.
- A payment is marked **Paid** only from a **signature-verified webhook**, or from a server-to-server check against Razorpay's API, and only if the amount and currency match. Browser redirects and screenshots are never trusted.
- Duplicate and out-of-order webhook events are handled safely. Each event id is processed once.
- Refunds need founder approval and count only after Razorpay confirms them. Only one open refund request is allowed per payment.
- Failures, mismatches and disputes automatically open a **Payment issue**.

---

## 4. Testing

| Command | What it covers |
|---|---|
| `npm test` | Unit tests (validation, transitions, permissions, money, URLs, uploads, signatures, webhooks, help bot) **and** database tests. The database tests apply the real migrations to in-memory PostgreSQL and check RLS, cross-role denial, privilege escalation, idempotent payments, refunds, storage access and cleanup safety. |
| `npm run test:e2e` | Playwright. **Smoke tests** always run (auth redirects, webhook signature rejection, security headers). **Workflow tests** (sales → manager → developer → delivery, access denial, staff management, simulated payment and refund) run only when the `E2E_*` variables point at demo users in a non-production Supabase project; otherwise they are skipped. |
| `npm run check` | Lint + type check + all Vitest tests |

To run the workflow tests: complete setup steps 2.2–2.7 against a **test** Supabase project with `PAYMENTS_MODE=simulated`. Then set in `.env.local`, or export in your shell:

```
E2E_FOUNDER_EMAIL=demo.founder@example.test
E2E_MANAGER_EMAIL=demo.manager@example.test
E2E_SALES_EMAIL=demo.sales@example.test
E2E_DEVELOPER_EMAIL=demo.dev@example.test
E2E_OTHER_DEVELOPER_EMAIL=demo.dev2@example.test
E2E_PASSWORD=<same as DEMO_USER_PASSWORD>
```

---

## 5. Project structure

```
.
├── src/
│   ├── app/
│   │   ├── (auth)/            login, forgot-password, update-password, auth actions
│   │   ├── (app)/             signed-in area (layout = sidebar + help assistant)
│   │   │   ├── dashboard/     role-specific dashboards (live counts only)
│   │   │   ├── projects/      list, new (intake wizard), [id] detail, [id]/edit, actions
│   │   │   ├── payments/      ledger, [id] detail, payment/refund/issue actions
│   │   │   ├── refunds/  issues/  reports/  team/  audit/  settings/  notifications/  help/
│   │   ├── api/               webhooks/razorpay, cron/cleanup, health, assets/[id]
│   │   ├── auth/confirm/      verifies invite/recovery tokens
│   │   ├── pay/               payment callback, status and simulated pages (public)
│   │   └── forbidden/, not-found.tsx, error.tsx
│   ├── components/            app shell, badges, dialogs, help assistant, shadcn/ui
│   ├── lib/
│   │   ├── domain/            roles, project status rules, page templates, money, uploads, urls
│   │   ├── payments/          Razorpay client, signatures, webhook parsing, payment service
│   │   ├── maintenance/       cleanup job, cron auth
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
├── docs/                      ARCHITECTURE, PAYMENTS, DEPLOYMENT, OPERATIONS
└── .github/workflows/ci.yml   lint, typecheck, tests, audit, build, e2e
```

## 6. More documentation

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**: technology choices, security model, tables and relationships, role matrix, project lifecycle
- **[docs/PAYMENTS.md](docs/PAYMENTS.md)**: Razorpay test and live setup, webhooks, event → status mapping, refunds
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**: Vercel deployment, production checklist, backups, rollback
- **[docs/OPERATIONS.md](docs/OPERATIONS.md)**: cleanup and retention, scheduling, health checks, troubleshooting

## 7. Assumptions made

- Currency is INR. Amounts are stored as integer paise; the schema accepts any 3-letter currency for future use.
- Customer-facing payments use **Razorpay Payment Links**: no checkout page to host, and the link can be shared on WhatsApp. Order signature verification is also implemented for a future Standard Checkout flow.
- Allowed uploads: PNG, JPG, WebP, GIF, PDF, at most 10 MB each and 20 per project. SVG is refused because it can contain scripts.
- Sales agents can see the payment *summary* (amount and status) of their own projects but cannot create or change payments.
- Managers can raise refund requests; only the founder can approve them.
- Default retention: abandoned drafts after 60 days, read notifications after 90 days, orphaned uploads after 24 hours. Payments, refunds, webhook events, audit logs and submitted projects are never deleted by cleanup.
