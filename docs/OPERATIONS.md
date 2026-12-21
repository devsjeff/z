# Operations

## Careers inbox

The public `/careers` page (English, or Hindi with `/careers?lang=hi`) describes the Sales Executive (commission-based) and Web Developer (fixed payment per website) roles and accepts applications. The Sales Executive role is stored as `business_development_associate` in the database.

**Apply once.** A second application with the same email or the same phone number (last 10 digits, any format) is not stored while the first one is open or approved; the applicant sees “You have already applied” with their application number. Someone who already has a team account is told to sign in. A declined applicant may apply again (migration `20261108000100`).

**Signing in after approval.** Approval sends an invitation email. If it is lost or expired, the person can use **Forgot password**: for an approved account that has never been used, the app re-sends the invitation; otherwise it sends a normal reset link. A failed sign-in explains what to do next (reset the password, wait for approval, or apply). Staff can send dashboard feedback from **Help → Dashboard feedback**; founders and managers read it at `/help/feedback`.

Applications are visible only to managers and founders at `/careers/applications`; updates and deletions are recorded in the audit log. The database migration is `20261023000100_career_applications.sql`.

Apply the migration through the normal Supabase migration process after reviewing the target project:

```bash
npx supabase migration list
npx supabase db push
```

Set `CAREER_IP_HASH_SECRET` to a private random value in the server environment to enable per-network hourly submission limits. The raw network address is never stored. The email-based duplicate limit remains active without this setting. Applicants may submit without signing in; hiring information is available to authorised staff only.

Template source archives are restricted at both the download route and gallery UI: founders can download every design, while developers can download only a design attached to a project assigned to them. Sales, managers, clients and signed-out visitors cannot download source archives. Public design previews remain available to everyone.

Financial and deal records use database access controls as well as page permissions. Only managers and founders can read full payment records or quote records; assigned sales and developers receive only a payment reference, type and status for their own project. Clients see their own quote only through its expiring customer link. Managers can revoke access for active sales accounts only. The founder can revoke or restore any account; only the founder can restore access after it has been revoked. Apply migrations `20261025000100_restrict_employee_financial_reads_and_revoke_access.sql` and `20261101000200_manager_sales_revoke_only.sql` through the reviewed Supabase migration process.

## Project payment and handover

New projects use two provider-confirmed payments. The booking request is exactly 30% of the accepted project total (projects agreed before migration `20261103000100` keep the older rule: rounded to the nearest ₹1,000, minimum ₹1,000). Assignment, active work and preview sharing are blocked until that booking amount is verified. Before a staged project enters review, the developer must save its private company GitHub repository URL and preview URL. When a manager approves the preview, the database creates the exact final-balance request as approved; the manager action creates the customer payment link. The founder receives an informational notification after link creation. The live URL cannot be recorded and the project cannot be handed over until the provider confirms the full amount. The founder override is retained only for projects grandfathered to the older plan and is audit-logged.

After full payment, a manager or founder records the real live URL and marks the project delivered. Domain purchase, DNS setup and attachment are manual/external operations; there is no registrar integration in this application. Never describe a preview link as a published website.

Apply `20261029000100_project_payment_stages.sql` and `20261101000100_delivery_repo_and_final_payment_workflow.sql` using the reviewed migration process after confirming the target project's migration history. Existing projects are grandfathered; newly created projects and quotes accepted after the staged-payment migration use the two-stage workflow.

See [docs/DELIVERY_WORKFLOW.md](DELIVERY_WORKFLOW.md) for the company GitHub and Vercel setup, source-access boundaries and the manual deployment steps. The app does not provision repositories or deployments.

## Attribution reviews and staff payouts

**Attribution reviews** (*Enquiries → Attribution reviews*). Opened automatically when a visitor used two agents' links, or a returning customer (same phone) arrives through a different agent. Check with the customer which agent helped them. If the project must be credited to someone else, change the agent on the project (a reason is required), then resolve the review with the decision. Commission already earned stays with the old agent; move it with a founder adjustment if needed.

**Verifying UPI IDs** (founder). When someone adds or changes a UPI ID you get a notification. On *Staff payouts → UPI IDs to verify*: validate with RazorpayX and compare the registered name, or ask the person to confirm an INR 1 test transfer, then approve with a short note. If a change looks unexpected, call the person first — a changed UPI ID is a common fraud pattern. Changed IDs also wait for the cooling-off period.

**If something looks wrong**, press *Pause all payouts* first. It stops new RazorpayX transfers only; customer payments and records continue.

**Monthly payout run**

1. Open *Staff payouts*. *Ready* shows what has passed the refund hold. A negative *Ready* means a refund arrived after an earlier payout and will be deducted.
2. Prepare each payout and compare its amount and verified destination with the staff member’s details. A manager may approve another person’s payout. Cancel and prepare again if the destination has changed.
3. For a manual transfer, confirm receipt before recording the UTR and payment date in India. For RazorpayX, send once and follow the original reference. An uncertain transfer must stay reserved. Never send a second payment based on a missing response.
4. If a transfer bounces, *Mark reversed*. If the person says it did not arrive, *Mark disputed*, then later *Confirm received* or *Mark reversed*. Reversed payouts put the earnings back on the balance.

Use **Staff payouts → Staff pay & commissions** to match the last 30 days of ledger credits with transfers. Failed and returned amounts remain owed. Verify the affected UPI details again before preparing another payout. See the [rollout checklist](PAYMENTS.md#updating-an-existing-installation).

Payout rules (*Staff payouts → Payout rules*): the refund hold in days and the developer delivery-pay rule (off by default). Do not set `PAYOUTS_MODE=razorpayx` until the steps in [PAYMENTS.md](PAYMENTS.md#turning-on-razorpayx-payouts-optional) are done.

Only the founder can permanently delete an account; managers deactivate instead.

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
| Invitation or reset email opens `localhost:3000` (or shows `#access_token`) | The email was generated with a localhost Site URL, an unapproved callback, or an old/default email template. Set the production Site URL and allow-list to `https://z-sigma-three.vercel.app` and `/auth/confirm`, install the repo's invite/recovery templates, and resend the email. Old links keep their original destination. `type=invite` is an invitation link; `type=recovery` is a password reset. |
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
