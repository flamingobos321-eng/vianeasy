# Cashfree Pro payments: configuration and release boundary

## Current status

The owner selected Cashfree and reports an approved gateway. This replaces the
earlier Razorpay attempt, not historical receipt data. On 9 December 2026 the
workspace's saved sandbox credentials passed a read-only API authentication
check; that check created no order or payment. The running app also rejected an
unsigned webhook with the Cashfree signature error, rather than a browser
sign-in error.
On 9 December 2026 the owner reported a successful sandbox card checkout and Pro
activation. Cashfree Test logs supplied by the owner show HTTP 200 for two
`PAYMENT_SUCCESS_WEBHOOK` deliveries and one `PAYMENT_USER_DROPPED_WEBHOOK`.
The owner also reports Cashfree support confirmed pending payment attempts can
remain open until the configured order expiry. Failure/retry, duplicate delivery,
monthly/yearly transitions and production credentials remain unverified. No
production changes or real charges were made.

The app supports **manual renewals**, not recurring mandates or automatic debit.
Each purchase covers one business/owner, with identical monthly/yearly features.
First-year Founding Member pricing is ₹149 + ₹26.82 GST = **₹175.82 monthly** or
₹1,499 + ₹269.82 GST = **₹1,768.82 yearly upfront**. Subsequent standard renewals
after the first subscription year are ₹199 + ₹35.82 GST = **₹234.82 monthly** or
₹1,999 + ₹359.82 GST = **₹2,358.82 yearly upfront**. Server-side tax rules
determine CGST/SGST or IGST and tier eligibility.

Live order creation requires the explicit `CASHFREE_LIVE_CHECKOUT_ENABLED=true`
flag in both checkout readiness and the provider adapter. It defaults off.
Adding production credentials alone does not permit new charges. Keep the flag
unset until the separately approved launch addresses every blocker below.

## Credentials and environment

Store credentials only through the secure Secrets form, never in source,
frontend variables, URLs, logs or chat:

| Environment | Non-secret selection | Secret names |
| --- | --- | --- |
| Sandbox | `CASHFREE_ENVIRONMENT=sandbox` (default) | `CASHFREE_TEST_APP_ID`, `CASHFREE_TEST_SECRET_KEY` |
| Production, gated | `CASHFREE_ENVIRONMENT=production`; `CASHFREE_LIVE_CHECKOUT_ENABLED=true` only after launch approval | `CASHFREE_LIVE_APP_ID`, `CASHFREE_LIVE_SECRET_KEY` |

Cashfree calls its credentials **App ID / Client ID** and **Secret Key / Client
Secret**. Use a matching pair from the Payment Gateway dashboard in the chosen
environment, not Payouts, Secure ID or a different account.

Cashfree PG webhook verification uses that environment's **API client secret**.
It does not use a separately invented webhook secret, and the saved Razorpay
secrets cannot authenticate Cashfree. Existing Razorpay secrets are not deleted.

`pnpm --filter @workspace/api-server pro:check` makes a read-only GET for a
random nonexistent merchant order. Only a valid response or the authenticated
`order_not_found` result passes; generic 404s/authentication failures do not.
It never creates an order, charges a card or prints credentials/customer data.

## Hostinger and database preparation

- Keep the existing external Clerk configuration, MySQL and single Node process.
  Do not replace the database/auth or run a second payment service.
- For a fresh installation, the normal schema includes the billing tables.
  Existing installations use the explicit additive Node migration, or review
  and apply `cashfree-upgrade.sql` once after the original billing migrations.
  Check for existing columns before running the SQL upgrade. No documents,
  saved presentation snapshots or invoice numbers are deleted or rewritten.
- Existing orders default to their original Razorpay/sandbox identity.
  New orders explicitly record Cashfree and the selected environment.
  Do not rewrite old purchases as Cashfree. Outstanding old-provider orders
  must be resolved before a new chargeable purchase is allowed.
- Run sandbox checkout only with an isolated test database. Never point sandbox
  and live instances at the same customer database. Environment-tagged
  entitlement projections additionally prevent sandbox periods activating Pro
  when the server is configured for production.
- Keep reconciliation as an on-demand command/host cron:
  `pnpm --filter @workspace/api-server pro:reconcile`, or `npm run pro:reconcile`
  in the prepared Hostinger package. It processes only the configured
  provider/environment, paginates all orders and exits nonzero on failures.
  It never creates a new checkout.

## Webhook and website domain

The owner supplied `https://www.vianeasy.com`. Its intended webhook endpoint is:

`https://www.vianeasy.com/api/subscription/webhook`

**Do not consider it ready yet:** the currently released Hostinger handler
requires browser sign-in at that path. It cannot accept Cashfree deliveries
until the updated raw webhook route is included in the separately approved
release. This task does not deploy or change the live site.

In the matching Cashfree dashboard environment:

1. Whitelist the website domain for web checkout. Domain approval and gateway
   account approval are separate from API credential verification.
2. Add the public webhook endpoint for the appropriately isolated instance.
   Do not send sandbox checkout into the live customer database.
