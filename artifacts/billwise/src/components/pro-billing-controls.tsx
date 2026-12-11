import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetProBillingQueryKey,
  getGetSubscriptionQueryKey,
  getListSubscriptionInvoicesQueryKey,
  useCancelProRenewal,
  useCreateProCheckout,
  useGetProBilling,
  useReconcileProBilling,
  useVerifyProPayment,
} from "@workspace/api-client-react";
import type { ProCheckout, ProPurchase } from "@workspace/api-client-react";
import { PRO_PRICING } from "@workspace/api-zod/plans";
import { SUBSCRIPTION_TAX } from "@workspace/api-zod/subscription-billing";
import { AlertTriangle, ArrowUpRight, Check, CheckCircle2, Clock3, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { STATES, fmtDate, inr } from "@/lib/format";
import { runCashfreeCheckout, type CashfreeCheckout } from "@/lib/cashfree-checkout";
import { cashfreeCheckoutStatusCopy } from "@/lib/cashfree-status-copy";

type Cadence = "monthly" | "yearly";
type Buyer = { name: string; address: string; stateCode: string; gstin: string };
type CheckoutAttempt = {
  requestKey: string;
  cadence: Cadence;
  buyer: Buyer;
  customerPhone: string;
  policyVersion: string;
  checkout?: Pick<ProCheckout, "purchaseId">;
};

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: CashfreeCheckout;
    };
  }
}

const ATTEMPT_KEY = "vianeasy-cashfree-checkout-attempt";
const DEFAULT_BUYER: Buyer = { name: "", address: "", stateCode: "", gstin: "" };
const statusText: Record<string, string> = {
  free: "Free plan", trialing: "Free trial active", paid: "Pro paid", pending: "Payment pending",
  failed: "Payment not completed", expired: "Pro access expired", cancelled: "Renewal cancelled", refunded: "Payment refunded",
  creating: "Checkout being prepared",
};
const statusTone: Record<string, string> = {
  paid: "border-emerald-200 bg-emerald-50 text-emerald-800",
  trialing: "border-sky-200 bg-sky-50 text-sky-800",
  pending: "border-amber-200 bg-amber-50 text-amber-900",
  failed: "border-rose-200 bg-rose-50 text-rose-800",
  refunded: "border-violet-200 bg-violet-50 text-violet-800",
  expired: "border-stone-200 bg-stone-100 text-stone-700",
  cancelled: "border-stone-200 bg-stone-100 text-stone-700",
  free: "border-[hsl(211_34%_83%)] bg-[hsl(210_50%_97%)] text-[hsl(211_67%_35%)]",
  creating: "border-amber-200 bg-amber-50 text-amber-900",
};

function readAttempt(storageKey: string): CheckoutAttempt | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || !["monthly", "yearly"].includes(saved.cadence) ||
        typeof saved.requestKey !== "string" || typeof saved.policyVersion !== "string" ||
        typeof saved.customerPhone !== "string" ||
        !saved.buyer || !["name", "address", "stateCode", "gstin"].every((field) => typeof saved.buyer[field] === "string")) return null;
    return saved as CheckoutAttempt;
  } catch {
    return null;
  }
}

function money(paise: number) {
  return inr(paise / 100);
}

function PurchaseRow({ purchase }: { purchase: ProPurchase }) {
  const refunded = purchase.refundedPaise > 0;
  const shownStatus = refunded && purchase.status === "paid" ? "refunded" : purchase.status;
  return (
    <li className="grid gap-2 border-t border-border/70 py-3 sm:grid-cols-[1fr_auto] sm:items-center" data-testid={`row-pro-purchase-${purchase.id}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold capitalize">Pro · {purchase.cadence}</p>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusTone[shownStatus] ?? statusTone.pending}`} data-testid={`status-pro-purchase-${purchase.id}`}>
            {statusText[shownStatus] ?? shownStatus}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Placed {fmtDate(purchase.createdAt)}
          {` · ${purchase.provider === "cashfree" ? "Cashfree" : "Razorpay"}${purchase.mode === "sandbox" ? " · test mode" : ""}`}
          {purchase.serviceStart ? ` · Access from ${fmtDate(purchase.serviceStart)}` : ""}
          {purchase.serviceEnd ? ` to ${fmtDate(purchase.serviceEnd)}` : ""}
        </p>
        {purchase.paymentId && <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">Payment reference {purchase.paymentId}</p>}
        {refunded && <p className="mt-1 text-xs text-muted-foreground">Refunded {money(purchase.refundedPaise)} of {money(purchase.totalPaise)}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="font-mono text-sm font-semibold tabular-nums">{money(purchase.totalPaise)}</span>
        <a href="#subscription-invoices-heading" className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-4" data-testid={`link-purchase-invoice-${purchase.id}`}>
          Invoice history <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </li>
  );
}

async function loadCashfree(): Promise<void> {
  if (window.Cashfree) return;
  document.querySelector<HTMLScriptElement>('script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]')?.remove();
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => {
      if (window.Cashfree) resolve();
      else {
        script.remove();
        reject(new Error("Cashfree checkout did not initialize. Retry the same order."));
      }
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Cashfree checkout could not load. Check your connection and retry."));
    };
    document.head.appendChild(script);
  });
}

