# Operations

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
