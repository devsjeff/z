# Payments with Razorpay

> Never use live payments during development. Start with **demo** mode, then Razorpay **test** mode, and switch to **live** keys only in production after the checklist below.

## Modes

| `PAYMENT_SIMULATION` | Keys | What happens |
|---|---|---|
| `demo` (default) | none | Links point to `/pay/simulated/<id>`; everything is labelled "SIMULATED — no real money". Staff can simulate *paid* or *failed* outside production. Demo links cannot be created in production. |
| `real` + `rzp_test_…` keys | test | Razorpay test API; use Razorpay test cards and UPI ids. No real money moves. Badges show "Razorpay test mode". |
| `real` + `rzp_live_…` keys | live | Razorpay live API; real money moves. Use only after approval and live checks. |

`PAYMENTS_MODE=simulated|razorpay` remains supported only as a fallback when `PAYMENT_SIMULATION` is unset. Neither mode changes the quoted total. Do not set package prices to ₹1 for testing: package and quote prices are calculated and rechecked by database functions, and the provider receives the confirmed server-side payment amount.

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

- **Online checkout** records the complete agreed total, but requests only the booking amount first. It is `approved` immediately only for packages the founder marked "Pre-approve online payments" (`requested_by` / `approved_by` = the founder who approved that package price; audit `payment.preapproved`). Otherwise it waits for founder approval. The final balance is requested only after manager preview approval. When a client accepts a staff-approved quote online and the project is ready, `prepare_booking_after_acceptance` (service role) creates the booking request as approved by the rules and the website creates the link at once (audit `payment.booking_auto_approved`).
- **Accepted quotes** use the same two stages. The database calculates the exact amount for each stage; staff cannot enter an arbitrary payment amount for new-plan projects. Booking requests retain the existing approval or package pre-approval rules. Final requests are automatically approved only after manager preview approval and database validation of the booking payment and remaining balance.
- Projects created before the staged-payment migration are grandfathered to their previous payment behavior. Do not change their payment plan casually; check the accepted quote and payment history first.
- The existing founder override remains available only for those grandfathered projects and is audit-logged. The two-stage plan has no handover override: verify the full provider-confirmed balance first.
- Real provider links need `PAYMENT_SIMULATION=real`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Payment confirmation still comes only from the webhook or reconciliation.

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
2. **Account & Settings → API Keys → Generate Test Key**. Put the id in `RAZORPAY_KEY_ID` and the secret in `RAZORPAY_KEY_SECRET`. Set `PAYMENT_SIMULATION=real`.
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

## Commission split (30 / 30 / 15 / 25)

Projects created after migration `20261113000100` freeze this split in Postgres: **referring Sales member 30%, founder 30%, assigned manager 15%, assigned developer 25%**. Old projects retain their earlier frozen terms; this migration does not recalculate their history.

| Customer pays | Sales | Founder | Manager | Developer |
|---|---|---|---|---|
| ₹4,000 | ₹1,200 | ₹1,200 | ₹600 | ₹1,000 |
| ₹5,000 | ₹1,500 | ₹1,500 | ₹750 | ₹1,250 |
| ₹9,000 | ₹2,700 | ₹2,700 | ₹1,350 | ₹2,250 |
| ₹16,000 | ₹4,800 | ₹4,800 | ₹2,400 | ₹4,000 |

