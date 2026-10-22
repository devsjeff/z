# Payments with Razorpay

> Never use real payments during development. Start with **simulated** mode, then Razorpay **test** mode, and switch to **live** keys only in production after the checklist below.

## Modes

| `PAYMENTS_MODE` | Keys | What happens |
|---|---|---|
| `simulated` (default) | none | Links point to `/pay/simulated/<id>`; everything is labelled "SIMULATED — no real money". Staff can simulate *paid* or *failed* (disabled in production builds). Refunds are simulated. |
| `razorpay` + `rzp_test_…` keys | test | Real Razorpay test API; use Razorpay test cards and UPI ids. Badges show "Razorpay test mode". |
| `razorpay` + `rzp_live_…` keys | live | Real money. |

## How a payment flows

1. The customer accepts the written project total. The booking amount is **exactly 30%** of the total, rounded to the nearest paisa (`private.exact_booking_amount`; ₹16,000 → ₹4,800). Projects agreed before this rule (`projects.booking_rule = 1`) keep the older rule: 30% rounded to the nearest ₹1,000, minimum ₹1,000, capped at the total. The database refuses any other booking amount.
2. A booking-payment request waits for founder approval, unless the customer checks out with a package the founder explicitly pre-approved for online payment. The server creates a Razorpay Payment Link with partial payment disabled.
3. The project can be reviewed while payment is pending, but it cannot be assigned to a developer or moved into active work until the provider confirms the booking payment.
4. The developer adds the private company GitHub repository URL and a preview URL, then submits the work for review. The manager approves the preview; the database creates the exact remaining-balance request already approved, and the manager action creates the payment link. The founder receives an informational notification when that link is ready.
5. The client can view the approved preview and pay the remaining balance. Staff cannot add the live website URL or mark a new-plan project handed over until the full net amount is provider-confirmed.
6. After the final payment is verified, a manager or founder records the actual live URL and marks the project delivered. Buying or attaching a domain is still handled through the configured domain provider and recorded by staff; this repository does not include an automated registrar integration.
7. Razorpay sends a webhook. The server:
   - verifies `X-Razorpay-Signature` = HMAC-SHA256(raw body, webhook secret) with a constant-time comparison,
   - records the event by `X-Razorpay-Event-Id` (a unique constraint makes duplicates no-ops),
   - checks the amount and currency against the stored request before marking it *Paid*.
8. If the client returns through the callback URL, the redirect signature is verified **against the link id and reference stored in our database**, and the status is then fetched from Razorpay's API. The redirect alone never marks anything paid.
9. **Check status with Razorpay** on the payment page does the same server-to-server reconciliation at any time.

## Website orders and quotes