3. Select payment success, payment failure, user-dropped payments and refund
   status notifications. The handler recognises `PAYMENT_SUCCESS_WEBHOOK`,
   `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_USER_DROPPED_WEBHOOK`,
   `REFUND_STATUS_WEBHOOK` and `AUTO_REFUND_STATUS_WEBHOOK`.
4. Use webhook API version **2026-01-01**, matching the API adapter, and verify
   an actual test delivery before enabling even sandbox checkout.
5. Webhooks must reach this raw route before JSON parsing, browser auth and CSRF.
   Authentication requires `x-webhook-signature` and `x-webhook-timestamp`.
   The signature is base64 HMAC-SHA256(timestamp + exact raw request body),
   using the matching API client secret. Modifying JSON breaks authentication.
   Do not rotate that secret with deliveries pending without a reviewed
   rotation procedure that can verify the appropriate prior signing key.

Authenticated old deliveries remain safe: content hashes deduplicate events,
and a captured payment can create only one immutable invoice and service period.
Different formatting/event types still reconcile the same ledger rather than
granting another period. The webhook re-fetches order, payments and refunds from
Cashfree and acknowledges only after successful reconciliation. It ignores
unrelated orders on the merchant account.

## Sandbox checkout gates

All remain disabled until an operator explicitly confirms readiness:

- Matching sandbox credentials and successful read-only connection check.
- Seller GST, policies, invoice/timing obligations and supported domestic tax
  treatment confirmed: `SUBSCRIPTION_SELLER_READY=true`.
- Verified domain and webhook delivery on the isolated sandbox instance.
- Explicit test opt-in: `CASHFREE_SANDBOX_CHECKOUT_ENABLED=true`.
- The checked-in seller tax/policy/invoice readiness gates.

Do not set sandbox checkout flags on the live customer instance. Production
checkout requires matching live credentials, `SUBSCRIPTION_SELLER_READY=true`,
the checked-in seller/tax/policy/document gates, and the separate
`CASHFREE_LIVE_CHECKOUT_ENABLED=true` opt-in. That live flag remains unset in
this task; no live checkout was deployed or enabled.

## Verification and operational behaviour

- The server derives business ownership from Clerk, not browser/customer fields.
  Checkout rejects altered prices, terms and retries with different billing data.
  Mobile number is required for Cashfree; no dummy runtime customer is supplied.
- Persist the purchase intent before creating the Cashfree order. The UUID is
  both the merchant order ID and API idempotency key. Lost responses recover
  the same order; a pre-request timeout retries the same UUID, not a new purchase.
- The browser receives a payment session, never the client secret. Its `_modal`
  checkout result always triggers server verification, including errors/dismissal.
  Session storage retains only the owner-bound purchase/form reference, not the
  payment session. No redirect, client success flag or client payment ID grants Pro.
- Require fresh `SUCCESS`, `is_captured=true`, `order_status=PAID`, correct
  order/business/environment/currency and exact integer paise. Unsafe numeric
  gateway IDs and fractional paise fail explicitly.
- Read refunds before granting/updating access. Only successful refunds count;
  totals remain monotonic. Full refunds remove that purchased period, partial
  refunds preserve it, and immutable invoices/document snapshots remain intact.
- Duplicate/concurrent captures issue one invoice/period in a database
  transaction. Failed events cannot remove an already paid period.
- Monthly/yearly transitions append service periods, clamp calendar dates and
  preserve future unrefunded periods without bridging refunded gaps.
- Cancellation records manual-renewal intent, not a refund/mandate cancellation.
  Paid access lasts through its expiry, and existing documents remain readable/
  printable. A payment already processing can still be captured.
- Expired unpaid gateway orders release checkout for a new explicit purchase.
  Failed/pending orders otherwise reopen the same purchase to avoid double pay.

Automated checks: `test:pro`, `test:plans`, `test:subscription-billing`, the
general API tests, frontend unit tests and workspace typecheck passed after
aligning to the Founding Member (₹149/₹1,499) and Standard renewal (₹199/₹1,999)
pricing tiers. Owner-supplied Cashfree Test screenshots confirm checkout
activation and HTTP 200 for two success webhooks and one user-dropped webhook.
The agent could not independently inspect the signed-in UI. Failure/retry,
duplicate delivery and monthly/yearly transitions remain unverified.

## Live-launch blockers

Keep live charges locked until separately approved and each blocker is addressed.
The code flag is default-off and does not replace this launch review:

- Verified production credentials, domain and actual webhook deliveries.
- One real sandbox end-to-end journey through the signed-in account, including
  failed/retried payment and duplicate notification delivery.
- Reviewed seller tax/policies and statutory invoice/credit-note obligations.
- Provider-issued refunds reconciled with the correct credit-note workflow;
  no unreviewed refund-initiation endpoint is included.
- Billing-ledger/invoice backup-and-restore coverage, an operator reconciliation
  schedule and an exception-handling procedure.
- Narrow GitHub release review that excludes unrelated GST/auth/domain changes.