- **Per confirmed payment, from the money actually received.** The booking (30%) and the final balance are split separately when each is confirmed by Razorpay; together they equal the split of the total, so nothing is counted twice. Every split is written to the append-only `payment_allocations` table (one row per role per change).
- **Partial payments:** payment links do not allow partial payment. If one happens anyway, nothing is allocated until that request is fully paid.
- **Refunds and disputes:** the allocation follows the money we kept (`amount_paid − amount_refunded`; 0 while disputed). Each change adds negative (or reinstating) rows — history is never edited.
- **Taxes:** if the accepted quote includes GST, the tax part (taxable ÷ total) is excluded from the base and recorded as `tax` — it is owed to the government, not split.
- **Payment gateway fees** are not deducted from shares; the company absorbs them.
- **Rounding:** each share is rounded to the nearest paisa; the company reserve is the remainder, so allocations always equal the tax-exclusive amount collected.
- **When each share is credited:** Sales and founder shares are recorded as soon as a payment is confirmed. Developer (25%) and manager (15%) are allocated per payment but credited to assigned people as soon as the manager **approves the preview** (`ready_for_delivery`), then topped up when the final payment is confirmed. Two assigned developers share equally. The manager share goes to `manager_id` only when that profile has the manager role.
- **Direct clients** without a valid Sales referral do not generate Sales commission. New organic projects freeze the unused Sales 30% into the founder's share (60% total); referred projects retain the 30/30/15/25 split. Existing projects keep their saved terms. Referral attribution is fixed for each payment, so a later change cannot create commission on money already split.
- **Unassigned roles:** a developer or manager share without an assigned beneficiary stays unclaimed in the company reserve. It is never paid to another person automatically.
- **Founder record:** the founder recipient is snapshotted on the project. Each founder earning is linked to the verified payment and project in the append-only earnings ledger. Refunds and disputes create reversals, never edits.

Payment links are created server-side from the approved payment record. Public checkout and quote functions calculate and recheck the amount from the database package/quote; the browser cannot set the Razorpay amount. A template selects the design, not the price. The configured package and accepted quote determine the price.

## Commission ledger

`earnings_ledger` is an **append-only** record (a trigger blocks update/delete, even for the service role). Entries are written by database triggers, never by the browser:

On a payment's detail page, the founder can review the payment's allocation history, project earnings, and linked staff payouts, including payout status, masked destination, and transfer references. Open a payout to view its verified destination details. Weekly maintenance does not delete payment, allocation, earnings, payout, provider-event, or audit history; these records are retained for reconciliation.

| Event | Entry |
|---|---|
| A new-split payment is confirmed via `apply_payment_event` | `commission_earned` for the attributed Sales person and `commission_founder_earned` for the founder snapshot, each linked to that payment and project. Unique indexes and provider-event idempotency prevent duplicate entries. |
| An older project payment is confirmed | `commission_earned` under that project's legacy frozen commission rule. |
| A refund is confirmed (`amount_refunded` grows) | `commission_reversed` for the difference, at the same frozen rate |
| A new-split founder amount is refunded or disputed | `commission_founder_reversed` for the matching amount |
| The customer disputes the payment | `commission_reversed` for everything still earned (held) |
| The dispute is won/closed | `commission_reinstated` / `commission_founder_reinstated` |
| A new-split project's preview is approved (or it is delivered/completed) | `developer_share` / `manager_share` entries for the assigned people, based on the project-linked confirmed-payment allocations |
| A project is completed and the founder has set a developer rule | `developer_earned` (see below) |
| Founder correction (e.g. after an attribution change) | `adjustment` with a reason (≥ 10 characters), audited |

Only confirmed live payments fund payouts. New organic projects credit the unused Sales share to the founder under their saved terms. Earlier projects keep their original terms. Test and simulated receipts stay out of confirmed collections and payable earnings. Project-level shares without a payment mode are excluded when a project contains non-live receipts. Review mixed-mode projects before settling them.

**Developer compensation** is **off** until the founder sets it on *Staff payouts → Payout rules*: a fixed amount per completed project, or a percentage of the money collected. The rule is copied onto each project when its lead developer is assigned (`projects.developer_compensation`) and paid when the project reaches `completed`, split equally with a co-developer. Projects assigned while it was off never earn it retroactively.

## UPI payout destinations

Every founder, manager, sales agent and developer adds their UPI ID under **Settings → Payout details (UPI)**:

1. The format is checked in the browser and again in the database (`name@handle`). A valid format does **not** prove the ID exists or belongs to the person — the page says so.
2. Before saving, a warning dialog shows the UPI ID in large type with the required text ("IMPORTANT: Verify your UPI ID carefully before saving…"). Saving needs an explicit tick; the database refuses the call without it.
3. Every save of a new UPI ID: status goes back to **not verified**, any RazorpayX fund account is cleared, a **cooling-off** period starts for changes (`payout_upi_cooling_hours`, default 24), the person and the founder are notified, and an audit event is written with masked values only (`as****@okhdfc`).
4. **Verification** (founder, on *Staff payouts → UPI IDs to verify*): with RazorpayX enabled, *Validate with RazorpayX* registers a contact + VPA fund account and runs a fund-account validation; compare the registered name, then approve. Without RazorpayX, verify manually (e.g. an INR 1 test transfer) and approve with a note. Nobody can verify their own UPI ID; a founder's own ID needs another founder.
5. Only the person and the founder can read a UPI ID (RLS); managers and other staff cannot.

