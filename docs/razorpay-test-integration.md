# Razorpay manual-renewal integration

> Archived: the owner selected Cashfree instead. This document records the
> earlier investigation, not current setup instructions. The Razorpay adapter
> has been removed; follow [Cashfree integration](cashfree-integration.md).

## Safety and current release boundary

This release implements **test mode only**. It never reads live Razorpay keys.
Checkout defaults to disabled. No deployment, GitHub push, merchant-setting
change, recurring mandate, real capture or refund is authorised by preparing it.
The user selected Razorpay directly; no Replit payment connector is required.
The saved API credentials have **not yet passed** the read-only provider check:
Razorpay returned HTTP 400. Further error classification identified an
API-operation/access rejection, not a confirmed invalid-key error. All three
secret entries, including the webhook signing secret, are now present; do not
keep replacing credentials without checking the provider's account/API access.
Do not claim the provider connection or webhook delivery is verified.

Test checkout requires all of:

- `RAZORPAY_TEST_KEY_ID` and `RAZORPAY_TEST_KEY_SECRET`: matching test API credentials.
- `RAZORPAY_TEST_WEBHOOK_SECRET`: a distinct webhook signing secret, also set in
  the Razorpay **Test mode** dashboard. It is not the API key secret.
- `SUBSCRIPTION_SELLER_READY=true`: explicit operator confirmation of seller GST,
  invoice series/timing/e-invoice obligations, domestic treatment and policies.
- `RAZORPAY_TEST_CHECKOUT_ENABLED=true`: explicit test-instance opt-in.
- The checked-in tax, policy and invoice-readiness gates.

Both non-secret flags remain unset in this workspace. Do not enable them on
vianeasy.com or use test purchases to grant production customer entitlements.
Test data must use an isolated test database. There is deliberately no live-mode
toggle. A live launch requires its own approval, live-mode implementation and
policy readiness review; test keys being present does not authorise it.

## Gateway setup

1. Enable automatic capture in the Razorpay test account. Authorisation alone
   never activates Pro; there is no server endpoint that captures an authorised
   payment from a browser assertion.
2. Configure a **test** webhook pointing to the public test app URL followed by
   `/api/subscription/webhook`. Use the actual current test URL, not the live
   Hostinger site. Configure `payment.captured`, `payment.failed`, `order.paid`,
   `refund.processed` and `payment.refunded` where available.
3. Save the same signing secret securely on both sides. Deliver a test event
   and inspect provider delivery status. Signing-secret rotation needs delivery
   retries using the appropriate old secret; do not rotate with pending events.
4. Run `pnpm --filter @workspace/api-server pro:check`. This performs a read-only
   `/orders?count=1` request and prints no keys, orders or customer data.
5. Only after credentials, webhook delivery and seller readiness pass, explicitly
   enable the test flag on an isolated instance and complete monthly/yearly
   success/failure browser tests using Razorpay's official test instruments.

## Data model and security

Apply `pnpm --filter @workspace/api-server db:setup` explicitly in development.
For an existing Hostinger MySQL installation, apply `subscription-billing.sql`
followed by `pro-billing.sql` before the narrowly scoped code release. A new
installation uses `schema.sql`. No migration runs at server startup.

`bw_pro_orders` stores the server-priced intent, immutable domestic buyer/tax/
policy snapshot, unique tenant-scoped request key, unique gateway order/payment,
state, verified refund total and fixed service interval. `_subscription.periods`
is an atomic server-owned projection of unrefunded paid periods, not client input.
`bw_pro_events` records signed event IDs, content digests and successful processing.
No card, UPI authentication, full webhook body or gateway response is retained.

Checkout: `/subscription/checkout` derives the sole business from Clerk ownership,
validates policy acceptance and domestic billing details, calculates ₹99/₹999 plus
18% GST on the server, commits an intent, then creates the provider order using
the intent UUID as receipt. Same-state totals are ₹116.82/₹1,178.82 with CGST/SGST;
other supported Indian states use IGST. Unsupported exports/SEZ/RCM are not offered.
Only one unresolved payable order may exist per business. Failed attempts retry
the same order. Lost order-creation responses recover by receipt, never another
blind POST. An unresolved receipt with no provider result requires operator help;
do not delete it or create another payable order without checking the gateway.

