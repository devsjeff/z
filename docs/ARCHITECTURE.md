# Architecture

## Technology

| Layer | Choice | Why |
|---|---|---|
| App + server | Next.js 16 App Router, React 19, TypeScript | One deployable app: pages, Server Actions and route handlers (webhooks, cron) |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Lucide | Accessible primitives, consistent design |
| Forms | React Hook Form + Zod (same schemas on client and server) | Clear messages, server re-validation |
| Data | Supabase Postgres with Row Level Security | The database enforces access, not just the UI |
| Auth | Supabase Auth (email + password, invite-only), `@supabase/ssr` cookie sessions | HTTP-only cookies, `getClaims()` JWT verification |
| Files | Supabase Storage, private bucket, signed URLs | No public file URLs |
| Payments | Razorpay Payment Links (REST), HMAC-verified webhooks | No secrets in the browser |
| Tests | Vitest (unit + PGlite database tests), Playwright | DB tests run the real migrations without Docker |

There is no separate backend service and no message queue. Next.js server code plus Postgres functions cover every requirement.

## Security model

```
Browser ──(publishable key + user session cookie)──► Next.js server ──► Supabase (as the user) ──► RLS + SECURITY DEFINER functions
                                                          │
                                                          └─(secret key, only after authorising the human)─► Auth admin, Storage signed URLs, webhook processing
Razorpay ──(HMAC-signed webhook)──► /api/webhooks/razorpay ──► apply_payment_event (service role, idempotent)
```