**Rules that keep payouts free of arguments.**
- **No UPI ID, no registering customers (Sales).** A sales person without a usable UPI ID (none saved, or rejected) cannot register customers: *Register customer*, the paste list and *Make order* all stop with a clear message and a button to Settings → Payout details. A UPI ID that is added and waiting for the founder is enough. This is enforced in the Server Actions (`upiBlockMessage`) and shown on the Register page; customers who register through a sales person's own link are never blocked, their money is simply held until a UPI ID exists.
- **One UPI ID, one ZEP account.** `set_my_payout_upi` refuses a UPI ID that is already saved on another account.
- **Reminders.** Everyone except the founder without a usable UPI ID gets a daily morning reminder (Sales: "you cannot register customers"). Someone who already added one and is waiting for verification is not reminded; a rejected one is.
- **"How you get paid"** (Settings and My earnings) shows each role's percent (30 / 30 / 25 / 15), when it is credited, the refund hold, the minimum payout, who sends it and the UPI cooling-off, using the founder's real settings.
- **Calls are counted per customer.** "Calls today" counts different customers called, so tapping an outcome ten times on one customer is one call (`get_my_calls_today`, team activity, daily check and the morning summary all agree).
- **Pay the team.** The founder's and managers' daily check shows how many people are ready to be paid (money past the refund window, a usable UPI ID, nothing open) with a link to *Staff payouts*.

**Held money.** While someone has no UPI ID, an unverified/rejected one, or is in cooling-off, their earnings stay in the ledger as owed and **held in the company account**: no payout can be prepared, recorded or sent, nothing is marked paid, and nothing moves to anyone else. Their *My earnings* page and the founder dashboard show the held amount and the reason. Once the UPI ID is verified (and cooling-off has passed), the held amount becomes payable.

## Automatic payouts

Off by default. Requires all of: `PAYOUTS_MODE=razorpayx` with RazorpayX keys and account number, the founder's *Automatic payouts* switch (*Staff payouts → Payout rules*), and payouts not paused.

1. Razorpay Checkout → verified webhook → `apply_payment_event` records the payment once.
2. Triggers write the allocation and the ledger entries (above), exactly once per change.
3. Once a day (`/api/cron/payouts`, Vercel Cron, `CRON_SECRET`) — or when the founder presses *Run automatic payouts now* — the job prepares eligible requests for manager/founder review and sends only approved payouts. A founder hold blocks a payout even after approval:
   - reconciles every unfinished RazorpayX payout first (by payout id, or by our reference),
   - creates one automatic payout per eligible person: verified UPI ID, past cooling-off, money past the refund hold, at least the minimum amount (`payout_min_amount`, default ₹100), no payout already open,
   - sends each with `POST /v1/payouts` (mode `UPI`, `X-Payout-Idempotency` = our payout reference).
4. A payout is **paid only when RazorpayX reports `processed`** (API response, verified `payout.*` webhook or reconciliation). `queued`/`pending`/`processing` → processing; `failed`/`rejected`/`cancelled` → failed and the money returns to the balance; `reversed` → reversed and returns to the balance; any unknown status keeps the payout as it is and flags it.
5. **Uncertain or mismatched responses** keep the original amount reserved. The next run looks up the transfer by its original provider ID or reference. An empty lookup never triggers another send. Check the provider dashboard and reconcile the original transfer before taking further action.
6. **Emergency stop:** *Pause all payouts* on *Staff payouts* stops every new RazorpayX transfer (automatic or founder-sent). Customer payments, the ledger and existing records are not affected.

The portal does not read the RazorpayX balance; check it in the RazorpayX dashboard. With `queue_if_low_balance`, RazorpayX queues payouts until funds arrive.

## Staff payouts

```
earned (ledger entry, not in a payout)
  → pending_review  (manager or founder: "Prepare payout")
  → approved        (founder or a manager reviewing someone else)
  → paid            (founder records the bank/UPI transfer reference — manual, the default)
     or queued → processing → paid        (RazorpayX, only when enabled; status from RazorpayX only)
side exits: cancelled (before money moves), failed / reversed (provider or bank), disputed (person says not received)
```

