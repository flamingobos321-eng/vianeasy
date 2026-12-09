# Free and Pro foundation

## Product rules

- Prices are INR, excluding applicable GST: Founding Member Offer (first subscription year) is ₹149 monthly or ₹1,499 upfront yearly (saving ₹289 versus twelve monthly base payments). Subsequent standard renewals are ₹199 monthly or ₹1,999 upfront yearly (saving ₹389). Monthly and annual features match.
- One business, one owner. Existing workspace ownership and records are not removed.
- Free: 10 invoices and 10 quotations per UTC calendar month. Pro: 200 of each.
- Quotas count creation timestamps, not invoice dates. Copies and conversions are new issuances; cancellations do not restore quota. Counts have both a start and end boundary.
- Customer records, edits, manual payments, statements, existing reports/CSV, the customer's logo and bank details remain available. Quota enforcement applies only to new issuance.

## Entitlements are server-owned

Public workspace/document inputs cannot set plan, trial/subscription dates or presentation permissions. Existing bare `plan: "pro"` values do not grant access. No paid activation endpoint, payment-success flow or public plan switch exists.

Only a newly created business workspace receives a server-created `_trial` record with `version: 1`, `startedAt` and `endsAt` exactly seven 24-hour days apart. It starts at workspace creation, not first invoice or later login. No card is required, and existing businesses are not backfilled. Updates preserve the record and repeated creation cannot restart a trial. Access is Pro while start <= now < end. At expiry, Free applies automatically unless a verified paid subscription is active. Active paid access takes precedence over the trial. This is evaluated on each server request; no scheduler, browser timer or database migration is needed.

Trial usage counts towards the existing UTC calendar-month quota. Expiry never resets counters: a business that issued more than 10 invoices in its trial must wait for the next calendar month (or buy Pro once available) to create more invoices on Free. Reads, edits, payments, statements and existing issued presentation remain available.

Future trusted billing code may store `_subscription` within the existing business JSON, with `plan: "pro"`, `status: "active"`, `currentPeriodStart` and `currentPeriodEnd` as valid UTC ISO instants. Access requires start <= now < end. Missing, invalid, future or expired records receive the Free allowance. This is an internal foundation, not an administrator UI or a request to edit production data.

All issuance paths hold the same business row lock before counting quota, creating a document and incrementing numbering. This works with the existing PostgreSQL preview and MySQL Hostinger storage; there is no database migration.

## Document presentation

New documents save a versioned presentation snapshot:

- Free: Standard template and discreet “Created with VianEasy · GST Billing Made Simple” footer link.
- Active Pro: Standard, Classic or Compact, without VianEasy attribution.
- Quotes always retain their quotation disclaimer.
- Edits retain the original presentation, even after plan changes. Legacy documents without a version keep their old template/footer rather than receiving retroactive branding.
- Copies and conversions use current entitlement and Standard; they do not inherit old paid presentation rights.
- Shared and authenticated print/PDF views use the same saved presentation. Statements use current server-derived entitlement without modifying invoices.
- Customer logos, bank details, all items and monetary values remain unchanged across templates.

## Paid launch is not enabled

Cashfree sandbox checkout and the manual-renewal ledger are implemented behind
disabled runtime gates. See [Cashfree integration](cashfree-integration.md)
for configuration, verification, reconciliation and remaining launch blockers.
No live payment path is enabled.

Paid pricing is informational and checkout is clearly marked coming soon. A new workspace's seven-day trial is available without payment. Existing users are not upgraded, and no money is collected or automatically charged. Terms and cancellation disclosures explain the trial and automatic return to Free.

Current cancellation/refund wording describes the no-sales position and distinguishes future subscriptions from customer transactions.

See [subscription launch preparation](subscription-launch-preparation.md) for certificate-derived seller particulars, the owner-confirmed 18% GST, approved manual-renewal/seven-day first-purchase refund policy and subscription invoice delivery. Cashfree replaces the originally selected Razorpay provider. Checkout remains unavailable until account connection, webhook delivery and checkout checks pass.

Before enabling purchases:

1. Select and configure a payment provider.
2. Confirm seller GST registration, tax treatment/rates, place-of-supply rules, tax breakdown and merchant receipt/invoice requirements with the appropriate adviser.
3. Implement verified, idempotent payment events, tenant-bound subscription records, renewals, failed payments, cancellation, refunds and expiry handling. A browser redirect must never grant Pro.
4. Update Terms, cancellation/refund policies and customer disclosures for actual paid operations before enabling checkout.
5. Reconcile provider status and test monthly/yearly purchases, retries, duplicate events and subscription transitions before release.

No automated WhatsApp/SMS, AI, advanced inventory, extra business workspaces or team seats are included in this stage.

## Checks

- `pnpm --filter @workspace/api-server run test:plans`
- `pnpm --filter @workspace/api-server test`
- `pnpm --filter @workspace/billwise exec tsx --test tests/legal.test.ts`
- `pnpm run typecheck`