Verification: browser callback signatures use the **persisted order ID**. The
server then fetches both order and payment from Razorpay, checking receipt,
ownership, currency, exact paise, capture, timestamps and refunds. Redirects,
browser failure messages, client `plan` fields, authorisations and order creation
grant nothing. The raw webhook endpoint is mounted before JSON, browser CSRF and
Clerk middleware because it uses HMAC instead of session authentication. Invalid
signatures are rejected before parsing. Failed processing returns non-2xx for retry.
Duplicate events and payments cannot allocate another invoice or paid interval.

A business row lock protects the purchase, separate seller invoice sequence,
immutable invoice, and entitlement projection in one database transaction.
No Redis, resident worker, additional server process or Clerk configuration change
is needed. Customer numbering, quotas, documents and saved presentation never change.

## Service periods, cancellation, expiry and refunds

- Manual renewal only: one captured payment buys one calendar month or year.
  Month-end days clamp and leap years are supported. Features match.
- A renewal or monthly/yearly switch appends after the last unrefunded paid
  period, or starts when verified if there is no remaining paid period. It does
  not prorate, reset usage or replace previously purchased time.
- Changing an unpaid order's cadence/details requires resolving the original
  payable order with support first; opening a second payable order is unsafe.
- Stop renewal records cancellation; no automatic debit exists to cancel.
  Already paid access continues, and pending captures can still settle. Cancelling
  is not a refund request or a gateway order-void operation.
- Per-request expiry determines Free/Pro. Reads/prints and issued document
  presentation snapshots survive expiry and cancellation.
- Refunds are approved/initiated by the seller through the Razorpay dashboard
  under the approved seven-day first-purchase policy. The app does not initiate
  refunds. Reconciliation/webhooks only recognise gateway-confirmed refunds.
  Full refunds revoke that purchased interval only; partial refunds retain access.
  Other unrefunded periods survive, including future periods separated by a gap.
- Refund totals never decrease on an out-of-order observation. Issued invoices
  stay immutable; a gateway refund does not rewrite a paid-at-issuance receipt.
  **Statutory credit notes/tax adjustments remain a live-launch blocker**, not
  something this release fabricates. Invoice history and purchase refund totals
  must be read together.

## Reconciliation and operations

Account owners can use **Recheck billing** to recover delayed/missed callbacks.
This checks up to the newest 20 purchases. For older purchases and periodic
full-ledger reconciliation, run:

```
pnpm --filter @workspace/api-server pro:reconcile
# Prepared standalone Hostinger package:
npm run pro:reconcile
```

The standalone build includes the command without needing TypeScript tooling.
It iterates bounded pages in one process, exits nonzero on unresolved purchases,
and continues checking others. Configure a host cron or run on demand. No cron
was installed by this change. Receipt ambiguity, mismatches and duplicate captures
must be investigated; there is no silent activation or invented refund.

Backups must include subscription invoices/sequences, order ledger and event IDs
consistently with businesses. Existing legacy backup tooling does not yet include
these tables; do not enable paid operations until its restore path is verified.

## Verification

```
pnpm --filter @workspace/api-server test:pro
pnpm --filter @workspace/api-server test:plans
pnpm --filter @workspace/api-server test:subscription-billing
pnpm --filter @workspace/api-server test
pnpm --filter @workspace/billwise exec tsx --test tests/legal.test.ts
pnpm run typecheck
```

Automated database tests use an in-memory fake gateway, not mocked persistence.
They cover stable retries and lost responses, capture idempotency/concurrency,
raw signature tampering, duplicate/reordered events, cross-tenant substitutions,
wrong amounts/currencies, authorization-only payments, failed retries, calendar
boundaries, monthly/yearly transitions, cancellation, expiry, partial/full refunds
and rollback when invoice issuance fails. They do not prove real gateway delivery.

Official references:
- https://razorpay.com/docs/payments/server-integration/nodejs/integration-steps/
- https://razorpay.com/docs/webhooks/validate-test/
- https://razorpay.com/docs/api/orders/fetch-all/
- https://razorpay.com/docs/api/orders/fetch-payments/
