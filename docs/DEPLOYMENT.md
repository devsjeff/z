# Deployment (Vercel + Supabase)

Nothing in this repository deploys automatically. Each step below needs a person with access to the accounts.

## 1. Supabase (production project)

Use a **separate** Supabase project for production. Do not reuse the development or test project.

1. Follow README §2.2 (disable sign-ups, URL configuration with your real domain, email templates, **custom SMTP**).
2. Link the project and apply the migrations:

```bash
npx supabase link --project-ref YOUR_PROD_REF
```

```bash
npx supabase db push
```

3. Create the founder:

```bash
npm run bootstrap:founder -- --email founder@youragency.com --name "Founder Name"
```

Run this from a machine with the production values in `.env.local`, then delete those values from that machine afterwards.

## 2. Vercel

1. Push the repository to GitHub (your decision; nothing here pushes for you), then **Vercel → Add New Project → Import**.
2. Framework: Next.js (auto-detected). Build command `npm run build`. Node 20+.
3. **Environment variables** (Settings → Environment Variables). Set them per environment:

| Variable | Production | Preview |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | prod project | test project |
| `NEXT_PUBLIC_APP_URL` | `https://your-domain` | preview URL |
| `PAYMENTS_MODE` | `razorpay` (after test mode works) | `simulated` or `razorpay` + test keys |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | **live** keys and live webhook secret | **test** keys |
| `CRON_SECRET` | 32+ random characters | different random value |
| `CLEANUP_ALLOW_DESTRUCTIVE` | `false` at first; `true` only after reviewing dry-run reports | `false` |

4. Deploy, then add your custom domain. Update the Supabase **Site URL** and **Redirect URLs** to the final domain.
5. `vercel.json` schedules `/api/cron/cleanup` every Sunday at 03:00 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically. Cron jobs run only on **production** deployments, and limits vary by plan (check your plan's cron allowance). If your plan cannot run it, use any external scheduler that sends the same header (see OPERATIONS.md).

## 3. Production checklist

- [ ] Separate Supabase project for production; migrations applied with `db push`
- [ ] Public sign-up **disabled**; minimum password length 10; email templates updated; custom SMTP working (send yourself a reset email)
- [ ] Storage bucket `project-assets` exists and is **private**
- [ ] Founder created; at least one more founder invited (so one lost account cannot lock you out)
- [ ] All secrets set only in Vercel environment variables; none start with `NEXT_PUBLIC_` except the URL, publishable key and app URL
- [ ] `PAYMENTS_MODE=razorpay` with **live** keys in Production only; live webhook created; a small real payment and refund verified
- [ ] `/api/health` returns `ok`; `curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/health` shows all checks `ok`
- [ ] First cleanup run reviewed in **Reports → Maintenance runs** while still in dry-run mode
- [ ] Backups configured (below) and one restore rehearsed
- [ ] CI is green on the commit being deployed

## 4. Backups and recovery

- **Supabase automatic backups:** paid plans include daily backups, and Point-in-Time Recovery is an add-on. The free plan has **no automatic backups**. Check what your plan provides; do not assume backups exist.
- **Your own logical backup** (any plan): run regularly from a trusted machine and store the output encrypted, off-site.

```bash
npx supabase db dump --linked -f backup-schema.sql
```

```bash
npx supabase db dump --linked --data-only -f backup-data.sql
```

- **Storage files** are not included in database dumps. Copy the `project-assets` bucket separately (Supabase S3-compatible access or the Storage API).
- **Restore rehearsal:** restore into a *new* Supabase project, point a preview deployment at it, and check that you can sign in and see projects.

## 5. Rollback

- **App code:** Vercel → Deployments → choose the previous good deployment → **Promote to Production**. This is instant and does not touch the database.
- **Database:** migrations are forward-only. Never edit an applied migration. To undo a change, write a new migration that reverses it, test it on a copy, then `db push`. For data loss, restore from backup or PITR into a new project and switch the environment variables.
- **Secrets:** if a key leaks, rotate it in Supabase or Razorpay first, then update Vercel and redeploy.