export default function ProBillingControls() {
  const { userId } = useAuth();
  return userId ? <OwnerBillingControls key={userId} storageKey={`${ATTEMPT_KEY}:${userId}`} /> : null;
}

function OwnerBillingControls({ storageKey }: { storageKey: string }) {
  const queryClient = useQueryClient();
  const billing = useGetProBilling({
    query: { refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 30_000 },
  });
  const createCheckout = useCreateProCheckout();
  const verifyPayment = useVerifyProPayment();
  const reconcile = useReconcileProBilling();
  const cancelRenewal = useCancelProRenewal();
  const [cadence, setCadence] = useState<Cadence>(() => readAttempt(storageKey)?.cadence ?? "monthly");
  const [buyer, setBuyer] = useState<Buyer>(() => readAttempt(storageKey)?.buyer ?? DEFAULT_BUYER);
  const [customerPhone, setCustomerPhone] = useState(() => readAttempt(storageKey)?.customerPhone ?? "");
  const [accepted, setAccepted] = useState(false);
  const [attempt, setAttempt] = useState<CheckoutAttempt | null>(() => readAttempt(storageKey));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [cancelledBusy, setCancelledBusy] = useState(false);
  const [confirmedPurchase, setConfirmedPurchase] = useState<ProPurchase | null>(null);
  const [showRenewalForm, setShowRenewalForm] = useState(false);
  const data = billing.data;
  const showModeBanner = !data || data.mode !== "production" || !data.checkoutAvailable;
  const checkoutNotice = data
    ? cashfreeCheckoutStatusCopy(data.mode, data.checkoutAvailable)
    : billing.isError
      ? {
          title: "Billing status unavailable",
          message: "Could not load your billing status. Refresh before trying to pay.",
        }
      : {
          title: "Checking billing status",
          message: "Loading your subscription and checkout options.",
        };
  const allPurchases = data?.purchases ?? [];
  const purchases = data?.mode === "production"
    ? allPurchases.filter((p) => p.mode === "production")
    : allPurchases;
  const pricingTier = data?.pricingTier ?? "founding";
  const monthlyInr = pricingTier === "standard" ? PRO_PRICING.standardMonthly : PRO_PRICING.monthly;
  const yearlyInr = pricingTier === "standard" ? PRO_PRICING.standardYearly : PRO_PRICING.yearly;
  const basePaise = (cadence === "monthly" ? monthlyInr : yearlyInr) * 100;
  const isSameState = buyer.stateCode === "27";
  const taxPaise = Math.round(basePaise * SUBSCRIPTION_TAX.rateBasisPoints / 10000);
  const totalPaise = basePaise + taxPaise;
  const currentAttemptPurchase = useMemo(
    () => attempt?.checkout ? purchases.find((purchase) => purchase.id === attempt.checkout?.purchaseId) : undefined,
    [attempt, purchases],
  );
  const hasOpenOrder = !!attempt && (!currentAttemptPurchase || ["creating", "pending", "failed"].includes(currentAttemptPurchase.status));
  const hasPaidAccess = purchases.some(
    (p) => p.mode === data?.mode && p.status === "paid" && p.serviceEnd && new Date(p.serviceEnd).getTime() > Date.now(),
  );
  const hasPendingPurchase = data?.status === "pending" || purchases.some((purchase) => purchase.status === "pending" || purchase.status === "creating");

  useEffect(() => {
    if (attempt?.checkout && currentAttemptPurchase && ["paid", "refunded", "expired"].includes(currentAttemptPurchase.status)) {
      sessionStorage.removeItem(storageKey);
      setAttempt(null);
    }
  }, [attempt, currentAttemptPurchase, storageKey]);

  useEffect(() => {
    if (!attempt && data?.resumeInput) {
      const resume = data.resumeInput;
      const restored: CheckoutAttempt = {
        cadence: resume.cadence, policyVersion: resume.policyVersion, requestKey: resume.requestKey,
        customerPhone: resume.customerPhone,
        buyer: { ...resume.buyer, gstin: resume.buyer.gstin ?? "" },
      };
      setCadence(restored.cadence); setBuyer(restored.buyer); setCustomerPhone(restored.customerPhone); setAttempt(restored);
      sessionStorage.setItem(storageKey, JSON.stringify(restored));
    }
  }, [data?.resumeInput, attempt, storageKey]);

  const invalidateBilling = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetProBillingQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListSubscriptionInvoicesQueryKey() }),
    ]);
  };

  const runCheckout = async () => {
    if (!data?.checkoutAvailable || !accepted || !buyer.name.trim() || !buyer.address.trim() || !buyer.stateCode) return;
    if (!/^[6-9]\d{9}$/.test(customerPhone)) { setError("Enter a valid 10-digit Indian mobile number for Cashfree checkout."); return; }
    setError("");
    setNotice("");
    setCheckoutBusy(true);
    let selectedAttempt = attempt;
    try {
      if (selectedAttempt && (selectedAttempt.policyVersion !== data.policyVersion || JSON.stringify(selectedAttempt.buyer) !== JSON.stringify(buyer) || selectedAttempt.cadence !== cadence || selectedAttempt.customerPhone !== customerPhone)) {
        if (hasOpenOrder) {
          throw new Error("A previous checkout is still pending. Reopen that order or wait for it to settle before changing the billing details.");
        }
        selectedAttempt = null;
      }
      if (!selectedAttempt) {
        selectedAttempt = {
          requestKey: crypto.randomUUID(),
          cadence,
          customerPhone,
          buyer: { ...buyer, name: buyer.name.trim(), address: buyer.address.trim(), gstin: buyer.gstin.trim() },
          policyVersion: data.policyVersion,
        };
      }
      setAttempt(selectedAttempt);
      sessionStorage.setItem(storageKey, JSON.stringify(selectedAttempt));
      // Fetch a fresh session for the same durable purchase. Never persist a
      // payment session, success flag or gateway credentials in browser storage.
      const order = await createCheckout.mutateAsync({
          data: {
            cadence: selectedAttempt.cadence,
            customerPhone: selectedAttempt.customerPhone,
            buyer: {
              ...selectedAttempt.buyer,
              gstin: selectedAttempt.buyer.gstin || null,
            },
            requestKey: selectedAttempt.requestKey,
            policyVersion: selectedAttempt.policyVersion,
          },
      });
        selectedAttempt = { ...selectedAttempt, checkout: { purchaseId: order.purchaseId } };
        setAttempt(selectedAttempt);
        sessionStorage.setItem(storageKey, JSON.stringify(selectedAttempt));
      await loadCashfree();
      if (!window.Cashfree) throw new Error("Cashfree checkout is unavailable. Retry the same order.");
      const cashfree = window.Cashfree({ mode: order.mode });
      let refreshedPurchases: ProPurchase[] = [];
      const result = await runCashfreeCheckout(cashfree.checkout.bind(cashfree), order, async (purchaseId) => {
        await verifyPayment.mutateAsync({ data: { purchaseId } });
        await invalidateBilling();
        const refreshed = await billing.refetch();
        refreshedPurchases = refreshed.data?.purchases ?? [];
      });
      const latestOrder = refreshedPurchases.find((p) => p.id === order.purchaseId);
      if (latestOrder?.status === "paid") {
        sessionStorage.removeItem(storageKey);
        setAttempt(null);
        setAccepted(false);
        setConfirmedPurchase(latestOrder);
        setShowRenewalForm(false);
        setNotice("");
      } else if (latestOrder?.status === "pending") {
        setNotice("Payment is being confirmed with Cashfree. Click Recheck status in a few seconds — do not pay again.");
      } else if (result?.error || latestOrder?.status === "failed") {
        setError("The payment could not be completed. If money was deducted, click Recheck status before retrying.");
      } else {
        setNotice("Checkout closed and your payment status has been refreshed.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout could not be started. Retry the same request; no duplicate order will be created.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const reconcileNow = async () => {
    setError("");
    setNotice("");
    setReconciling(true);
    try {
      await reconcile.mutateAsync();
      await invalidateBilling();
      await billing.refetch();
      setNotice("Payment status refreshed. Your purchase history reflects the latest confirmed status.");
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : "Could not refresh billing status."} Please try again shortly.`);
    } finally {
      setReconciling(false);
    }
  };

  const sameModeCaptured = purchases.filter((p) => p.mode === data?.mode && (p.status === "paid" || p.status === "refunded"));
  const autoRefundEligiblePurchase = (() => {
    if (data?.cancelledAt || sameModeCaptured.length !== 1) return null;
    const first = sameModeCaptured[0];
    if (first.status !== "paid" || first.refundedPaise > 0 || first.provider !== "cashfree") return null;
    const placedMs = Date.parse(first.createdAt);
    if (!Number.isFinite(placedMs)) return null;
    return Date.now() - placedMs <= 7 * 24 * 60 * 60 * 1000 ? first : null;
  })();

  const cancel = async () => {
    const confirmMsg = autoRefundEligiblePurchase
      ? `Cancel Pro and automatically request a full refund of ${money(autoRefundEligiblePurchase.totalPaise)} via Cashfree? Your workspace will return to Free once the refund confirms, while all existing records remain safe.`
      : "Stop manual renewal? Paid access remains until its service end date. This does not refund purchases or stop a payment already processing.";
    if (!window.confirm(confirmMsg)) return;
    setError("");
    setNotice("");
    setCancelledBusy(true);
    try {
      await cancelRenewal.mutateAsync();
      await invalidateBilling();
      const refreshed = await billing.refetch();
      const updated = autoRefundEligiblePurchase
        ? refreshed.data?.purchases.find((p) => p.id === autoRefundEligiblePurchase.id)
        : null;
      if (autoRefundEligiblePurchase) {
        setConfirmedPurchase(null);
        setNotice(
          updated?.status === "refunded"
            ? `Subscription cancelled and full refund of ${money(autoRefundEligiblePurchase.totalPaise)} confirmed via Cashfree. Your workspace is now on Free and all existing records remain safe.`
            : `Subscription cancelled and full refund of ${money(autoRefundEligiblePurchase.totalPaise)} initiated via Cashfree. Bank credit timing depends on your payment method; click Recheck status to see final confirmation.`,
        );
      } else {
        setNotice("Manual renewal cancelled. Paid access stays available until the end of the current paid period.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Renewal could not be cancelled. Recheck billing status.");
    } finally {
      setCancelledBusy(false);
    }
  };

  const status = data?.status ?? "free";
  const activePendingAttempt = hasOpenOrder && !!attempt?.checkout;
  const canStart = !!data?.checkoutAvailable && !hasPendingPurchase && !activePendingAttempt;
  const canRetry = !!data?.checkoutAvailable && !!attempt && (!attempt.checkout || hasOpenOrder);

  return (
    <section className="mx-auto max-w-6xl px-0 pt-7 sm:px-2" aria-labelledby="pro-billing-heading" data-testid="section-pro-billing">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-primary">Purchase & account controls</p>
          <h2 id="pro-billing-heading" className="mt-1 font-display text-2xl font-semibold">Pro billing</h2>
        </div>
        <button type="button" onClick={reconcileNow} disabled={reconciling || reconcile.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-60" data-testid="button-recheck-pro">
          <RefreshCw className={`h-4 w-4 ${reconciling ? "animate-spin" : ""}`} aria-hidden="true" /> Recheck status
        </button>
      </div>

      {showModeBanner && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center" role="status" data-testid="notice-test-mode">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-200/70"><AlertTriangle className="h-5 w-5" aria-hidden="true" /></span>
          <div><p className="text-sm font-bold tracking-wide">{checkoutNotice.title}</p><p className="text-xs leading-relaxed">{checkoutNotice.message}</p></div>
        </div>
      )}

      {billing.isLoading ? (
        <div className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:grid-cols-2" aria-label="Loading Pro billing">
          <div className="h-5 w-40 animate-pulse rounded bg-secondary" /><div className="h-5 w-28 animate-pulse rounded bg-secondary" />
          <div className="h-20 animate-pulse rounded-lg bg-secondary sm:col-span-2" />
        </div>
      ) : billing.isError || !data ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">
          <p className="font-semibold">Billing status is unavailable.</p><p className="mt-1">{billing.error instanceof Error ? billing.error.message : "Retry to load your purchase history."}</p>
          <button type="button" onClick={() => billing.refetch()} className="mt-3 rounded-md border border-rose-300 px-3 py-1.5 font-semibold" data-testid="button-retry-pro-status">Retry status</button>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[.9fr_1.1fr]">
          <div className="space-y-4">
            <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Account status</p><p className="mt-1 text-lg font-semibold" data-testid="status-pro-billing">{statusText[status] ?? status}</p></div>
                <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusTone[status] ?? statusTone.free}`}>{status.toUpperCase()}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {autoRefundEligiblePurchase ? `Within your 7-day first-purchase refund window: cancelling now automatically initiates a full refund of ${money(autoRefundEligiblePurchase.totalPaise)} via Cashfree.` :
                  status === "paid" || status === "cancelled" ? "Your paid Pro access remains active through its end date. Cancelling manual renewal does not refund completed purchases." :
                    status === "pending" ? "A payment is still being confirmed. Use Recheck status above or reopen the same order rather than starting a new one." :
                      status === "failed" ? "Your last payment did not complete. Use Recheck status above if you already paid, or try again on the right." :
                        status === "refunded" ? "Your payment was refunded via Cashfree. All existing business records remain safe, and you can upgrade to Pro again anytime on the right." :
                          "Manual renewal only — no auto-debit. Pro activates immediately once your payment is confirmed."}
              </p>
              {data.cancelledAt && status === "cancelled" && <p className="mt-2 text-xs text-muted-foreground">Renewal cancelled {fmtDate(data.cancelledAt)}.</p>}
              {hasPaidAccess && !data.cancelledAt && (
                <button type="button" onClick={cancel} disabled={cancelledBusy || cancelRenewal.isPending} className="mt-4 min-h-10 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-60" data-testid="button-cancel-pro-renewal">
                  {cancelledBusy ? (autoRefundEligiblePurchase ? "Cancelling & initiating refund…" : "Cancelling…") : autoRefundEligiblePurchase ? "Cancel & request full refund" : "Cancel manual renewal"}
                </button>
              )}
              {status === "pending" && <button type="button" onClick={reconcileNow} disabled={reconciling} className="mt-4 min-h-10 rounded-lg border border-amber-300 px-3 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60" data-testid="button-resolve-pending">Resolve pending payment</button>}
            </article>

            <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="mb-2 flex items-center justify-between gap-3">
                <div><h3 className="font-semibold">Purchase history</h3><p className="mt-1 text-xs text-muted-foreground">Completed and recent Pro subscription payments.</p></div>
                <span className="text-xs text-muted-foreground">{purchases.length} {purchases.length === 1 ? "purchase" : "purchases"}</span>
              </div>
              {!purchases.length ? (
                <div className="grid min-h-24 place-items-center rounded-lg border border-dashed border-border bg-secondary/25 p-4 text-center">
                  <div><span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-secondary text-primary"><Check className="h-4 w-4" aria-hidden="true" /></span><p className="mt-2 text-sm font-medium">No Pro purchases yet</p><p className="mt-1 text-xs text-muted-foreground">Completed and pending subscription orders will appear here.</p></div>
                </div>
              ) : (
                <ul className="mt-2" data-testid="list-pro-purchases">{purchases.map((purchase) => <PurchaseRow key={purchase.id} purchase={purchase} />)}</ul>
              )}
              {hasPaidAccess && <p className="mt-3 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900"><Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />Your existing records remain available. If renewal is cancelled, Pro features continue until the current paid period ends.</p>}
            </article>
          </div>

          <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
            {confirmedPurchase && !showRenewalForm ? (
              <div className="space-y-4" role="status" data-testid="card-pro-payment-confirmed">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-bold">Payment confirmed — VianEasy Pro is active</h3>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                      Your <strong>Pro · {confirmedPurchase.cadence === "yearly" ? "Yearly" : "Monthly"}</strong> payment of{" "}
                      <strong className="font-mono">{money(confirmedPurchase.totalPaise)}</strong> has been verified. No further payment is needed.
                    </p>
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-[hsl(210_50%_98%)] p-3 text-xs space-y-1.5">
                  {confirmedPurchase.serviceStart && confirmedPurchase.serviceEnd && (
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Active Pro period</span>
                      <span className="font-medium">{fmtDate(confirmedPurchase.serviceStart)} to {fmtDate(confirmedPurchase.serviceEnd)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Amount paid (incl. GST)</span>
                    <span className="font-mono font-semibold">{money(confirmedPurchase.totalPaise)}</span>
                  </div>
                  {confirmedPurchase.paymentId && (
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Payment reference</span>
                      <span className="font-mono">{confirmedPurchase.paymentId}</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/"
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
                    data-testid="button-pro-confirmed-dashboard"
                  >
                    Go to Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={() => document.getElementById("subscription-invoices-heading")?.scrollIntoView({ behavior: "smooth" })}
                    className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-semibold hover:bg-secondary"
                    data-testid="button-pro-confirmed-receipt"
                  >
                    View subscription receipt
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRenewalForm(true)}
                  className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  Need to extend or buy another Pro period?
                </button>
              </div>
            ) : (
            <>
              <div className="mb-4 flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><CreditCard className="h-4 w-4" aria-hidden="true" /></span>
                <div><h3 className="font-semibold">{hasPaidAccess ? "Extend or renew Pro" : "Upgrade to Pro"}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">One business · One owner · Same features on both terms. Manual renewal only; choosing a term today never turns on auto-debit.</p></div>
              </div>
              <div className="mb-4 grid grid-cols-2 gap-2" role="group" aria-label="Choose Pro term">
                {(["monthly", "yearly"] as const).map((term) => (
                  <button type="button" key={term} aria-pressed={cadence === term} onClick={() => setCadence(term)} disabled={hasOpenOrder} className={`rounded-lg border p-3 text-left transition-colors ${cadence === term ? "border-primary bg-secondary/70 ring-1 ring-primary/20" : "border-border hover:bg-secondary/40"} disabled:cursor-not-allowed disabled:opacity-60`} data-testid={`button-pro-cadence-${term}`}>
                    <span className="block text-sm font-bold capitalize">{term}</span><span className="mt-1 block font-mono text-sm">{term === "monthly" ? `₹${monthlyInr.toLocaleString("en-IN")} / month` : `₹${yearlyInr.toLocaleString("en-IN")} / year`}</span>
                  </button>
                ))}
              </div>
              <div className="rounded-lg border border-border/80 bg-[hsl(210_50%_98%)] p-3 text-sm">
                <p className="font-semibold">Price breakdown · {cadence === "monthly" ? "monthly" : "yearly, upfront"} · {pricingTier === "standard" ? "Standard renewal" : "Founding Member Offer (first year)"}</p>
                <div className="mt-2 space-y-1 text-xs">
                  <div className="flex justify-between gap-3"><span>Pro subscription</span><span className="font-mono">{money(basePaise)}</span></div>
                  <div className="flex justify-between gap-3"><span>GST · 18%</span><span className="font-mono">{money(taxPaise)}</span></div>
                  {buyer.stateCode && (isSameState ? <>
                    <div className="flex justify-between gap-3 text-muted-foreground"><span>CGST · 9%</span><span className="font-mono">{money(taxPaise / 2)}</span></div>
                    <div className="flex justify-between gap-3 text-muted-foreground"><span>SGST · 9%</span><span className="font-mono">{money(taxPaise / 2)}</span></div>
                  </> : <div className="flex justify-between gap-3 text-muted-foreground"><span>IGST · 18%</span><span className="font-mono">{money(taxPaise)}</span></div>)}
                  <div className="mt-2 flex justify-between gap-3 border-t border-border pt-2 font-bold"><span>Total payable</span><span className="font-mono">{money(totalPaise)}</span></div>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">Domestic India only. Maharashtra place of supply: CGST + SGST; other states: IGST. Export, SEZ and reverse-charge purchases are not supported.</p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold">Billing party name
                  <input value={buyer.name} onChange={(event) => setBuyer({ ...buyer, name: event.target.value })} disabled={hasOpenOrder} maxLength={191} autoComplete="organization" className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" placeholder="Business or owner name" data-testid="input-pro-buyer-name" />
                </label>
                <label className="grid gap-1 text-xs font-semibold">State / place of supply
                  <select value={buyer.stateCode} onChange={(event) => setBuyer({ ...buyer, stateCode: event.target.value })} disabled={hasOpenOrder} className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" data-testid="select-pro-state">
                    <option value="">Select an Indian state</option>{STATES.filter(([code]) => code !== "97").map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Mobile number for Cashfree
                  <input type="tel" inputMode="tel" autoComplete="tel-national" maxLength={10} value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value.replace(/\D/g, ""))}
                    disabled={hasOpenOrder} placeholder="10-digit Indian mobile number"
                    className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal disabled:opacity-60"
                    data-testid="input-pro-mobile" />
                </label>
                <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Billing address
                  <textarea value={buyer.address} onChange={(event) => setBuyer({ ...buyer, address: event.target.value })} disabled={hasOpenOrder} maxLength={2000} rows={2} autoComplete="street-address" className="resize-y rounded-md border border-input bg-background px-3 py-2 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" placeholder="Domestic Indian billing address" data-testid="input-pro-billing-address" />
                </label>
                <label className="grid gap-1 text-xs font-semibold sm:col-span-2">GSTIN <span className="font-normal text-muted-foreground">Optional</span>
                  <input value={buyer.gstin} onChange={(event) => setBuyer({ ...buyer, gstin: event.target.value.toUpperCase() })} disabled={hasOpenOrder} maxLength={15} autoComplete="off" className="h-10 rounded-md border border-input bg-background px-3 font-mono text-sm font-normal uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" placeholder="15-character GSTIN, if registered" data-testid="input-pro-gstin" />
                </label>
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[hsl(211_67%_35%)]" data-testid="checkbox-pro-terms" />
                <span>I confirm this is a domestic India purchase and accept the Pro subscription terms and refund policy, version <strong className="text-foreground">{data.policyVersion}</strong>. The renewal is manual, there is no automatic debit, and switching plans takes effect at the next paid period without prorating. Refund requests follow this policy.</span>
              </label>
              {!data.checkoutAvailable && <p className="mt-3 rounded-lg border border-border bg-secondary/50 p-3 text-xs leading-relaxed" role="status" data-testid="text-checkout-disabled">
                <strong>Checkout unavailable.</strong> {data.disabledReason || "Paid Pro checkout is currently unavailable."} Pricing is shown for reference only; no purchase can be started.
              </p>}
              {error && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-900" role="alert" data-testid="error-pro-checkout">{error}</div>}
              {notice && <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900" role="status" data-testid="notice-pro-billing">{notice}</div>}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <button type="button" onClick={runCheckout} disabled={!data.checkoutAvailable || !accepted || !buyer.name.trim() || !buyer.address.trim() || !buyer.stateCode || checkoutBusy || createCheckout.isPending || (!canStart && !canRetry)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45" data-testid="button-buy-pro">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {checkoutBusy || createCheckout.isPending ? "Preparing secure checkout…" : canRetry ? "Retry payment" : data.mode === "production" ? (hasPaidAccess ? "Extend / renew Pro" : "Continue to secure payment") : "Continue to test checkout"}
                </button>
                <span className="text-center text-[11px] text-muted-foreground sm:max-w-44 sm:text-left">
                  {hasPaidAccess ? "Switch at next paid period; no prorating." : "Existing business records remain safe."}
                </span>
              </div>
              {(hasPendingPurchase || activePendingAttempt) && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-900" role="status" data-testid="text-pending-order"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />A previous order may still settle. Reopen that same order or recheck status before making another purchase.</p>}
              {attempt && !data.resumeInput && !hasPendingPurchase && (
                <button type="button" className="mt-3 text-xs font-semibold underline" onClick={() => {
                  if (!window.confirm("Clear the saved checkout form? Check purchase history first. Continuing afterwards starts a new purchase.")) return;
                  sessionStorage.removeItem(storageKey); setAttempt(null); setAccepted(false);
                }}>Clear saved checkout form</button>
              )}
            </>
            )}
            </article>
        </div>
      )}
    </section>
  );
}
