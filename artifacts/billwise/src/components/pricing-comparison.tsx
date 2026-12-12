import { useState } from "react";
import { BILLING_PLANS, DOCUMENT_TEMPLATES, PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_TAX } from "@workspace/api-zod/subscription-billing";
import type { FoundingOfferAvailability } from "@workspace/api-client-react";
import { ArrowRight, Check, Clock3, FileText, Sparkles } from "lucide-react";
import { trackMetaSignUpClick } from "@/lib/meta-pixel";
import { cashfreeCheckoutStatusCopy, type CashfreeCheckoutMode } from "@/lib/cashfree-status-copy";
import "./pricing-comparison.css";

type PricingComparisonProps = {
  currentPlan?: "free" | "pro";
  entitlementStatus?: "free" | "active" | "trialing" | "expired";
  foundingAvailability?: FoundingOfferAvailability;
  checkoutStatus?: {
    mode?: CashfreeCheckoutMode;
    checkoutAvailable?: boolean;
    isLoading: boolean;
    isError: boolean;
  };
};

const DISPLAY_PRICING = {
  monthly: {
    founding: 149,
    regular: 199,
    period: "month",
  },
  yearly: {
    founding: 1499,
    regular: 1999,
    period: "year",
  },
  foundingAnnualSaving: 149 * 12 - 1499,
  regularAnnualSaving: 199 * 12 - 1999,
  taxLabel: "+ applicable GST",
} as const;

const FOUNDING_MEMBER_DISCLOSURE =
  "Founding Member pricing applies only to the first subscription year. Subsequent renewals will be at the standard price, communicated before renewal.";

const commonFeatures = [
  "GST invoices, quotations and credit notes",
  "Saved products & services catalog with HSN/SAC",
  "Business logo, bank details and UPI ID",
  "Payment tracking and customer balances",
  "Statements, monthly & GST reports with CSV export",
  "Print-ready PDFs and manual WhatsApp sharing",
];

