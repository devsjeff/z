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
| `profiles` | Staff: name, email, role, phone, active flag | `id` → `auth.users` (restrict delete; deactivate instead) |
| `clients` | Business and contact details | `created_by` → profiles |
| `projects` | Request, status, priority, deadline, progress, links, frozen `original_submission` | → clients, sales agent / developer / manager → profiles |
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
| `app_settings` | *Extra table:* founder-editable defaults (agency name, default deadline, priority, currency) | |
| `maintenance_runs` | *Extra table:* log of each cleanup run (dry-run flag, summary, errors) | |

Indexes cover status, assignee, sales agent, client, deadline (open projects only), payment status, issue status and assignee, and audit time and entity.

## Role matrix (enforced in the database)

| Action | Founder | Manager | Sales | Developer |
|---|---|---|---|---|
| See projects | all | all | own | assigned |
| Create / edit draft, submit | ✔ | ✔ | own | — |
| Review, assign, set priority/deadline, correct requirements | ✔ | ✔ | — | — |
| Start work, progress, links, send for review | ✔ | ✔ | — | assigned |
| Approve delivery, deliver, complete, hold, cancel | ✔ | ✔ | own draft only | — |
| See internal notes | ✔ | ✔ | — | assigned |
| See payment summary | ✔ | ✔ | own | assigned |
| Request payment / refund | ✔ | ✔ | — | — |
| Approve payment / refund | ✔ | — | — | — |
| Payment issues | ✔ | ✔ | — | assigned (notes, investigating, technical resolution) |
| Staff, audit log, business settings | ✔ | — | — | — |

## Project lifecycle

```
draft → submitted → manager_review → awaiting_assignment → assigned → in_progress → internal_review → ready_for_delivery → delivered → completed
                 ↘ (return to sales: draft)          (assign directly from submitted / review)      ↖ revision_requested ↙
any active stage → on_hold (resumes to the saved previous stage) · any active stage → cancelled
```

Rules: notes are required for revisions, holds, returns and cancellations. Internal review needs a preview or live URL. Delivery needs a live URL. The TypeScript table (`src/lib/domain/project-status.ts`) and the SQL function (`private.project_transition_allowed`) are checked against each other for every combination in `tests/db/transitions.test.ts`.