- *Prepare payout* reserves every entry that is ready for one person. Entries younger than the **refund hold** (`payout_hold_days`, default 7) wait; negative entries always count. An entry can be in only one live payout (unique index), so nothing is paid twice. One open payout per person.
- A **manager or founder** can approve or reject a pending payout (a reason is required to reject). Managers cannot approve their own payout. Only the **founder** can record a manual transfer, cancel or mark a payout disputed/reversed, control payout settings, and place or release a founder hold. A founder hold blocks manager review and all payment paths; managers cannot remove it.
- A transfer reference (UTR) can be recorded on only one payout, only for approved manual payouts, with a date within the last 60 days.
- Rejected, cancelled, failed and reversed payouts release their entries back to the balance. A refund that arrives after a payout creates a negative entry that is deducted from the next payout.
- Staff see only their own entries and payouts (*My earnings*); the founder and managers see everyone (*Staff payouts*); clients see nothing. Every state change is audited.

### Checking the last 30 days

Founders and active managers can open **Staff payouts → Staff pay & commissions**. The window includes today and the previous 29 calendar days in India. Transfers show the payment date or the latest status change, the masked destination saved at preparation, the beneficiary, amount and available transfer reference. Manual payments rely on the founder's record. A RazorpayX credit requires a matching processed transfer and can later reverse. The earnings ledger shows individual project pay, commissions and corrections by entry date with their current payout status. One transfer can cover many earnings. Adding the two views would double count.

A failed or returned payout restores the amount owed and requires fresh verification of the affected UPI details. Invalid destinations leave funds under founder control in the business account. The portal never redirects staff earnings into the founder's personal UPI account or reads the bank balance.

### Updating an existing installation

1. Pause payouts, stop manual sends and reconcile any in-flight requests. Keep the original provider references. Legacy requests with no saved provider ID or destination binding may require manual reconciliation.
2. Check for duplicate IDs before applying the unique index. Resolve each with its owner if the following query returns a nonzero count.

   ```sql
   select count(*) from (
     select lower(upi_id) from public.payout_accounts
     where upi_id is not null group by 1 having count(*) > 1
   ) duplicates;
   ```

3. Apply migrations `20261221000100` and `20261221000200` in order during the application update. They change RPC signatures. Cancel and prepare any older unsent pending or approved requests again so each approval binds to a verified destination. Recheck the UPI details even if the person has the same display name.
4. Configure the canonical HTTPS `NEXT_PUBLIC_APP_URL`, Supabase redirect allowlist and invitation email delivery. New clients set their password through an email invitation. Accounts flagged for a legacy first password require email recovery. Verify email links and payout permissions before resuming.

### Turning on RazorpayX payouts (optional)

Keep `PAYOUTS_MODE=manual` during setup. Use mocked API responses for local tests. [RazorpayX account validation](https://razorpay.com/docs/api/x/account-validation/) requires an eligible account and is unavailable in test mode.

1. Confirm activation, source account number, access to [VPA validation](https://razorpay.com/docs/api/x/account-validation/vpa/), and provider IP allowlisting.
2. Configure production credentials only on the server. The portal requires `PAYOUTS_MODE=razorpayx`, `RAZORPAYX_ACCOUNT_NUMBER`, and live `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Keep automatic payouts off.
3. Subscribe to payout status events including queued, pending, processed, reversed, failed and rejected at `/api/webhooks/razorpay` with the configured webhook secret. Configure `CRON_SECRET` for daily reconciliation.
4. Have each person add their UPI details. Validate with RazorpayX, check the registered name independently and approve the exact destination. Manually verified IDs cannot be used for provider transfers.
5. Start with a founder-supervised approved transfer. Check the destination, amount, provider reference and the recipient's confirmation. Use *Check status* for an uncertain outcome. Keep the funds reserved until resolved. Enable automatic payouts only after reviewing this entire flow.

## What is never stored

Customer card numbers, CVV, UPI PINs and raw webhook bodies are excluded from the payment history. Staff UPI details are stored separately with restricted access. Transfer history uses masked destinations.
