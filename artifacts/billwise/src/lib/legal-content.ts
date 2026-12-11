export { SUBSCRIPTION_SELLER } from "@workspace/api-zod/subscription-billing";

export const OPERATOR = "VIAN TECHNOVATIONS LLP";
export const CONTACT_EMAIL = "hello@viantechnovations.com";
export const CONTACT_PHONE = "+91 94239 05540";
export const CONTACT_PHONE_HREF = "tel:+919423905540";
export const CONTACT_ADDRESS = "A-1103, Aksha Ambar, Moshi-Alandi Road, Dudulgaon, Pimpri-Chinchwad, Pune 413105";
// Publication date of this policy edition; never derive it from a visitor's clock.
export const LEGAL_DATE = "7 December 2026";
export const LEGAL_DATE_ISO = "2026-12-07";

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalPageContent = {
  path: string;
  title: string;
  description: string;
  introduction: string;
  sections: LegalSection[];
};

export const legalPages: LegalPageContent[] = [
  {
    path: "/privacy-policy",
    title: "Privacy Policy",
    description: "How VianEasy and VIAN TECHNOVATIONS LLP handle account, business and customer information.",
    introduction: "This policy explains how VIAN TECHNOVATIONS LLP handles information when you visit or use VianEasy, our billing and record-keeping service for Indian small businesses.",
    sections: [
      { heading: "Information we handle", paragraphs: [
        "Account information includes your authentication identifier, name, email address and information made available by the sign-in method you choose. Clerk manages authentication credentials and sessions; VianEasy associates business records with your authenticated account.",
        "Business information includes business names, GSTIN, addresses, state, contact information, uploaded logos, bank account details and UPI identifiers that you enter. Customer information includes names, contact details, GSTIN, addresses and state. Billing records include invoices, quotations, line items, prices, discounts, taxes, delivery details, terms, signatory text, payment entries, notes, balances and activity history.",
        "We also handle information you send in support correspondence. Technical information may include IP addresses, browser and device information, request paths, timestamps, response status and error information handled by our hosting and authentication providers. Application request logs record request identifiers, methods, paths and response status; avoid placing sensitive information in URLs or support messages.",
      ] },
      { heading: "Why we use information", paragraphs: [
        "We use information to authenticate users, maintain business workspaces, create and display documents, calculate totals, record receipts, show balances, produce statements and reports, support printing and available CSV exports, and deliver the sharing functions you initiate.",
        "We also use relevant information to answer requests, diagnose errors, prevent misuse, enforce service limits and terms, maintain service security and meet applicable legal obligations. We do not sell your personal information or use customer billing records for advertising.",
      ] },
      { heading: "Your customer data and responsibilities", paragraphs: [
        "You decide what business and customer information to enter and whom to share it with. You are responsible for having appropriate authority and a lawful basis, providing any required notices and permissions, and entering only information needed for your business purpose. We handle those records to provide the service to you.",
        "Do not enter card credentials, authentication secrets, unnecessary sensitive personal information or information you are not authorised to use. Bank and UPI details entered for display on your documents are not instructions for VianEasy to move money.",
      ] },
      { heading: "Shared documents, logos and WhatsApp", paragraphs: [
        "Each document has a bearer link: anyone who obtains that link can view the shared document without signing in, and can copy, download, print or forward what they see. It can expose business details, logos, bank or UPI information, customer name, GSTIN, address and state, document items and terms, totals, balances and payment amounts, dates and modes. Shared views omit customer contact fields and internal payment notes, but information you type into visible document fields may still be disclosed.",
        "Treat a share link as confidential, check the document before sharing and send it only to intended recipients. Search-engine exclusion is not access control. The app does not currently offer self-service share-link revocation; cancellation is not a privacy or link-revocation tool. Contact us if a link has been disclosed unintentionally.",
        "WhatsApp sharing is user-initiated: opening the link supplies the destination number, if available, and a prepared message containing document information and its link to WhatsApp. You choose whether to send it. WhatsApp handles information under its own terms and privacy policy; VianEasy does not automatically send WhatsApp messages.",
        "Logos are branding assets used on documents and may be visible to document recipients. Previously saved logo versions and business/customer snapshots remain associated with existing documents even after current details change.",
      ] },
      { heading: "Providers, disclosures and processing locations", paragraphs: [
        "The production service uses Hostinger for application hosting and its configured MySQL data storage, Clerk for authentication, and Google Fonts to load web fonts. Production logo storage uses the configured private persistent filesystem on the hosting service. Font requests expose technical request information, such as IP address and browser information, to Google; they do not send your invoice records as font-request content.",
        "Development and preview environments run on Replit and may use PostgreSQL and Replit App Storage for preview data and logos. This does not mean all production records or production logos are stored by Replit. If you enter real information into a preview, the preview's providers process it.",
        "Paid checkout is unavailable. Cashfree is the selected payment provider; account connection and checkout checks must finish before purchases open. When checkout opens, Cashfree will process payment information under its own terms and privacy notice. We will share the billing/contact details, mobile number and order information needed to complete your purchase and retain subscription billing details, payment/order/refund references, amounts, statuses and tax invoices for service, reconciliation and legal record keeping. Do not send card details, payment passwords or authentication codes to VianEasy support. No subscription card information or mandate is currently collected by VianEasy. Bank and UPI information in your own customer documents is separate from VianEasy subscription billing.",
        "Providers process the information needed for their functions and may operate in India or other countries. Their own terms and privacy notices also apply to their services. We may disclose information to service providers supporting operations, to comply with lawful requests or legal obligations, to protect rights and safety, or as part of a business transfer subject to applicable safeguards and notice where required. We do not make your private workspace generally public.",
      ] },
      { heading: "Cookies and similar technologies", paragraphs: [
        "VianEasy and Clerk use functional cookies and session technologies for sign-in, session continuity and essential service operation. Browser or hosting systems may also cache resources or maintain operational preferences. Blocking essential cookies may prevent sign-in or other functions from working.",
        "VianEasy uses Meta Pixel on public pages and sign-up flows to measure campaign effectiveness and completed registrations. It does not send your customer lists, invoice line items or private billing records to Meta. External services you choose to open, including WhatsApp and sign-in providers, have their own technology and privacy practices.",
      ] },
      { heading: "Retention and security", paragraphs: [
        "We retain information for as long as needed to operate your account and service, maintain business records, resolve disputes, prevent abuse and meet applicable legal obligations. Retention depends on the information and purpose, not a single fixed period. Stopping use, signing out, changing business settings or cancelling an invoice does not delete the underlying records.",
        "Copies may remain in document snapshots, logs and available backups until their applicable retention cycle ends. We assess deletion requests against legal requirements and legitimate record-preservation needs; erasure is not guaranteed to be immediate or to remove copies already held by recipients.",
        "We use access restrictions and operational safeguards intended to protect information, but no online service or storage system is completely secure. Keep your sign-in credentials and share links safe. Maintain your own copies of important records using the available print/PDF and report functions; these are not a full account export or a guarantee of recovery.",
      ] },
      { heading: "Requests, choices and concerns", paragraphs: [
        "You can update supported business and customer fields in the app. To ask about access, correction, deletion, withdrawal of permission where applicable, or other rights available under applicable law, email hello@viantechnovations.com. If your information was entered by a business using VianEasy, contact that business as well so it can address its own records and obligations.",
        "We may need to verify your identity and authority before acting and may request only information reasonably necessary to do so. We assess requests under applicable law, explain relevant limitations and do not promise a fixed erasure deadline. Withdrawing permission or requesting deletion may limit our ability to provide the service. There is no self-service account-deletion or full-data-export service at present.",
      ] },
      { heading: "Children and policy changes", paragraphs: [
        "VianEasy is intended for adults acting for businesses, not for children under 18. Do not knowingly submit children's information. Contact us if you believe a child has provided personal information so we can assess appropriate action.",
        "We may update this policy as the service or applicable requirements change. We will publish the revised policy with its updated date and provide additional notice where required by law. Questions and privacy concerns can be sent using the contact details below.",
      ] },
    ],
  },
  {
    path: "/terms-of-service",
    title: "Terms of Service",
    description: "Terms for using VianEasy's free GST billing, quotation and bookkeeping tools.",
    introduction: "These terms govern your use of VianEasy, operated by VIAN TECHNOVATIONS LLP. By using the service, you agree to these terms. If you do not agree, do not use the service.",
    sections: [
      { heading: "Eligibility and account authority", paragraphs: [
        "You must be at least 18 years old and authorised to act for the business whose information you use. If you use VianEasy for an organisation, you confirm your authority to accept these terms for it. Provide accurate account information, protect your sign-in credentials and promptly report suspected unauthorised access.",
        "You are responsible for activity you authorise through your account. Do not share credentials or access another business's records without permission. Clerk provides authentication under its applicable terms.",
      ] },
      { heading: "What the service provides", paragraphs: [
        "VianEasy provides business and customer records, GST invoices and quotations, document copying and conversion, supported cancellation, manual receipt entries, balances, statements, collections views, monthly reports and CSV exports, browser printing/Save as PDF, logos and user-initiated document sharing.",
        "VianEasy is not an accountant, legal adviser, tax adviser, bank or payment processor. It does not file GST returns, submit government filings or register e-invoices with the Invoice Registration Portal (IRP). It does not generate an IRN or government-authorised e-invoice merely by creating a document. A typed signatory name is not a certified digital signature.",
      ] },
      { heading: "Accuracy, compliance and your records", paragraphs: [
        "You are responsible for customer-data permissions and the accuracy and legality of your records, GSTIN, HSN/SAC, tax rates, place of supply, reverse-charge treatment, numbering, mandatory particulars and document issuance or amendment. Automated calculations do not determine the correct tax treatment for your transaction. Review documents and seek qualified professional advice where needed.",
        "You must comply with applicable tax, accounting, privacy and record-retention requirements. Keep independent copies of important records. Available CSV reports and print/PDF functions are limited features, not a complete archive, full account export or statutory filing service.",
      ] },
      { heading: "Free allowance and no platform charges", paragraphs: [
        "The current Free plan allows 10 invoices and 10 quotations per business per calendar month. Copies and cancelled records count towards usage. Limits reset each calendar month; cancellation does not restore the allowance used. Creating a document may be blocked once its monthly limit is reached.",
        "New Free invoices and quotations include a small VianEasy attribution, and current Free customer statements include it as well. Your own business logo and details remain available. Issued documents retain their saved presentation; reaching a usage limit does not remove access to existing records. Paid Pro cannot currently be purchased.",
        "New business workspaces receive a one-time seven-day Pro trial starting at workspace creation, with no card or automatic charge. Existing businesses are not enrolled retroactively. When the trial expires, the business automatically uses Free unless a verified paid Pro subscription is active. Monthly document usage is not reset by trial expiry, and documents created during the trial count towards that month's allowance. Issued documents remain accessible and keep their saved presentation.",
        "No paid subscriptions are currently sold. Paid checkout is unavailable, no automatic recurring charges occur, and recording a customer payment does not purchase a VianEasy plan. There are no VianEasy subscription fees presently refundable. Any future paid offering would require separately disclosed pricing and applicable terms before purchase; these terms do not authorise a future charge.",
      ] },
      { heading: "Customer payments and disputes", paragraphs: [
        "Payment entries are bookkeeping records of money you say you received outside VianEasy, not payments collected, verified, held or transferred by us. Bank and UPI details on your documents belong to the relevant business. You and your customer are responsible for actual transactions, settlement, disputes and any merchant/customer refunds.",
        "VianEasy does not currently implement a refund or credit-note workflow. An invoice with recorded payments cannot be cancelled through the supported cancellation action. See the Cancellation & Refund Policy for the distinction between document cancellation and platform subscriptions.",
      ] },
      { heading: "Pro pricing, renewal and subscription documents", paragraphs: [
        "Standard Pro pricing is ₹199 per month or ₹1,999 paid upfront for a year, per business, plus 18% GST for ordinary domestic Indian subscriptions: ₹234.82 monthly or ₹2,358.82 yearly including GST. Under the introductory Founding Member Offer, first-year Pro pricing is ₹149 per month (₹175.82 including 18% GST) or ₹1,499 paid upfront for a year (₹1,768.82 including 18% GST). Founding Member pricing applies only to the first subscription year. Subsequent renewals will be at the standard price, communicated before renewal. Monthly and yearly plans have the same features. Maharashtra place of supply attracts CGST 9% and SGST 9%; other Indian states attract IGST 18%. Provide accurate billing name, address, state and GSTIN where registered. Overseas, SEZ and other special tax treatments are not offered through this launch setup.",
        "Paid checkout is unavailable. The following paid-service terms apply only when purchases are enabled: each purchase covers the period shown before payment, renewals are manual, and no automatic debit or recurring mandate is authorised. Cashfree is the selected payment provider; account connection and checkout checks must finish before purchases open. Before payment, review the business, billing period, tax components and final total; payment is not authorised by viewing this page.",
        "After a verified captured subscription payment, a seller-issued tax invoice and payment receipt will be available in Plans under Subscription invoices & receipts, with a print/Save as PDF option. These are separate from the invoices you create for your customers, without consuming your document allowance. Existing subscription invoices use their saved billing details and totals rather than later changes to business settings.",
        "Existing issued customer documents retain their saved business, customer and presentation details. A later plan change does not rewrite those snapshots. Support is available through the contact email; we do not promise 24/7 support, a fixed response or resolution deadline, or an uptime service-level agreement.",
      ] },
      { heading: "Acceptable use and sharing", paragraphs: [
        "Do not use the service for fraud, unlawful transactions, impersonation, infringement, harassment or unauthorised disclosure of personal information. Do not upload malicious content, probe other users' accounts, bypass quotas or security restrictions, disrupt availability or attempt unauthorised access.",
        "You control whether to disclose a document link. Anyone holding a bearer link can view and forward the document without authentication, including visible customer, business, bank or UPI information. Cancellation does not revoke a link, and no self-service link-revocation control is currently provided. WhatsApp links prepare a message for you; you decide whether to send it. Do not treat a share action as proof of delivery or acceptance.",
      ] },
      { heading: "Your data and our service", paragraphs: [
        "You retain your rights in the data, documents and logos you submit. You grant us permission to host, store, process, reproduce and display that content only as needed to operate and support the service, carry out your sharing instructions and meet legal obligations. You must have the rights needed to upload and use that material.",
        "VianEasy's software, branding and service materials belong to VIAN TECHNOVATIONS LLP or its licensors. We give you a limited, non-exclusive right to use the service in accordance with these terms; we do not transfer ownership of the software. The Privacy Policy explains information handling.",
      ] },
      { heading: "Availability, changes and ending use", paragraphs: [
        "We may maintain, modify or discontinue features or the service. Interruptions, errors and data loss can occur; we do not guarantee uninterrupted availability, error-free calculations or fitness for every statutory requirement. We will provide notice of material changes where practicable or legally required.",
        "We may restrict, suspend or terminate access where reasonably needed for misuse, security risks, breach of these terms or legal obligations. Where appropriate and lawful, we will provide notice and a reasonable opportunity to resolve an issue; urgent protective action may be immediate.",
        "You may stop using the free service at any time and may contact us with account-closure or data requests. Signing out or stopping use is not automatic account or record deletion. Retention and rights requests are handled as explained in the Privacy Policy; no self-service deletion or full-export feature is promised.",
      ] },
      { heading: "Liability and mandatory rights", paragraphs: [
        "To the extent permitted by applicable law, the service is provided as available without warranties beyond those that cannot lawfully be excluded. You remain responsible for reviewing outputs and for business decisions, filings and transactions based on them.",
        "To the extent permitted by law, we are not liable for indirect or consequential losses, lost profits or business interruption arising from use or inability to use the service. Nothing in these terms excludes or limits liability that cannot legally be excluded or limited, including liability for fraud, or removes mandatory consumer or other statutory rights. No zero-fee liability cap overrides those rights.",
      ] },
      { heading: "Applicable law, changes and contact", paragraphs: [
        "These terms are governed by applicable laws of India, subject to any mandatory laws and rights that apply to you. No exclusive court venue is imposed by these terms. Please contact us first to seek resolution of a concern; this does not prevent you using remedies available under applicable law.",
        "Revised terms will be published with an updated date. We will provide additional notice where required. Continued use after revised terms take effect is subject to those terms, without overriding any legally required consent or mandatory rights. Contact VIAN TECHNOVATIONS LLP using the details below.",
      ] },
    ],
  },
  {
    path: "/cancellation-refund-policy",
    title: "Cancellation & Refund Policy",
    description: "VianEasy is currently free: no paid checkout, recurring subscription charges or platform fees to refund.",
    introduction: "This policy describes the current no-sales position and approved paid-launch terms of VianEasy, operated by VIAN TECHNOVATIONS LLP, and distinguishes platform subscriptions from your own customer transactions.",
    sections: [
      { heading: "No paid subscriptions or recurring charges", paragraphs: [
        "VianEasy currently provides a Free plan with 10 invoices and 10 quotations per business per calendar month. Paid checkout is unavailable. No paid subscriptions are currently sold, and no automatic recurring charges occur.",
        "New business workspaces receive a one-time seven-day Pro trial from workspace creation, without a card. The trial does not auto-renew or charge a fee. Unless paid Pro is active, the business automatically returns to Free after seven days; no cancellation request is required. Existing businesses do not receive this trial retroactively.",
        "There is no paid VianEasy subscription to cancel and no VianEasy subscription fees are presently refundable. You do not need to submit a cancellation request to avoid a future recurring charge. These statements describe the current service, not a waiver of any mandatory legal rights.",
        "Standard Pro prices for ordinary domestic Indian subscriptions are ₹199 monthly plus ₹35.82 GST (₹234.82 total), or ₹1,999 paid upfront yearly plus ₹359.82 GST (₹2,358.82 total). Introductory Founding Member pricing for the first subscription year is ₹149 monthly plus ₹26.82 GST (₹175.82 total), or ₹1,499 paid upfront yearly plus ₹269.82 GST (₹1,768.82 total). Founding Member pricing applies only to the first subscription year. Subsequent renewals will be at the standard price, communicated before renewal. The paid-service rules below have been selected for launch but do not mean checkout is available or that a payment has occurred.",
      ] },
      { heading: "Manual renewals and cancellation after paid launch", paragraphs: [
        "Renewals will be manual: there is no automatic renewal or automatic debit. To stop renewal, do not buy another period; no cancellation fee applies. Unless the purchase is fully refunded, Pro access continues through the purchased period, then returns to Free limits. Existing records remain accessible; only new creation is restricted when the applicable allowance is used.",
        "If a subscription is fully refunded, the entitlement purchased by that payment ends after the refund is confirmed. A refund request alone does not end access, and separately paid, unrefunded periods are not removed. Signing out, cancelling a customer invoice or requesting account closure does not itself request a subscription refund.",
      ] },
      { heading: "Subscription refund eligibility after paid launch", paragraphs: [
        "You may request a full refund, including the GST charged, within seven calendar days of the first successful Pro purchase for your business. This includes a first annual purchase. After that window, there are no routine prorated refunds for unused time or a change of mind, except where required by applicable law. Renewal purchases do not restart the first-purchase window.",
        "Duplicate or incorrect charges and paid-but-not-activated access should be reported for investigation. We will refund duplicate or incorrect amounts where established. For an activation failure we will restore the purchased access or provide an appropriate refund, without overriding mandatory rights. Your statutory rights remain unaffected by this policy.",
        "Email hello@viantechnovations.com with your account/business details and a non-sensitive payment reference. Do not send full card details, bank credentials, passwords or authentication codes. Approved refunds will be returned through the original payment provider (Cashfree for new purchases) to the original payment method where supported. Bank-credit timing depends on the payment method and banking partners; any estimate supplied is not a guaranteed credit date. Contact us if a confirmed refund has not arrived within the estimate given for it.",
      ] },
      { heading: "Stopping use or requesting account closure", paragraphs: [
        "You can stop using VianEasy at any time without a platform cancellation fee. Signing out or discontinuing use does not automatically close your account or delete business and customer records. Send account-closure or personal-information requests to hello@viantechnovations.com.",
        "We may verify your identity and authority. Requests are considered under the Privacy Policy and applicable legal and record-retention obligations. There is no self-service account-deletion service or guaranteed erasure deadline. Save important records using available reports and print/PDF functions before ending use.",
      ] },
      { heading: "Cancelling an invoice or quotation", paragraphs: [
        "Document cancellation changes a supported document's status in your business records; it does not cancel a platform subscription, erase the record, revoke its bearer link or move money. Copies and cancelled documents count towards the monthly allowance and do not restore used quota.",
        "The app blocks cancellation of an invoice with recorded payments and does not currently provide refunds or credit notes. Other restrictions may apply to documents already cancelled or converted. Correct treatment of an issued tax document remains your responsibility; consult your accountant where required.",
      ] },
      { heading: "Refunds between a business and its customer", paragraphs: [
        "VianEasy records manual payment entries for bookkeeping. It does not collect, verify, settle, hold or refund the money described by those entries. A bank or UPI detail displayed on an invoice identifies the issuing business's payment instructions, not a VianEasy checkout.",
        "For a purchase, cancellation, refund or payment dispute with a business that issued a VianEasy document, contact that business directly. The merchant's arrangements and applicable law govern that transaction. VianEasy cannot initiate a merchant refund or reverse a bank or UPI transaction.",
      ] },
      { heading: "Unexpected charges, future changes and help", paragraphs: [
        "If you see a charge you believe came from VianEasy, email hello@viantechnovations.com with a description and non-sensitive reference information so we can investigate. Do not send full card details, bank credentials, passwords or authentication codes. Contact your payment provider promptly about suspected unauthorised transactions.",
        "The paid-launch terms above do not enable payments. Purchases will remain unavailable until the payment flow is ready, and the applicable terms, tax breakdown and final total must be disclosed before any purchase. Updates will be published with a revised date. Your mandatory rights under applicable law remain unaffected.",
      ] },
    ],
  },
  {
    path: "/contact",
    title: "Contact",
    description: "Contact VIAN TECHNOVATIONS LLP, the operator of VianEasy, for support, privacy and service questions.",
    introduction: "VianEasy is operated by VIAN TECHNOVATIONS LLP. Contact us for product support, account questions, privacy requests or concerns about the service.",
    sections: [
      { heading: "Product and account support", paragraphs: [
        "Email hello@viantechnovations.com with a short description of your question, the account email involved and relevant non-sensitive document references. Include an error message or a redacted screenshot if it helps explain the issue. Do not send passwords, authentication codes, full payment credentials or unnecessary customer information.",
        "For VianEasy subscription billing questions, use the same support email and quote the subscription invoice number or a non-sensitive payment reference. Subscription invoices belong to VIAN TECHNOVATIONS LLP and are separate from invoices created by businesses using the app. Checkout is not available yet.",
      ] },
      { heading: "Privacy and legal enquiries", paragraphs: [
        "Use the same email for information-access, correction, deletion or account-closure requests and other legal concerns. Describe the request and your relationship to the account or records. We may need to verify identity and authority before acting. The Privacy Policy explains retention and request handling.",
      ] },
      { heading: "Questions about an invoice you received", paragraphs: [
        "Contact the business named as the seller on the invoice for goods, services, tax corrections, actual payments or refunds. VianEasy supplies billing software; it is not the seller and does not process those customer payments. The current VianEasy plan is free, with 10 invoices and 10 quotations per calendar month; paid checkout is unavailable.",
      ] },
    ],
  },
  {
    path: "/about",
    title: "About VianEasy",
    description: "Learn about VianEasy and VIAN TECHNOVATIONS LLP — practical GST billing, quotation and payment-tracking software for Indian small businesses.",
    introduction: "VianEasy is GST billing and record-keeping software built for Indian small businesses by VIAN TECHNOVATIONS LLP in Pune, Maharashtra.",
    sections: [
      { heading: "Why we built VianEasy", paragraphs: [
        "Small traders, service providers and growing businesses often spend too much time wrestling with spreadsheets or bloated accounting suites just to issue clean GST invoices and track who has paid. VianEasy keeps day-to-day billing fast, readable and accurate.",
        "Save your products, HSN/SAC codes and customers once, then raise Tax Invoices, Bills of Supply, No GST documents, quotations and GST credit notes in under a minute.",
      ] },
      { heading: "What VianEasy focuses on", paragraphs: [
        "VianEasy focuses on practical day-to-day billing: automatic intra-state (CGST + SGST) and inter-state (IGST) tax calculations, partial and full payment receipts, customer statements, collections tracking, printable/PDF documents and monthly GST review CSV exports.",
        "VianEasy is billing and record-keeping software. It does not file GST returns directly, register e-invoices with the Invoice Registration Portal (IRP) or generate e-way bills.",
      ] },
      { heading: "Transparent plans", paragraphs: [
        "Every business can start on the Free plan with up to 10 invoices and 10 quotations per business per calendar month. Newly created business workspaces also receive a one-time 7-day Pro trial with no card required and no automatic billing.",
        "Standard Pro pricing is ₹199/month or ₹1,999/year (+ 18% GST), with a first-year Founding Member Offer at ₹149/month or ₹1,499/year (+ 18% GST) when paid checkout opens.",
      ] },
    ],
  },
];
