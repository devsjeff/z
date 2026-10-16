@AGENTS.md

# Agency Ops Portal — project rules

Internal operations app for a web agency: sales intake → manager review/assignment → developer delivery → payments (Razorpay) with founder approvals.

## Stack
- Next.js 16 App Router (Turbopack), React 19, TypeScript strict, Tailwind v4, shadcn/ui (Radix, `cn` from the `cn` package), Lucide.
- Supabase: Postgres + RLS, Auth (email/password, invite-only), private Storage bucket `project-assets`.
- Razorpay Payment Links via REST (`src/lib/payments/razorpay.ts`), no SDK.
- Tests: Vitest (unit + database tests on PGlite), Playwright (`e2e/`).

## Architecture rules (do not break these)
1. **The database is the security boundary.** Authenticated users only have `SELECT` (filtered by RLS) plus two column updates (`profiles.full_name/phone`, `notifications.read_at`). Every write goes through a `SECURITY DEFINER` function in `supabase/migrations/*_functions.sql` that checks `auth.uid()`, role, ownership and business rules, and writes history/notifications/audit in the same transaction.
2. Server Actions (`src/app/**/actions.ts`) validate input with Zod, call `actionUser(capability)` and then the RPC **with the user's client** (`src/lib/supabase/server.ts`). Never trust role/ids from the browser.
3. The service-role client (`src/lib/supabase/admin.ts`) is only for: invitations, signed upload URLs, verified webhook processing, payment-link/refund provider calls, maintenance. Authorise the human first.
4. Project status rules live in BOTH `src/lib/domain/project-status.ts` and `private.project_transition_allowed` (SQL). `tests/db/transitions.test.ts` fails if they diverge — update both.
5. Money is integer subunits (paise). Payment status changes ONLY via `apply_payment_event` (verified webhook, provider API reconciliation, or clearly-labelled simulation in non-production). Never add a code path that sets `paid` directly.
6. Audit logs are append-only (trigger blocks update/delete). Never log secrets, tokens, card/UPI data.
7. Session-dependent pages call `requireUser()` (which calls `connection()`), so they are never prerendered.
8. `cacheComponents` is intentionally OFF (all pages are per-user).
9. Next 16: `middleware` is `src/proxy.ts`; `params`/`searchParams`/`cookies()` are async; `forbidden()` is experimental — redirect to `/forbidden` instead.

## Adding a feature checklist
- New table → enable RLS, add select policy, no direct write grants, add to `tests/db/migrations.test.ts` expectations if needed.
- New write → SQL function + grant to `authenticated` (or `service_role` only) + DB test for allowed and denied roles.
- New migration file: `supabase/migrations/<timestamp>_<name>.sql`; never edit an applied migration in production — add a new one.

## Commands
- `npm run dev` — local app on http://localhost:3000
- `npm run check` — lint + typecheck + all Vitest tests
- `npm test` — unit + database tests (PGlite; no Docker needed)
- `npm run test:e2e` — Playwright (smoke always; workflows need E2E_* env)
- `npm run build` — production build
- `npx supabase db push` — apply migrations to the linked Supabase project
- `npm run bootstrap:founder -- --email … --name …` — first founder (once)
- `npm run seed:demo` — demo users/projects (local/staging only)
- `npm run cleanup` — maintenance dry run (`-- --execute` needs CLEANUP_ALLOW_DESTRUCTIVE=true)

## Website templates
- Catalog: `src/lib/site-templates/catalog/*.ts` (data only). Renderer: `src/components/site-templates/site-renderer.tsx` (pure, container queries, no hooks).
- Never rename or reuse a template `id`; bump `version` for meaningful design/page changes. Keep >= 3 designs per category (tests enforce it).
- Demo content stays fictional and labelled: no real phone numbers, emails, external URLs or images; no medical qualifications or reviews in clinic designs.
- `/demo/[slug]` is public: it must never import Supabase, auth, queries or env-dependent modules (`tests/unit/renderer.test.tsx` checks this).
- Template snapshots are built on the server (`toRpcPayload`), never accepted from the browser.
- Reference sources and licences: `docs/TEMPLATE_SOURCES.md`.

## ZEP public site, accounts and referrals
- Public pages live in `src/app/(site)/` (`/`, `/designs`, `/support-centre`) and must stay usable without a session. Quote form → `submitEnquiryAction` → service-role `submit_public_lead`.
- Commission and direct-customer discount are INTERNAL. Never show them on public pages or in `/portal`; never return them from `get_client_project*`.
- Referral cookie `zep_ref` is set silently by `src/proxy.ts`. View-as cookie `zep_view_as` is founder-only and read-only (`actionUser` refuses writes).
- Client accounts (`role = 'client'`) use `/portal`; `requireUser()` redirects them there and `actionUser()` refuses them unless `allowClient` is passed.
- Pages that read tables from newer migrations must degrade gracefully (`isMissingSchema` / `DbUpdateNotice`), because production may not have run `npx supabase db push` yet.

## Assignment and payment integrity
- `projects.developer_id` is the lead developer; `co_developer_id` an optional second. Use `isProjectDeveloper()` / `developerProjectIds()` (TS) and `private.is_project_developer()` (SQL) — never check `developer_id` alone.
- Assignment goes through `assign_project_team` (capacity = `app_settings.developer_capacity`, row-locked). A developer stays busy until the project is completed or cancelled.
- `transition_project` refuses `delivered`/`completed` until `private.payment_clearance()` passes; only the founder can override, with a note (audited).
- Accounts: phone required for every non-founder account; city + district for developers and sales (`private.check_account_contact`, trigger prevents clearing). Founder deactivation sets `blocked_by_founder`; managers cannot change such accounts (enforced in `assert_can_manage_account` and `admin_update_staff`).
- Payment concerns (`payment_concerns`) are founder-only. Never expose them to managers or staff.
- Email/payment links use `getAppOrigin()` / `authEmailRedirect()` (`src/lib/app-url.ts`), never a hard-coded or localhost URL.

## Help assistant
`src/lib/help/knowledge-base.ts` holds the hand-written Q&A (no AI). Add entries there; `tests/unit/help.test.ts` checks ids, links and matching.