1. **Read access** is decided by RLS policies using helpers in the `private` schema (`current_app_role()`, `can_access_project()`, `can_access_issue()`). A deactivated user's role resolves to `NULL`, so they see nothing.
2. **Write access.** The `authenticated` role has *no* insert/delete privileges and only two column-level updates. Every change goes through a `SECURITY DEFINER` function that checks the caller and the rule, then writes history, notifications and audit rows in the same transaction. Calling these functions directly with the public key is safe: they are the rules.
3. **Service-only functions** (payment events, staff profile creation, refund submission, cleanup) are not executable by signed-in users at all.
4. **UI checks** (`can(role, capability)`) only decide what to show. A missing UI check can never grant access.
5. **Audit logs** are append-only. A trigger blocks update, delete and truncate even for the service role.
6. **Uploads.** The server issues a one-time signed upload URL for a path it chooses (`projects/<project>/<uuid>.<ext>`). After upload it reads the first bytes and checks the real file type; mismatches are deleted. Users have no storage write policy at all.
7. **URLs.** Preview, live and reference links must be `https://` (checked in Zod *and* by database CHECK constraints) and are only rendered as plain links.
8. **Headers.** `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, strict referrer policy, HSTS in production.

## Database tables

All primary keys are UUIDs. Human-friendly references (`AOP-3F9A1C2B`, `PAY-…`, `RFD-…`, `ISS-…`) are random, not sequential.

| Table | Purpose | Key relationships |
|---|---|---|
| `profiles` | Staff and client accounts: name, email, role (`founder`, `manager`, `sales`, `developer`, `client`), phone, active flag, 8-character `referral_code` for sales/manager/founder | `id` → `auth.users` (restrict delete; deactivate instead) |
| `clients` | Business and contact details, category (10 types), optional state / PIN code / address (for Maps links) | `created_by` → profiles |
| `projects` | Request, status, priority, deadline, progress, links, frozen `original_submission`; internal attribution: `acquisition` (`agent` / `agent_referral` / `direct`), `referral_agent_id`, `commission_percent`, `discount_percent`, `lead_id`; frozen commission split and `commission_founder_id`; design choice: `design_mode` (`template` / `custom` / NULL for older requests), `template_id`, `template_version`, `template_snapshot` (a CHECK keeps them consistent) | → clients, sales agent / developer / manager / founder share recipient → profiles |
| `project_pages` | Selected pages with order, slug and default flag | → projects (cascade) |
| `project_assets` | Storage path and metadata of uploaded files | → projects, clients |
| `project_updates` | Comments, progress, blockers, revision requests; visibility `everyone` / `internal` | → projects, author → profiles |
| `project_status_history` | Every status change with actor and note | → projects |
| `project_requirement_changes` | *Extra table:* manager corrections with before/after snapshots and reason. Visible to the whole project team, unlike the founder-only audit log. | → projects |
| `payments` | Requests in integer subunits, approval, provider ids (unique), paid/refunded totals, mode | → projects (restrict delete) |
| `payment_webhook_events` | Provider event id (unique), type, outcome, minimal safe summary | → payments |
| `refund_requests` | Amount, reason, requester, reviewer, provider refund id. Partial unique index: one open request per payment. | → payments, projects |
| `payment_issues` | Payment problem tracking, separate from development work | → projects, payments |
| `payment_issue_notes` | *Extra table:* investigation notes with authorship and the "technical part resolved" marker | → payment_issues |
| `notifications` | In-app notifications with read status | → profiles |
| `audit_logs` | Append-only actor / action / entity / metadata | → profiles |
| `app_settings` | *Extra table:* founder-editable defaults (agency name, default deadline, priority, currency) and the internal commission / direct-discount rates. Clients can read only `agency_name` and `default_currency`. | |
| `client_project_access` | Which client accounts may see which projects (granted by founder/manager) | → profiles (client), projects |
| `support_tickets`, `support_ticket_messages` | Client and staff support requests (bug, query, remote support, change request) with `internal` staff-only notes | → projects, profiles |
| `leads` | Public quote-form enquiries: contact details, service, liked design, source (`direct` / `agent_link`), referring agent, status, converted project. Inserted only by `submit_public_lead` (service role, rate limited). | → profiles, projects |
| `service_packages` | *Extra table:* founder-managed packages: price in paise, included pages/features, add-ons (JSON), extra-page price, GST mode and rate, delivery days, `instant` / `quote` mode, active flag, `checkout_preapproved`, `price_version` + approving founder. Staff read only; the public site reads `get_public_packages()`. | → profiles |
| `quotes` | *Extra table:* proposal for a lead and/or project: status (`draft` → `approved` → `sent` → `accepted` / `declined`, or `withdrawn`), customer details, internal note, SHA-256 hash of the customer link token + expiry, acceptance. Locked by trigger once accepted. `source = instant` for website orders. | → leads, projects |
| `quote_versions` | *Extra table:* immutable priced versions (package snapshot, line items, subtotal, adjustment + reason, GST, total, terms, valid until, who prepared/approved and why it changed). | → quotes, service_packages |
| `maintenance_runs` | *Extra table:* log of each cleanup run (dry-run flag, summary, errors) | |
| `attribution_reviews` | Conflicting referral links or a returning customer with a different agent, waiting for a founder/manager decision (`open` / `resolved` / `dismissed`) | → leads, projects, profiles |
| `earnings_ledger` | Append-only commission / developer-pay entries (`ERN-…`): beneficiary, kind, project, payment, base amount, frozen rate, signed amount, payment mode. Includes per-payment founder entries and refund/dispute reversals. Written only by triggers and founder adjustments. Readable by the owner, managers and the founder. | → profiles, projects, payments |
| `payouts` | Staff payout (`PO-…`): amount, status, method (`manual` / `razorpayx`), approver, transfer reference (unique), provider payout id. One open payout per person. | → profiles |
| `payout_items` | Which ledger entries a payout contains; `released_at` is set when a payout is rejected, cancelled, failed or reversed. Partial unique index: an entry is in at most one live payout. | → payouts, earnings_ledger |
| `payout_accounts` | Each person's payout UPI ID, account name, verification status (`unverified` / `pending_approval` / `verified` / `rejected`), who verified it, cooling-off end, RazorpayX contact / fund account / validation ids. Readable only by the person and the founder. | → profiles |
| `payment_allocations` | Append-only split of every confirmed payment on new projects: sales / founder / developer / manager / company reserve / tax, with rate, base and reason (`confirmed`, `refund`, `dispute`, `reinstated`). Founder-only read. | → payments, projects |

Indexes cover status, assignee, sales agent, client, deadline (open projects only), payment status, issue status and assignee, and audit time and entity.

## Website templates

```
src/lib/site-templates/catalog/*.ts   curated template definitions, including 33 specialty designs across Basic, Standard and Premium tiers
src/lib/site-templates/catalog.ts     lookup, category filter, search, selection rules, snapshot builder
src/components/site-templates/        one shared renderer + gallery, scaled live thumbnails, device preview frame
/templates, /templates/[slug]         signed-in gallery and full-size preview
/demo/[slug]                          public, statically generated preview of fixed sample content
```

- **Catalog in code, not tables.** Designs are curated, versioned with the app and reviewed in pull requests. No template-management tables or services were added.
- **One renderer.** Every design uses the same section components (hero, highlights, services, pricing, menu, team, schedule, gallery, testimonials, FAQ, CTA, contact) with layout variants and theme tokens. CSS container queries (not viewport breakpoints) make the same markup correct inside thumbnails, preview frames and full pages.
- **Storing a choice.** The browser sends only a template id. The Server Action validates it against the catalog and the business category, then builds the snapshot on the server. `write_project_fields` (used by `save_project_draft` and `update_project_requirements`) checks the format, version, snapshot/id match and size. Re-saving an unchanged template sends `template_keep`, which the database honours only when it matches the stored id, so earlier snapshots are preserved. `submit_project` requires a design choice. Only the draft owner (before submission) or a manager/founder (as a recorded correction) can change it, and there are no direct column grants. A forged id can at most label the caller's own draft as an unknown design.
- **History.** `project_snapshot()` includes the design, so `original_submission`, requirement-change before/after records and audit metadata all capture it, and a "Design changed from X to Y" update is posted on corrections.
- **Public demo safety.** `/demo/[slug]` imports only the static catalog and renderer (no Supabase, session or project modules), so it cannot expose private data. All links inside a demo are in-page anchors.

## Role matrix (enforced in the database)

| Action | Founder | Manager | Sales | Developer |
|---|---|---|---|---|
| See projects | all | all | own | assigned |
| Create / edit draft, submit | ✔ | ✔ | own | — |
| Choose / change the design template | ✔ (as correction) | ✔ (as correction) | own draft | view only |
| Review, assign, set priority/deadline, correct requirements | ✔ | ✔ | — | — |
| Start work, progress, links, send for review | ✔ | ✔ | — | assigned |
| Approve delivery, deliver, complete, hold, cancel | ✔ | ✔ | own draft only | — |
| See internal notes | ✔ | ✔ | — | assigned |
| See payment details | ✔ | ✔ | — | — |
| See payment reference, type and status | ✔ | ✔ | own | assigned |
| Request payment / refund | ✔ | ✔ | — | — |
| Approve payment / refund | ✔ | — | — | — |
| Payment issues | ✔ | ✔ | — | assigned (notes, investigating, technical resolution) |
| Staff, audit log, business settings | ✔ | — | — | — |
| Create/edit accounts, set passwords | all roles | developer, sales, client | — | — |
| Revoke manager/developer/sales/client accounts | ✔ | sales only | — | — |
| View the portal as another staff member (read-only) | ✔ | — | — | — |
| Enquiries (leads) | ✔ | ✔ | own referrals (read) | — |
| Project source & commission | ✔ (edit) | ✔ (edit) | own commission (read) | — |
| Support desk | ✔ | ✔ | read | read |
| Packages (create / change prices) | ✔ | — | — | — |
| Quotes and deal terms | ✔ | ✔ | — | — |
| Quotes: prepare, revise, approve, send link, request payment | ✔ | ✔ | — | — |
| Attribution reviews, change a project's agent (with reason) | ✔ | ✔ (not to themselves) | — | — |
| Earnings ledger | all | all | own | own |
| Prepare a payout | ✔ | ✔ (not for themselves) | — | — |
| Approve / record / cancel payouts, ledger adjustments, payout rules | ✔ | — | — | — |
| Add / change own payout UPI ID | ✔ | ✔ | ✔ | ✔ |
| See others' UPI IDs, verify UPI IDs (not own), pause payouts | ✔ | — | — | — |
| Permanently delete an account | ✔ | — (deactivate only) | — | — |

Client accounts have no access to staff tables. They read their projects only through `get_client_projects()` / `get_client_project(id)`, which return a curated summary (no internal notes, attribution, staff contact details or audit data), and they can create and reply to their own support requests.

**Founder "view as".** A `zep_view_as` http-only cookie is honoured only when the real signed-in user is an active founder and the target is an active manager, sales agent or developer. Pages render with the target's role and apply the same ownership filters as RLS; `actionUser()` refuses every write while the cookie is active.

## Project lifecycle

```
draft → submitted → manager_review → awaiting_assignment → assigned → in_progress → internal_review → ready_for_delivery → delivered → completed
                 ↘ (return to sales: draft)          (assign directly from submitted / review)      ↖ revision_requested ↙
any active stage → on_hold (resumes to the saved previous stage) · any active stage → cancelled
```

Rules: notes are required for revisions, holds, returns and cancellations. Internal review needs a preview or live URL. Delivery needs a live URL. The TypeScript table (`src/lib/domain/project-status.ts`) and the SQL function (`private.project_transition_allowed`) are checked against each other for every combination in `tests/db/transitions.test.ts`.

## Packages, quotes and checkout

```
Settings → Packages (founder) ──► service_packages ──► private.price_package()   (single price calculation: paise, half-up GST;
                                                                                    mirrored in src/lib/domain/pricing.ts for display, parity-tested)
Lead / project ─► create_quote ─► v1 ─► approve_quote ─► issue_quote_link ─► /proposal/<token> (anonymous) ─► respond_to_quote ─► accepted = locked
                  revise_quote (reason) ─► v2 … (old link stops working)
                  request_quote_payment ─► request_payment ─► founder approval ─► payment link
/pricing ─► /checkout/<slug> ─► previewCheckoutAction (price_public_package)
                             └► placeOrderAction ─► create_instant_order (service role): lead + submitted project + accepted quote + payment request
                                                    (pre-approved only if the founder said so) ─► createLinkForPayment ─► "Pay securely"
                                                    ─► Razorpay ─► verified webhook ─► apply_payment_event
```

- The browser never sends an amount. Staff send package, page count, add-on codes and an optional adjustment (with a reason); customers send the total they reviewed only so that a changed price is refused instead of charged.
- Customer pages run as the anonymous visitor through `get_public_quote` / `respond_to_quote`, which look the quote up by token hash and return no internal fields. `create_instant_order` is service-role only and rate limited like `submit_public_lead`.
- An accepted quote or a placed order is never a payment. Delivery stays blocked (payment integrity rules) until `apply_payment_event` records the money.