- **Online checkout** records the complete agreed total, but requests only the booking amount first. It is `approved` immediately only for packages the founder marked "Pre-approve online payments" (`requested_by` / `approved_by` = the founder who approved that package price; audit `payment.preapproved`). Otherwise it waits for founder approval. The final balance is requested only after manager preview approval.
- **Accepted quotes** use the same two stages. The database calculates the exact amount for each stage; staff cannot enter an arbitrary payment amount for new-plan projects. Booking requests retain the existing approval or package pre-approval rules. Final requests are automatically approved only after manager preview approval and database validation of the booking payment and remaining balance.
- Projects created before the staged-payment migration are grandfathered to their previous payment behavior. Do not change their payment plan casually; check the accepted quote and payment history first.
- The existing founder override remains available only for those grandfathered projects and is audit-logged. The two-stage plan has no handover override: verify the full provider-confirmed balance first.
- Real links need `PAYMENTS_MODE=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Payment confirmation still comes only from the webhook or reconciliation.

## Event → status mapping

| Razorpay event | Effect |
|---|---|
| `payment_link.paid`, `payment.captured`, `order.paid` | → **paid**, only if amount and currency match; otherwise an urgent *Payment amount/currency mismatch* issue and no status change |
| `payment.authorized` | created/failed → authorized |
| `payment.failed` | created/authorized → failed and a *Customer payment attempt failed* issue. Not final: the customer can retry, and a later paid event still wins. |
| `payment_link.partially_paid` | → partially_paid and an issue (partial payments are disabled, so this is unexpected) |
| `payment_link.expired` / `.cancelled` | → expired / cancelled (only if not paid) |
| `refund.created` / `.processed` / `.failed` | Refund request → processing / processed / failed. Payment totals are recalculated from confirmed refunds → refund_pending / partially_refunded / refunded. Refunds not requested through the portal are recorded and raise an issue. |
| `payment.dispute.*` | → disputed and an urgent issue; won/closed → back to paid |

Statuses never move backwards: a late `payment.failed` after `paid` changes nothing. Unknown event types are acknowledged and ignored.

## Refunds

1. A manager or the founder clicks **Request refund**, giving an amount (up to the refundable balance) and a reason. Only one open request per payment is allowed (database unique index).
2. Only the founder can approve. Approval immediately calls `POST /v1/payments/{id}/refund` with `receipt` = our `RFD-…` reference.
3. The database moves the request `approved → processing` atomically before the API call, so a double click cannot submit twice.
4. The refund counts as *Refunded* only after `refund.processed`, or after Razorpay's API response says `processed`. API errors mark it *failed* and open an issue.

## Setting up Razorpay test mode

1. Create a Razorpay account and switch the Dashboard to **Test Mode**.
2. **Account & Settings → API Keys → Generate Test Key**. Put the id in `RAZORPAY_KEY_ID` and the secret in `RAZORPAY_KEY_SECRET`. Set `PAYMENTS_MODE=razorpay`.
3. Webhooks need a public HTTPS URL. Deploy to a Vercel *preview* environment, or use a tunnel such as `ngrok http 3000` locally.
4. **Account & Settings → Webhooks → Add New Webhook**:
   - URL: `https://YOUR-DOMAIN/api/webhooks/razorpay`
   - Secret: a long random string. Put the same value in `RAZORPAY_WEBHOOK_SECRET`.
   - Events: `payment_link.paid`, `payment_link.partially_paid`, `payment_link.expired`, `payment_link.cancelled`, `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`, `payment.dispute.created`, `payment.dispute.won`, `payment.dispute.lost`, `payment.dispute.closed`
5. Restart the app. **Settings → Integration status** (founder) should show the keys and webhook secret as configured.
6. Test: request a ₹1 payment, approve it, open the link, and pay with a Razorpay test card. Confirm that the payment page shows *Paid* and that the event log lists `payment_link.paid`. Then test a refund.
7. Send a webhook with a wrong signature (for example with `curl`). The endpoint must answer `400 Invalid signature`. The Playwright smoke test checks this.

## Going live

Only after test mode works end to end:

1. Complete Razorpay KYC and activation.
2. Generate **live** keys and create a **separate live webhook** with a new secret.
3. Set the live values in the **Production** environment variables only. Preview and development environments keep test keys.
4. Make a small real payment and refund it to confirm the round trip.
5. Never commit keys. Rotate them immediately if they leak (Razorpay Dashboard → API Keys → Regenerate).

## Sales attribution (who earns commission)

- **First valid referral wins.** `?ref=CODE` on any public page is checked against the database (`check_referral_code`: the code must belong to an *active* sales agent, manager or founder) and stored for 30 days in an HMAC-signed, http-only cookie (`zep_ref`, signed with `REFERRAL_SIGNING_SECRET`, or a key derived from `SUPABASE_SECRET_KEY`). A forged, expired or edited cookie is ignored. A later link from a *different* agent never replaces it; it is kept in `zep_ref_conflict` and, when the visitor sends an enquiry, an **attribution review** is opened.
- **Returning customers.** If a new enquiry has the same phone number as an earlier one with a different referrer, a review is opened as well.
- **Reviews** (Enquiries → Attribution reviews, founder/manager): decide, then resolve or dismiss with a written decision. Commission is never awarded twice automatically.
- **Changing the agent on a project** is possible only through `set_project_acquisition` by the founder or a manager, with a reason of at least 10 characters. A trigger refuses any other change to `acquisition`, `referral_agent_id`, `commission_percent` or `discount_percent`. Managers cannot credit themselves. Old and new agent and the reason are audited, and both agents are notified. Enquiries keep their original referrer permanently.
- Commission and discount are internal: never shown on public pages, in `/portal`, or returned by `get_client_project*`.

## Commission ledger

