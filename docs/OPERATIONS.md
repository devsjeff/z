# Operations

## Careers inbox

The public `/careers` page accepts applications for Web Developer and Business Development Associate roles. Applications are visible only to managers and founders at `/careers/applications`; updates and deletions are recorded in the audit log. The database migration is `20261023000100_career_applications.sql`.

Apply the migration through the normal Supabase migration process after reviewing the target project:

```bash
npx supabase migration list
npx supabase db push
```

Set `CAREER_IP_HASH_SECRET` to a private random value in the server environment to enable per-network hourly submission limits. The raw network address is never stored. The email-based duplicate limit remains active without this setting. Applicants may submit without signing in; hiring information is available to authorised staff only.

Template source archives are restricted at both the download route and gallery UI: founders can download every design, while developers can download only a design attached to a project assigned to them. Sales, managers, clients and signed-out visitors cannot download source archives. Public design previews remain available to everyone.

Financial and deal records use database access controls as well as page permissions. Only managers and founders can read full payment records or quote records; assigned sales and developers receive only a payment reference, type and status for their own project. Clients see their own quote only through its expiring customer link. Managers can revoke access for sales accounts only. The founder can revoke manager, developer, sales and client access; only the founder can restore access after it has been revoked. Apply migration `20261025000100_restrict_employee_financial_reads_and_revoke_access.sql` through the reviewed Supabase migration process.

## Project payment and handover

New projects use two provider-confirmed payments. The booking request is about 30% of the accepted project total, rounded to the nearest ₹1,000 (minimum ₹1,000, capped at the project total). Assignment, active work and preview sharing are blocked until that booking amount is verified. A developer submits a preview for manager review; when the manager approves it, the system creates the final-balance request. The founder approves payment requests and creates the customer payment link. The client can see the approved preview and pay the remaining balance; the live URL cannot be recorded and the project cannot be handed over until the provider confirms the full amount. The founder override is retained only for projects grandfathered to the older plan and is audit-logged.

After full payment, a manager or founder records the real live URL and marks the project delivered. Domain purchase, DNS setup and attachment are manual/external operations; there is no registrar integration in this application. Never describe a preview link as a published website.

Apply `20261029000100_project_payment_stages.sql` using the reviewed migration process after confirming the target project's migration history. Existing projects are grandfathered; newly created projects and quotes accepted after the migration use the two-stage workflow.

## Cleanup and retention

| Data | Kept | Removed by cleanup |
|---|---|---|
| Draft projects never submitted, untouched for `CLEANUP_DRAFT_RETENTION_DAYS` (default 60, min 14), with no payments, refunds or issues | until eligible | yes, with their pages, files, comments and history |
| Uploaded files with no database record (abandoned or failed uploads) | 24 hours | yes |
| Read notifications | 90 days | yes |
| Unread notifications | forever | no |
| Submitted, delivered, completed or cancelled projects | forever | **never** |
| Payments, refunds, webhook events, payment issues | forever | **never** (needed for reconciliation and accounting) |
| Audit logs | forever | **never** (append-only; the database blocks deletes) |

Safeguards:

- **Dry run by default.** Nothing is deleted unless `CLEANUP_ALLOW_DESTRUCTIVE=true` is set on the server, and for the CLI `--execute` is also passed.
- The database function decides eligibility inside one transaction. Storage files are removed afterwards; if that fails, the next run's orphan sweep finishes the job, so repeated runs are safe.
- Every run, dry or real, is written to `maintenance_runs`, visible under **Reports** for the founder. Real runs are also written to the audit log.
- Retention below 14 days for drafts or 30 days for notifications is refused.

### Run it manually

```bash
npm run cleanup
```

Prints what *would* be removed. To actually delete, set `CLEANUP_ALLOW_DESTRUCTIVE=true` and run:

```bash
npm run cleanup -- --execute
```

### Schedule it weekly

- **Vercel Cron** (already configured in `vercel.json`: Sundays 03:00 UTC). Requires `CRON_SECRET` (32+ characters) in the Production environment. Runs only on production deployments; check your Vercel plan's cron limits.
- **Any other scheduler** (GitHub Actions `schedule`, cron-job.org, a server crontab) can call:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/cleanup
```

Store `CRON_SECRET` in that scheduler's secret store. Add `?dry_run=1` to force a dry run.

## Health checks

| Check | Command | Expected |
|---|---|---|
| Liveness (public) | `curl https://your-domain/api/health` | `{"status":"ok"}` |
| Readiness (private) | `curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/health` | `status: ok`, plus checks for database, storage bucket (and that it is private), key presence and failed webhook count. Returns HTTP 503 when degraded. |

Point an uptime monitor at the liveness URL.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Sign-in page says "Setup required" | `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are missing. Restart after editing `.env.local`. |
| Invitation or reset link goes to the login page with "link expired" | Email templates not updated to the `/auth/confirm?token_hash=…` format (README §2.2.5), the link is older than 1 hour, or the Redirect URL is not allowed. |
| "Your account is not set up" after sign-in | The auth user has no `profiles` row. Invite from the Team page, or use `bootstrap:founder --existing` for the first founder. |
| Invitation fails with an email error | Configure custom SMTP. The built-in sender is heavily rate-limited. |
| Upload fails with "not a valid … file" | The file's real content does not match an allowed type (renamed file). |
| Payment stays "Link sent" after the client paid | Check the Razorpay webhook URL and secret, then press **Check status with Razorpay** on the payment page. Failed events are listed in the payment's event log and counted on the dashboard. |
| Webhook returns 503 | `RAZORPAY_WEBHOOK_SECRET` is not set on the server. |
| Webhook returns 400 "Invalid signature" | The secret differs between Razorpay and the server, or a proxy changed the body. |
| Cron returns 401 / 503 | Wrong or missing `CRON_SECRET` (must be 32+ characters). |
| A deactivated person can still sign in | The Auth ban failed; check server logs. RLS already blocks all of their data access. Re-save them as deactivated on the Team page. |
| `supabase db push` fails | Run `npx supabase migration list` to compare local and remote. Never edit applied migrations; add a new one. |
