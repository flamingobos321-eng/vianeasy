import { useState } from "react";
import { BILLING_PLANS, DOCUMENT_TEMPLATES, PRO_PRICING, PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_TAX } from "@workspace/api-zod/subscription-billing";
import { Check, Clock3, FileText, LockKeyhole, Sparkles } from "lucide-react";
import "./pricing-comparison.css";

type PricingComparisonProps = {
  currentPlan?: "free" | "pro";
  entitlementStatus?: "free" | "active" | "trialing" | "expired";
};

const commonFeatures = [
  "GST invoices and quotations",
  "Your own business logo and bank details",
  "Print or save as PDF",
  "Manual WhatsApp sharing — you choose when to send",
  "Customer statements, reports and CSV export",
];

export default function PricingComparison({ currentPlan, entitlementStatus }: PricingComparisonProps) {
  const [cadence, setCadence] = useState<"monthly" | "yearly">("monthly");
  const price = cadence === "monthly" ? PRO_PRICING.monthly : PRO_PRICING.yearly;
  const taxPaise = Math.round(price * SUBSCRIPTION_TAX.rateBasisPoints / 100);
  const money = (paise: number) => (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const freeTemplate = DOCUMENT_TEMPLATES.find((template) => template.id === BILLING_PLANS.free.templates[0]);

  return (
    <section className="pricing-shell" aria-labelledby="pricing-title" data-testid="section-pricing">
      <div className="pricing-intro">
        <div className="pricing-kicker"><span className="pricing-kicker-mark" /> Clear plans, no surprises</div>
        <div className="pricing-heading-row">
          <div>
            <h2 id="pricing-title">Start free.<br /><span>Grow when you’re ready.</span></h2>
            <p>New businesses start with {PRO_TRIAL_DAYS} days of Pro free when their workspace is created. No card required. Afterwards, switch automatically to Free unless you have paid for Pro.</p>
          </div>
          <div className="pricing-cadence" role="group" aria-label="Pro billing cadence">
            <button type="button" aria-pressed={cadence === "monthly"} onClick={() => setCadence("monthly")} data-testid="button-billing-monthly">Monthly</button>
            <button type="button" aria-pressed={cadence === "yearly"} onClick={() => setCadence("yearly")} data-testid="button-billing-yearly">
              Yearly <span className="cadence-save">Save ₹{PRO_PRICING.annualSaving}</span>
            </button>
          </div>
        </div>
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
          <div className="pricing-price"><span className="price-zero">₹0</span><span className="price-period">/ month</span></div>
          <p className="pricing-price-note">Available without a card. Your fallback after the trial.</p>
          <div className="pricing-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.free.monthlyLimit} invoices</strong> and <strong>{BILLING_PLANS.free.monthlyLimit} quotations</strong> each month</span>
          </div>
          <ul className="pricing-feature-list">
            {commonFeatures.map((feature) => <li key={feature}><Check aria-hidden="true" />{feature}</li>)}
            <li><Check aria-hidden="true" />{freeTemplate?.name ?? "Standard"} document template</li>
            <li><Check aria-hidden="true" />Discreet VianEasy attribution on new documents</li>
            <li><Check aria-hidden="true" />Email help</li>
          </ul>
          {currentPlan === "free" && <div className="current-plan-note" data-testid="status-current-free">Your current plan</div>}
          {currentPlan !== "free" && <div className="plan-availability-copy">Free is ready whenever you are.</div>}
        </article>

        <article className={`pricing-card pricing-pro ${currentPlan === "pro" ? "is-current" : ""}`} data-testid="card-plan-pro">
          <div className="pro-ribbon"><Sparkles aria-hidden="true" /> More room for busy months</div>
          <div className="pricing-card-top">
            <div>
              <div className="pricing-plan-label">For a growing workload</div>
              <h3>Pro</h3>
            </div>
            <span className="plan-status plan-status-coming"><Clock3 aria-hidden="true" />{PRO_TRIAL_DAYS}-day free trial</span>
          </div>
          <div className="pricing-price" aria-live="polite" data-testid="text-pro-price">
            <span className="price-amount">₹{price}</span><span className="price-period">/ {cadence === "monthly" ? "month" : "year"}</span>
          </div>
          <p className="pricing-price-note">
            {cadence === "monthly" ? "Billed monthly when available." : <>₹{PRO_PRICING.yearly} billed upfront yearly · save ₹{PRO_PRICING.annualSaving} (about 16%).</>}
            <span className="tax-note">{PRO_PRICING.taxLabel}</span>
          </p>
          <div className="pricing-limit pro-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.pro.monthlyLimit} invoices</strong> and <strong>{BILLING_PLANS.pro.monthlyLimit} quotations</strong> each month</span>
          </div>
          <ul className="pricing-feature-list">
            {commonFeatures.map((feature) => <li key={feature}><Check aria-hidden="true" />{feature}</li>)}
            <li><Check aria-hidden="true" />{DOCUMENT_TEMPLATES.map((template) => template.name).join(", ")} templates</li>
            <li><Check aria-hidden="true" />VianEasy attribution removed on new documents</li>
            <li><Check aria-hidden="true" />Priority email help</li>
          </ul>
          <div className="coming-soon-note" role="status" data-testid="status-pro-coming-soon">
            <LockKeyhole aria-hidden="true" />
            <span><strong>Paid checkout is coming soon.</strong> New businesses receive one {PRO_TRIAL_DAYS}-day trial automatically. Existing businesses do not receive a new trial. No automatic charges; when the trial ends, unpaid businesses return to Free.</span>
          </div>
          <p className="pricing-price-note" data-testid="text-subscription-total">
            Base ₹{money(price * 100)} + GST 18% ₹{money(taxPaise)} = <strong>Total ₹{money(price * 100 + taxPaise)}</strong>.
            {" "}For Indian domestic purchases: Maharashtra place of supply uses CGST 9% + SGST 9%; other states use IGST 18%.
            {" "}Manual renewal only. First purchase has a 7-day refund window once sales open.
            {" "}Subscription invoices are separate from your customer documents and will not use your invoice allowance.
          </p>
          {currentPlan === "pro" && <div className="current-plan-note" data-testid="status-current-pro">
            {entitlementStatus === "expired" ? "Pro access has expired" : entitlementStatus === "trialing" ? "Your free Pro trial" : entitlementStatus === "active" ? "Your current plan" : "Pro plan"}
          </div>}
        </article>
      </div>

      <div className="pricing-footnote">
        <span>One business · One owner</span>
        <span>Same features on monthly and yearly Pro</span>
        <span>Applicable GST is extra on Pro</span>
      </div>

      <div className="pricing-usage-note">
        <div className="usage-note-mark">i</div>
        <p><strong>Your records stay yours.</strong> Existing invoices and quotations keep their appearance after Pro expires. Free allows {BILLING_PLANS.free.monthlyLimit} of each per calendar month, including documents created during the trial. Trial expiry does not reset usage; only new creation is blocked when the Free allowance is used.</p>
      </div>
    </section>
  );
}