`earnings_ledger` is an **append-only** record (a trigger blocks update/delete, even for the service role). Entries are written by database triggers, never by the browser:

| Event | Entry |
|---|---|
| A payment request becomes `paid` with the full amount (provider-confirmed via `apply_payment_event`) | `commission_earned` = round(amount × project's frozen `commission_percent` ÷ 100). One per payment and agent (unique index), so a replayed webhook or a second paid event earns nothing more. |
| A refund is confirmed (`amount_refunded` grows) | `commission_reversed` for the difference, at the same frozen rate |
| The customer disputes the payment | `commission_reversed` for everything still earned (held) |
| The dispute is won/closed | `commission_reinstated` |
| A project is completed and the founder has set a developer rule | `developer_earned` (see below) |
| Founder correction (e.g. after an attribution change) | `adjustment` with a reason (≥ 10 characters), audited |

Rules: unpaid, partially paid, failed, expired or mismatched payments earn nothing. Direct customers (no agent) earn nothing. The rate is the one saved on the project when it was created (30% default today); changing the default later does not change existing projects. Changing the agent on a project affects payments confirmed afterwards; correct earlier entries with a founder adjustment. Entries from simulated payments are labelled *Simulated*.

**Developer compensation** is **off** until the founder sets it on *Staff payouts → Payout rules*: a fixed amount per completed project, or a percentage of the money collected. The rule is copied onto each project when its lead developer is assigned (`projects.developer_compensation`) and paid when the project reaches `completed`, split equally with a co-developer. Projects assigned while it was off never earn it retroactively.

## Staff payouts

```
earned (ledger entry, not in a payout)
  → pending_review  (manager or founder: "Prepare payout")
  → approved        (founder only)
  → paid            (founder records the bank/UPI transfer reference — manual, the default)
     or queued → processing → paid        (RazorpayX, only when enabled; status from RazorpayX only)
side exits: cancelled (before money moves), failed / reversed (provider or bank), disputed (person says not received)
```

- *Prepare payout* reserves every entry that is ready for one person. Entries younger than the **refund hold** (`payout_hold_days`, default 7) wait; negative entries always count. An entry can be in only one live payout (unique index), so nothing is paid twice. One open payout per person.
- Only the **founder** approves, rejects (reason required), records a transfer, cancels or marks disputed/reversed. Managers cannot approve, and nobody below founder can prepare a payout for themselves.
- A transfer reference (UTR) can be recorded on only one payout, only for approved manual payouts, with a date within the last 60 days.
- Rejected, cancelled, failed and reversed payouts release their entries back to the balance. A refund that arrives after a payout creates a negative entry that is deducted from the next payout.
- Staff see only their own entries and payouts (*My earnings*); the founder and managers see everyone (*Staff payouts*); clients see nothing. Every state change is audited.

### Turning on RazorpayX payouts (optional)

Leave `PAYOUTS_MODE=manual` until all of this is done. Nothing in the app reports a payout as paid unless RazorpayX says `processed`.

1. Activate RazorpayX for the business (separate KYC) and note the **account number** money is sent from. Try everything in **test mode** first.
2. For each person, create a Contact and a Fund Account (bank or UPI) in the RazorpayX dashboard. The portal stores only the `fa_…` id and a short label (founder-only table `payout_accounts`) — never account numbers or UPI ids.
3. Set server env vars: `PAYOUTS_MODE=razorpayx` and `RAZORPAYX_ACCOUNT_NUMBER`. The existing `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are used for the API.
4. In the Razorpay webhook settings add `payout.queued`, `payout.pending`, `payout.processed`, `payout.reversed`, `payout.failed` and `payout.rejected` to the same URL (`/api/webhooks/razorpay`, same secret).
5. On an approved payout the founder sees *Send via RazorpayX*. The server calls `POST /v1/payouts` with `X-Payout-Idempotency` = the payout reference, so a retry after a timeout cannot send money twice. If the outcome is unknown the payout stays *queued*; *Check status / retry* repeats the same request or reads the payout from RazorpayX.
6. Do a ₹1 test payout end to end before using live keys.

## What is never stored

Card numbers, CVV, UPI PINs, VPAs, customer phone or email from the payment payload, raw webhook bodies, and API secrets. `payment_webhook_events.summary` holds only ids, statuses, amounts, method and a trimmed error description.
