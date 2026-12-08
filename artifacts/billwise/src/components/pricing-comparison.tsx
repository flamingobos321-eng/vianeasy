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
  "GST invoices, quotations and credit notes",
  "Saved products & services catalog with HSN/SAC",
  "Business logo, bank details and UPI ID",
  "Payment tracking and customer balances",
  "Statements, monthly & GST reports with CSV export",
  "Print-ready PDFs and manual WhatsApp sharing",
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
            <h2 id="pricing-title">Start free. <span>Grow when you’re ready.</span></h2>
            <p>New businesses get {PRO_TRIAL_DAYS} days of Pro when their workspace starts. No card required. Then Free unless paid Pro is active.</p>
          </div>
          <div className="pricing-cadence" role="group" aria-label="Pro billing cadence">
            <button type="button" aria-pressed={cadence === "monthly"} onClick={() => setCadence("monthly")} data-testid="button-billing-monthly">Monthly</button>
            <button type="button" aria-pressed={cadence === "yearly"} onClick={() => setCadence("yearly")} data-testid="button-billing-yearly">
              Yearly <span className="cadence-save">Save ₹{PRO_PRICING.annualSaving}</span>
            </button>
          </div>
        </div>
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
          <div className="pricing-price"><span className="price-zero">₹0</span><span className="price-period">/ month</span></div>
          <p className="pricing-price-note">Free after your trial · no card needed</p>
          <div className="pricing-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.free.monthlyLimit} invoices</strong> and <strong>{BILLING_PLANS.free.monthlyLimit} quotations</strong> each month</span>
          </div>
          <ul className="pricing-feature-list">
            <li><Check aria-hidden="true" />{freeTemplate?.name ?? "Standard"} document template</li>
            <li><Check aria-hidden="true" />VianEasy branding on new documents</li>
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
            {cadence === "monthly" ? "Monthly · manual renewal" : <>Yearly · save ₹{PRO_PRICING.annualSaving}</>}
            <span className="tax-note">{PRO_PRICING.taxLabel}</span>
          </p>
          <div className="pricing-limit pro-limit">
            <FileText aria-hidden="true" />
            <span><strong>{BILLING_PLANS.pro.monthlyLimit} invoices</strong> and <strong>{BILLING_PLANS.pro.monthlyLimit} quotations</strong> each month</span>
          </div>
          <ul className="pricing-feature-list">
            <li><Check aria-hidden="true" />{DOCUMENT_TEMPLATES.map((template) => template.name).join(", ")} templates</li>
            <li><Check aria-hidden="true" />No VianEasy branding on new documents</li>
            <li><Check aria-hidden="true" />Priority email help</li>
          </ul>
          <div className="coming-soon-note" role="status" data-testid="status-pro-coming-soon">
            <LockKeyhole aria-hidden="true" />
            <span><strong>Paid checkout is not available yet.</strong> One trial for new businesses only. No automatic charges; unpaid accounts return to Free.</span>
          </div>
          <p className="pricing-price-note" data-testid="text-subscription-total">
            Base ₹{money(price * 100)} + GST 18% ₹{money(taxPaise)} = <strong>Total ₹{money(price * 100 + taxPaise)}</strong>.
            {" "}Final tax split depends on place of supply. Manual renewal only; first purchase has a 7-day refund window when sales open. Subscription invoices are separate from customer documents and will not use your invoice allowance.
          </p>
          {currentPlan === "pro" && <div className="current-plan-note" data-testid="status-current-pro">
            {entitlementStatus === "expired" ? "Pro access has expired" : entitlementStatus === "trialing" ? "Your free Pro trial" : entitlementStatus === "active" ? "Your current plan" : "Pro plan"}
          </div>}
        </article>
      </div>

      <div className="pricing-footnote">
        <span>One business · One owner</span>
        <span>Same Pro features on either billing cadence</span>
        <span>GST extra · no automatic renewal</span>
      </div>

      <div className="pricing-usage-note">
        <div className="usage-note-mark">i</div>
        <p><strong>Your records stay yours.</strong> Existing documents keep their saved appearance after Pro expires. Trial documents count toward Free’s {BILLING_PLANS.free.monthlyLimit}-per-type monthly allowance; expiry does not reset usage.</p>
      </div>
    </section>
  );
}
