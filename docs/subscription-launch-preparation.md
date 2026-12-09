# Subscription launch preparation

> Current gateway: the owner subsequently selected Cashfree and stated that
> their gateway is approved. This does not verify API access or webhook
> delivery. See [Cashfree integration](cashfree-integration.md); paid checkout
> remains disabled.

## Status: approved commercial policy, invoice delivery implemented; checkout disabled

On 7 December 2026 the owner explicitly confirmed “tax 18%” and “i am okay with
Policy and approved”, requested completion of subscription invoice delivery,
and selected Razorpay. This approves the recommended manual-renewal,
seven-day first-purchase refund policy and support terms below.

Public pages disclose the approved paid-launch terms conditionally, while
remaining truthful that checkout is unavailable. A separate subscription invoice
store and authenticated history/detail/print/Save as PDF UI are implemented.
Cashfree sandbox API authentication has passed a read-only check. Live checkout
and refund initiation remain unavailable; actual webhook delivery and the
rendered checkout flow still require confirmation.
Owner approval is not legal approval or independent GST-registration verification.

## Seller evidence

The supplied GST REG-06 certificate records:

- Legal/trade name: VIAN TECHNOVATIONS LLP.
- GSTIN: 27ABDFV3473G1ZZ; regular registration; Maharashtra, state code 27.
- Certificate issue and validity-from date: 2 December 2026.
- Principal place of business: Gat No. 161, Flat No. A-1103, Vikrant Vasant Adams
  Haveli, Moshi Alandi Road, Dudul Gaon, Pimpri Chinchwad, Pune,
  Maharashtra **412105**.

Only necessary public seller particulars are shared with the application.
Do not publish the source PDF, its annexures, signatures or unrelated identifiers.
No live GST status or digital-signature verification has been performed.

The existing public contact address ends in **413105** and calls the premises
Aksha Ambar. Preserve it as the supplied correspondence address; do not silently
use it as the registered billing address. The GST certificate address is shown
separately. This is not an instruction to change any merchant's business settings
or previously issued document snapshots.

## Owner-confirmed 18% tax and researched SaaS classification

Use the owner-confirmed 18% GST for ordinary taxable domestic SaaS subscriptions.
SAC 998315 is selected from the GST Council explanatory notes, paragraph (ii),
covering leased software applications accessed from a hosted computing environment.
This is a documented implementation classification, not a tax ruling.
Only domestic ordinary supplies are supported; seek professional advice for any
changed facts, exceptions or statutory obligations.

The government's IT/ITES FAQ says IT services attract 18% GST. It also discusses
recipient location for place of supply. This older explanatory FAQ is guidance,
not a product-specific ruling or a substitute for current statutory provisions.

Recommended ordinary domestic handling from the Maharashtra establishment:

- Same-state supply: 9% CGST and 9% SGST.
- Inter-state supply: 18% IGST.
- Capture recipient legal name, billing address, state/code, country and GST
  registration status; for registered recipients capture GSTIN and validate the
  state match. Establish place of supply under the applicable service rule.
- For unregistered online-service recipients, review the current Rule 46 proviso
  and IGST Act rules, including recipient-state/address-on-record requirements.
  Require billing state/address rather than falling back to the supplier state
  or inferring location from an IP address. Recipient billing state is mandatory.
- Do not automatically offer exports, SEZ supplies, reverse charge, exemptions,
  or a zero rate. Those need a separate reviewed treatment.
- SAC 998315 is used for hosted SaaS; the older arithmetic fixture SAC is not
  production classification evidence.

Approved domestic pricing:

| Cadence | Base INR | CGST + SGST (same state) | IGST (inter-state) | Total INR |
| --- | ---: | ---: | ---: | ---: |
| Monthly | 99.00 | 8.91 + 8.91 | 17.82 | 116.82 |
| Yearly, paid upfront | 999.00 | 89.91 + 89.91 | 179.82 | 1,178.82 |

Charge either CGST/SGST **or** IGST, never both. Prices are GST-exclusive.
Monthly and yearly features match; neither is an instalment promise.

Official references consulted:

- [Government IT/ITES GST FAQ, questions 5 and 8](https://gstcouncil.gov.in/sites/default/files/2024-02/sectoral-faq-it-ite.pdf)
- [GST Council explanatory classification notes, SAC 998315(ii), page 54](https://gstcouncil.gov.in/sites/default/files/2024-02/explanatory_notes_01oct19.pdf)
- [Current CBIC Rule 46: tax-invoice particulars](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html)
- [IGST Act, India Code](https://www.indiacode.nic.in/bitstream/123456789/2251/1/A201713.pdf)
  — official Act reference identified; its text could not be retrieved during
  this preparation, so do not treat it as a verified consolidation.

## Owner-approved commercial policy — applies when paid sales open

The approved launch policy is:

1. **Manual renewal only.** No mandates or automatic debits at launch. Each new
   purchase must show the period, tax breakdown, final total and effective terms.
2. **Term ending.** Stopping renewal leaves Pro active through the paid period.
   Afterwards Free limits apply; retain access to existing records. No quota
   reset or deletion should be triggered by cancellation or refund handling.
3. **First-purchase refund.** Allow a request within seven calendar days of the
   first successful purchase for that business, including the first annual
   purchase. Recommend a full refund of the amount charged, with the required
   tax adjustment. Do not make this window depend on customer-document quotas.
4. **After seven days.** No routine prorated refund for unused subscription time
   or a change of mind; mandatory rights remain unaffected.
5. **Payment problems.** Investigate duplicate/incorrect charges and
   paid-but-not-activated access. Refund duplicate or incorrect amounts; for
   activation failure, restore the purchased service or refund where appropriate,
   without limiting mandatory rights or forcing unwanted service instead.
6. **Process.** Request support by email with a non-sensitive payment reference.
   Refund to the original payment method where supported. Do not request full
   card details or authentication codes.
7. **Timing.** Refund to the original method through the original provider. Timing depends
   on method and bank; communicate the applicable estimate, not a guaranteed
   credit date. Check Cashfree's merchant-account documentation and
   verify the Indian account's actual enabled methods before adding numerical
   timelines. No instant refund or fixed support-response deadline is promised.
8. **Access after refund.** For a fully refunded subscription, end that purchased
   entitlement once the provider confirms the refund, while retaining records
   and any separately paid, unrefunded entitlement. Coordinate with payment
   reconciliation; a submitted refund request alone is not confirmation.
9. **Support.** Free: help/email support. Pro: priority email support through
   hello@viantechnovations.com, without a 24/7, response-time, resolution-time
   or uptime SLA promise.

These are approved business choices, not claims that law requires this exact
window or policy. The Cashfree integration must implement them before charges open.

## Subscription tax invoices and receipts — implementation contract

The payment implementation must provide seller-issued subscription tax invoices
and payment receipts appropriate to the approved treatment. A gateway receipt
alone is not assumed to satisfy GST invoice requirements.

- Use a dedicated subscription billing ledger, separate from merchants' customer
  documents, public bearer links, document sequences, usage counters and reports.
- Tie access server-side to the purchasing owner/business; no public unauthenticated
  invoice links or cross-business access. Provide authenticated download/print
  access and an appropriate delivery/retrieval path. Do not count these records
  against either Free or Pro customer-document quotas.
- Allocate an atomic, unique financial-year invoice series of at most 16
  characters, separate from merchant numbering. Never renumber issued invoices.
  Confirm the series, financial-year rollover and issue timing before launch.
- Persist seller identity/address/GSTIN, buyer identity/address/GSTIN if registered,
  place-of-supply state, approved SAC, subscription description and service period,
  invoice number/date, currency, taxable base, each tax rate and amount, total,
  reverse-charge treatment, and required signature/IRN/declaration particulars.
  Assess e-invoice obligations using seller turnover and the current rules;
  do not assume a low subscription price creates an exemption.
- Keep payment references/status separate from invoice status. A payment receipt
  records verified money received; it must not fabricate a successful payment,
  replace a required tax invoice, or be generated from a browser return URL.
  Review advance/receipt-voucher treatment and statutory timing with the adviser.
- Snapshot all particulars and calculation/policy versions at issuance. A later
  price, GST rule, seller/customer address, plan or business change must not
  reprice or rewrite an issued invoice. Preserve merchant/customer snapshots too.
- Make retries and duplicate provider events return the same invoice/receipt
  rather than issuing duplicates. Use transactional storage and event identifiers.
- Refunds must reference the original payment/invoice and create the required
  seller credit/adjustment record after verified provider status. Never edit a
  historical tax invoice to simulate a refund.
- Establish legally appropriate retention, secure access, backups and authorised
  support corrections. Do not promise erasure of statutory billing records on
  account closure.

Implemented: dedicated additive PostgreSQL/MySQL ledger; globally unique seller
invoice sequence per Indian financial year; immutable seller/buyer/tax/payment
snapshots; idempotent captured-payment issuance; owner-scoped list/detail APIs;
Plans billing history and authenticated print/Save as PDF delivery.

`issueCapturedSubscriptionInvoice` is server-only and has no HTTP writer.
It creates a combined tax invoice and payment acknowledgement for a captured INR
payment matching the expected subscription total. It does not activate Pro,
send email, charge or refund money, or consume merchant/customer document quotas.
Delivery is authenticated in-app retrieval, not an unimplemented email promise.
No fabricated sample purchase is exposed in real accounts.

The payment implementation must verify captured status, order/payment ownership,
amount/currency and original purchase metadata before calling the writer with
the saved buyer and service period. Call within the payment reconciliation
transaction/outbox design as appropriate; retrying the same purchase returns the
saved document. Conflicting payment reuse is rejected. Never use a browser return
URL as verification.

Refund/credit-note integration remains part of the separate payment lifecycle.
Do not rewrite a paid invoice or delete it after a refund. The invoice notes that
later refunds/adjustments are recorded separately.

New tables are installed by `db:setup`, also run by post-merge setup. For existing
Hostinger databases apply `hostinger/subscription-billing.sql` before release;
new installations include them in `hostinger/schema.sql`. No migration was run
against production. Assess seller e-invoice/turnover obligations before paid
release; this code is not an IRP integration and represents no digital signature.

## Payment implementation handoff and launch gate

Shared `SUBSCRIPTION_SELLER` contains certificate particulars.
`SUBSCRIPTION_LAUNCH` records approved tax/policy and implemented document delivery;
checkout and payment-provider readiness stay false.
The server's `calculateSubscriptionQuote` is a pure preparation primitive:
it accepts an explicit tax rule with approval references, accepts
only an already-resolved domestic place of supply, and returns integer-paise
components. `SUBSCRIPTION_TAX` configures the owner-confirmed 18% and SAC 998315.
Calculation has no charge side effect. Tests are not independent tax approval.

Before creating a provider order, checkout, subscription or mandate:

1. Resolve and validate buyer billing details and place of supply server-side.
2. Confirm seller status, applicable classification/SAC/rate, statutory invoice
   timing/signature/e-invoice requirements and retention.
3. Preserve the owner-approved policy choices and disclose provider-feasible estimates.
4. Verify the implemented invoice writer from authenticated Cashfree payments and events.
5. Update Terms, Cancellation & Refund Policy, privacy and checkout with the
   actual provider, data shared, renewal/cancellation/refund behaviour and support.
6. Require all readiness conditions, then display the server-calculated base,
   each tax head/rate/amount, currency and final total before explicit purchase
   consent. Bind the accepted quote and policy version to the provider amount;
   changed billing details or price require a refreshed quote and acceptance.
7. Use verified provider events for activation and receipts; implement retries,
   expiry, reconciliation and refunds in the payment implementation.

The guard is not yet wired to a payment route because no such route exists.
Do not treat adding this utility or changing a single flag as payment readiness.

## Verification commands

```sh
pnpm --filter @workspace/api-server exec tsx --test src/lib/subscription-tax.test.ts
pnpm --filter @workspace/api-server run test:subscription-billing
pnpm --filter @workspace/billwise exec tsx --test tests/legal.test.ts
pnpm --filter @workspace/billwise exec tsx --test tests/subscription-invoices.test.ts
pnpm run typecheck
```
