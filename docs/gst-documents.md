# Invoice and quotation details

VianEasy supports ordinary domestic invoices and commercial quotations. Completing
these fields is **not** a certification that a transaction is GST-compliant.
The supplier remains responsible for registration, correct classification and
rates, place-of-supply rules, exemptions and any applicable IRP registration.

## Inputs and calculations

- Lines distinguish goods, services and charges. Goods on a new GST tax invoice
  need a quantity unit/UQC. A charge such as freight is a separate priced line:
  choose its HSN/SAC and tax rate according to the actual supply. The app does not
  decide whether freight is a composite supply.
- A line discount is a percentage between 0 and 100. The gross line amount and
  discount are rounded to paise, then GST is calculated on the discounted value.
  For GST-inclusive prices, the discount applies to that inclusive price before
  extracting taxable value and tax. Printed discounts are already applied, not
  a second deduction.
- New documents store their calculated per-line taxable values and component
  taxes. Screen previews use the same rounding approach, but saved server totals
  are authoritative. Existing documents are never repriced on read.
- Under reverse charge, GST amounts describe the recipient's liability; they are
  **not** collected by the supplier or added to the supplier's payable total.
  Reverse-charge entry requires GST-exclusive prices. Monthly “GST charged”
  excludes this recipient-paid tax, while CSV identifies reverse-charge rows.
- An explicit place of supply controls CGST plus SGST/UTGST versus IGST. Billing
  and delivery states do not silently override it. The supplier must determine
  the correct place of supply for the transaction.

## Conditional checks

GST documents require a correctly formatted supplier GSTIN matching the registered
state and a valid place of supply. GST tax invoices additionally require the
supplier address, and the buyer's address for registered recipients or
unregistered taxable supplies of ₹50,000 or more. Smaller unregistered buyers'
details can still be recorded when requested.

The supplier selects the applicable HSN detail requirement:

- 4 or more digits: normal selection.
- 6 or more digits: for the applicable turnover category.
- Eligible B2C exemption: only for supplies to an unregistered buyer where the
  supplier qualifies. Selecting it is a supplier declaration; the app does not
  retrieve or verify turnover. It cannot be used for registered buyers.

Entered HSN/SAC codes must contain 4, 6 or 8 digits. This is format validation,
not a live classification or GST-registration lookup. Quotations recommend those
details without enforcing all tax-invoice requirements.

Invoice and quotation sequences are separate, consecutive and limited to 16
characters. They continue across financial years, remaining unique within each
year. Rule 46 does not require resetting the sequence every April. Issued numbers
are not changed by this update.

## Printed documents and limitations

The shared screen and print/PDF sheet include saved delivery details, units,
discounts, per-line component rates and tax amounts, total in Indian currency
words, payment/delivery terms and a manual signature area. Typed signatory names
are **not** digital signatures. Signing must be completed separately wherever
required; the app does not determine eligibility for signature exceptions.

Quotations have a validity date and are explicitly marked as not tax invoices or
documents for claiming input tax credit.

VianEasy's Reports page includes a **review-only GST report section** based on
active issued invoices and credit notes saved in the selected month. It presents
Transaction Summary, HSN, Nil, B2CS and Documents Issued sections, following the
simple GST Filing workflow available in Zoho Invoice. Draft invoices are not
included because draft invoices are not supported yet.

The saved Non-Taxable item preference does not distinguish nil-rated from exempt
supplies. The Nil section marks this combined classification for review.
Out-of-scope and incomplete historical records are surfaced separately rather
than silently assigned a GST filing category.

This feature does **not** provide IRP registration, IRNs or signed IRP QR codes,
cryptographic signing, compensation-cess calculations, or export/SEZ workflows.
Applicable e-invoice obligations must be met through an authorised process
before using those invoices.

## Official references consulted

- [CBIC, active CGST Rule 46](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html):
  invoice particulars and conditional recipient/signature requirements.
- [Notification 78/2020 — Central Tax](https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-78-central-tax-english-2020.pdf):
  4/6-digit HSN requirements and the eligible unregistered-recipient exemption.
- [Zoho Invoice GST Filing guide](https://www.zoho.com/in/invoice/help/gst/gst-filing.html):
  Zoho Invoice's GST Filing workflow.

Check current notifications and professional advice for the supplier's specific
circumstances; rules and eligibility can change.