export default function PricingComparison({ currentPlan, entitlementStatus, foundingAvailability, checkoutStatus }: PricingComparisonProps) {
  const [cadence, setCadence] = useState<"monthly" | "yearly">("monthly");
  const tier = DISPLAY_PRICING[cadence];
  const foundingOpen = foundingAvailability ? foundingAvailability.slotsOpen : true;
  const foundingPrice = tier.founding;
  const regularPrice = tier.regular;
  const activePrice = foundingOpen ? foundingPrice : regularPrice;
  const regularTaxPaise = Math.round(regularPrice * SUBSCRIPTION_TAX.rateBasisPoints / 100);
  const inr = (amount: number) => amount.toLocaleString("en-IN");
  const foundingTaxPaise = Math.round(foundingPrice * SUBSCRIPTION_TAX.rateBasisPoints / 100);
  const money = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const freeTemplate = DOCUMENT_TEMPLATES.find((template) => template.id === BILLING_PLANS.free.templates[0]);
  const isLiveProductionCheckout =
    checkoutStatus?.mode === "production" && checkoutStatus.checkoutAvailable === true;
  const checkoutNotice = isLiveProductionCheckout
    ? null
    : checkoutStatus?.mode && checkoutStatus.checkoutAvailable !== undefined
      ? cashfreeCheckoutStatusCopy(checkoutStatus.mode, checkoutStatus.checkoutAvailable)
      : checkoutStatus?.isError
        ? { title: "Billing status unavailable", message: "Could not load your billing status. Refresh before trying to pay." }
        : checkoutStatus?.isLoading
          ? { title: "Checking billing status", message: "Loading your subscription and checkout options." }
          : checkoutStatus
            ? { title: "Billing status unavailable", message: "Could not load your billing status. Refresh before trying to pay." }
            : null;

  return (
    <section className="pricing-shell" aria-labelledby="pricing-title" data-testid="section-pricing">
      <div className="pricing-intro">
        <div className="pricing-kicker"><span className="pricing-kicker-mark" /> Clear plans, no surprises</div>
        <div className="pricing-heading-row">
          <div>
            <h2 id="pricing-title">Start free. <span>Grow when you’re ready.</span></h2>
            <p>New businesses get {PRO_TRIAL_DAYS} days of Pro when their workspace starts. No card required. Then Free unless paid Pro is active.</p>
          </div>
          <div className="pricing-cadence" role="group" aria-label="Pro billing cadence">
            <button type="button" aria-pressed={cadence === "monthly"} onClick={() => setCadence("monthly")} data-testid="button-billing-monthly">Monthly</button>
            <button type="button" aria-pressed={cadence === "yearly"} onClick={() => setCadence("yearly")} data-testid="button-billing-yearly">
              Annual <span className="cadence-save">Save ₹{inr(foundingOpen ? DISPLAY_PRICING.foundingAnnualSaving : DISPLAY_PRICING.regularAnnualSaving)}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="founding-offer-banner" data-testid="banner-founding-offer">
        <div className="founding-offer-top">
          <span className="founding-offer-badge"><Sparkles aria-hidden="true" /> Founding Member Offer</span>
          <div className="founding-offer-rates">
            <span>
              <strong>Pro Monthly:</strong> ₹{inr(DISPLAY_PRICING.monthly.founding)}/month{" "}
              <s className="founding-offer-strike">₹{inr(DISPLAY_PRICING.monthly.regular)}/month</s>
            </span>
            <span>
              <strong>Pro Annual:</strong> ₹{inr(DISPLAY_PRICING.yearly.founding)}/year{" "}
              <s className="founding-offer-strike">₹{inr(DISPLAY_PRICING.yearly.regular)}/year</s>
            </span>
          </div>
        </div>
        <p className="founding-offer-disclosure" data-testid="text-founding-disclosure">
          {FOUNDING_MEMBER_DISCLOSURE}
          {foundingAvailability && (
            <>
              {" "}
              <strong data-testid="text-founding-slot-availability">
                {foundingAvailability.slotsOpen
                  ? `${inr(foundingAvailability.availableSlots)} of ${inr(foundingAvailability.maxSlots)} Founding Member slots currently open.`
                  : "Founding Member launch slots are currently closed; standard pricing applies to new subscriptions."}
              </strong>
            </>
          )}
        </p>
      </div>

      <div className="pricing-includes" aria-label="Features included in both plans" data-testid="list-shared-plan-features">
        <strong>Every plan includes</strong>
        <ul className="pricing-includes-list">
          {commonFeatures.map((feature) => <li key={feature}><Check aria-hidden="true" />{feature}</li>)}
        </ul>
      </div>

      <div className="pricing-plans">
        <article className={`pricing-card pricing-free ${currentPlan === "free" ? "is-current" : ""}`} data-testid="card-plan-free">
          <div className="pricing-card-top">
            <div>
              <div className="pricing-plan-label">A good place to begin</div>
              <h3>Free</h3>
            </div>
            <span className="plan-status plan-status-available"><span />Available now</span>
          </div>
          <div className="pricing-price"><span className="price-zero">₹0</span><span className="price-period">forever</span></div>
          <p className="pricing-price-note">Always free · no credit card required</p>
          <div className="pricing-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.free.monthlyLimit} invoices</strong> and <strong>{BILLING_PLANS.free.monthlyLimit} quotations</strong> per calendar month</span>
          </div>
          <ul className="pricing-feature-list">
            <li><Check aria-hidden="true" />Essential GST billing features</li>
            <li><Check aria-hidden="true" />{freeTemplate?.name ?? "Standard"} document template</li>
            <li><Check aria-hidden="true" />VianEasy branding on new documents</li>
          </ul>
          {currentPlan === "free" && <div className="current-plan-note" data-testid="status-current-free">Your current plan</div>}
          {!currentPlan && (
            <a
              href={`${import.meta.env?.BASE_URL ?? "/"}sign-up`}
              onClick={() => trackMetaSignUpClick("pricing_free")}
              className="pricing-cta-button"
              data-testid="button-pricing-start-free"
            >
              Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {currentPlan && currentPlan !== "free" && <div className="plan-availability-copy">Free is ready whenever you are.</div>}
        </article>

        <article className={`pricing-card pricing-pro ${currentPlan === "pro" ? "is-current" : ""}`} data-testid="card-plan-pro">
          <div className="pro-ribbon">
            <Sparkles aria-hidden="true" />{" "}
            {foundingOpen ? "Founding Member Offer · First year" : "Standard Pro Pricing"}
          </div>
          <div className="pricing-card-top">
            <div>
              <div className="pricing-plan-label">For a growing workload</div>
              <h3>Pro</h3>
            </div>
            <span className="plan-status plan-status-coming"><Clock3 aria-hidden="true" />{PRO_TRIAL_DAYS}-day free trial</span>
          </div>
          <div className="pricing-price" aria-live="polite" data-testid="text-pro-price">
            <span className="price-amount">₹{inr(activePrice)}</span>
            <span className="price-period">/ {tier.period}</span>
            {foundingOpen && <span className="price-regular">Regular ₹{inr(regularPrice)}/{tier.period}</span>}
          </div>
          <p className="pricing-price-note">
            {foundingOpen
              ? cadence === "monthly"
                ? `Founding price · Regular price ₹${inr(regularPrice)}/month · manual renewal`
                : <>Founding price · Regular price ₹{inr(regularPrice)}/year · save ₹{inr(DISPLAY_PRICING.foundingAnnualSaving)}</>
              : cadence === "monthly"
                ? `Standard price · manual renewal`
                : `Standard annual price · manual renewal`}
            <span className="tax-note">{DISPLAY_PRICING.taxLabel}</span>
          </p>
          <div className="pricing-limit pro-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.pro.monthlyLimit} invoices/month</strong> and <strong>{BILLING_PLANS.pro.monthlyLimit} quotations/month</strong></span>
          </div>
          <ul className="pricing-feature-list">
            <li><Check aria-hidden="true" />{DOCUMENT_TEMPLATES.map((template) => template.name).join(", ")} templates</li>
            <li><Check aria-hidden="true" />Saved product descriptions and custom specifications</li>
            <li><Check aria-hidden="true" />Save and resume invoice or quotation drafts</li>
            <li><Check aria-hidden="true" />UPI QR with the exact outstanding balance</li>
            <li><Check aria-hidden="true" />Financial-year numbering, bank accounts and reusable terms</li>
            <li><Check aria-hidden="true" />Overdue, customer and item reports with CSV exports</li>
            <li><Check aria-hidden="true" />Custom WhatsApp messages you review and send</li>
            <li><Check aria-hidden="true" />Purchase order, vehicle/LR, manual e-way bill references and scanned stamp image</li>
            <li><Check aria-hidden="true" />No VianEasy branding on new documents</li>
            <li><Check aria-hidden="true" />Priority email help</li>
          </ul>
          {!currentPlan && (
            <a
              href={`${import.meta.env?.BASE_URL ?? "/"}sign-up`}
              onClick={() => trackMetaSignUpClick("pricing_pro")}
              className="pricing-cta-button"
              data-testid="button-pricing-start-pro-trial"
            >
              Start {PRO_TRIAL_DAYS}-Day Free Pro Trial <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <div className="coming-soon-note" role="status" data-testid="status-pro-checkout-info">
            <Clock3 aria-hidden="true" />
            <span>
              {checkoutNotice ? (
                <><strong>{checkoutNotice.title}.</strong> {checkoutNotice.message} </>
              ) : !isLiveProductionCheckout ? (
                <>Sign in to see current Pro checkout availability on your Plans page. </>
              ) : null}
              New businesses get one {PRO_TRIAL_DAYS}-day free Pro trial with no card required. Manual renewal only — no automatic charges; expired accounts return to Free.
            </span>
          </div>
          <p className="pricing-price-note" data-testid="text-subscription-total">
            {foundingOpen ? (
              <>
                Founding base ₹{money(foundingPrice * 100)} + GST 18% ₹{money(foundingTaxPaise)} = <strong>Total ₹{money(foundingPrice * 100 + foundingTaxPaise)}</strong>.
                {" "}Standard renewal: ₹{money(regularPrice * 100)} + GST 18% ₹{money(regularTaxPaise)} = ₹{money(regularPrice * 100 + regularTaxPaise)}.
              </>
            ) : (
              <>
                Standard base ₹{money(regularPrice * 100)} + GST 18% ₹{money(regularTaxPaise)} = <strong>Total ₹{money(regularPrice * 100 + regularTaxPaise)}</strong>.
              </>
            )}
            {" "}Final tax split depends on place of supply. Manual renewal only; first purchase has a 7-day refund window. Subscription invoices are separate from customer documents and will not use your invoice allowance.
          </p>
          {currentPlan === "pro" && <div className="current-plan-note" data-testid="status-current-pro">
            {entitlementStatus === "expired" ? "Pro access has expired" : entitlementStatus === "trialing" ? "Your free Pro trial" : entitlementStatus === "active" ? "Your current plan" : "Pro plan"}
          </div>}
        </article>
      </div>

      <div className="pricing-footnote">
        <span>One business · One owner</span>
        <span>Same Pro features on monthly or annual billing</span>
        <span>GST extra · no automatic renewal</span>
      </div>

      <div className="pricing-usage-note">
        <div className="usage-note-mark">i</div>
        <p><strong>Your records stay yours.</strong> Existing documents keep their saved appearance after Pro expires. Trial documents count toward Free’s {BILLING_PLANS.free.monthlyLimit}-per-type monthly allowance; expiry does not reset usage.</p>
      </div>
    </section>
  );
}
