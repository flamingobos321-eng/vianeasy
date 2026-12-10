import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetReferralsQueryKey,
  useClaimReferralCode,
  useGetReferrals,
} from "@workspace/api-client-react";
import { Panel, LoadingRows } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { basePath, errMsg, fmtDate } from "@/lib/format";
import { Check, Copy, Gift, Link2 } from "lucide-react";

export default function ReferralSection() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const refQuery = useGetReferrals();
  const claim = useClaimReferralCode();
  const [copiedKey, setCopiedKey] = useState<"code" | "link" | null>(null);
  const [claimCode, setClaimCode] = useState("");
  const [claimError, setClaimError] = useState("");

  if (refQuery.isLoading) {
    return (
      <section className="mx-auto max-w-6xl px-5 pt-6" aria-labelledby="referral-heading">
        <Panel><LoadingRows rows={3} /></Panel>
      </section>
    );
  }
  if (refQuery.isError || !refQuery.data) return null;

  const data = refQuery.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://vianeasy.com";
  const shareUrl = `${origin}${basePath}${data.sharePath}`;

  async function copyText(value: string, kind: "code" | "link") {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      toast({ title: kind === "code" ? "Referral code copied" : "Referral link copied" });
      setTimeout(() => setCopiedKey((curr) => (curr === kind ? null : curr)), 2000);
    } catch {
      toast({ title: "Copy failed", description: "Select and copy the text manually.", variant: "destructive" });
    }
  }

  function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = claimCode.trim();
    if (!cleaned) return;
    setClaimError("");
    claim.mutate(
      { data: { code: cleaned } },
      {
        onSuccess: () => {
          setClaimCode("");
          qc.invalidateQueries({ queryKey: getGetReferralsQueryKey() });
          toast({ title: "Referral code recorded", description: "Your signup is now linked to the referring business." });
        },
        onError: (err) => setClaimError(errMsg(err)),
      },
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-5 pt-6" aria-labelledby="referral-heading" data-testid="section-referrals">
      <div className="mb-3">
        <p className="text-[11px] font-bold uppercase tracking-[.16em] text-primary">Share VianEasy</p>
        <h2 id="referral-heading" className="mt-1 font-display text-2xl font-semibold">Referral programme</h2>
      </div>

      <Panel className="p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
                <Gift className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold text-foreground">Invite another small business</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Share your unique referral code or link. Signups are tracked automatically under your business.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">Your referral code</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold tracking-wide" data-testid="text-referral-code">
                    {data.code}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(data.code, "code")}
                    data-testid="button-copy-referral-code"
                  >
                    {copiedKey === "code" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="text-[11px] font-medium text-muted-foreground">Shareable link</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs text-muted-foreground" data-testid="text-referral-link">
                    {shareUrl}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(shareUrl, "link")}
                    data-testid="button-copy-referral-link"
                  >
                    {copiedKey === "link" ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border px-3 py-2.5">
                <div className="font-mono text-lg font-semibold" data-testid="text-referral-total">{data.stats.totalReferred}</div>
                <div className="text-[11px] text-muted-foreground">Total referred</div>
              </div>
              <div className="rounded-lg border px-3 py-2.5">
                <div className="font-mono text-lg font-semibold">{data.stats.pendingCount}</div>
                <div className="text-[11px] text-muted-foreground">Pending signup</div>
              </div>
              <div className="rounded-lg border px-3 py-2.5">
                <div className="font-mono text-lg font-semibold">{data.stats.qualifiedCount + data.stats.rewardedCount}</div>
                <div className="text-[11px] text-muted-foreground">Qualified</div>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-xl border bg-muted/30 p-4 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">Programme rules</p>
            <ul className="space-y-1.5 leading-relaxed">
              <li>
                • Planned referred-business benefit: <strong className="text-foreground">₹{data.rules.refereeAnnualDiscountInr}</strong> off first annual Pro plan (when paid checkout opens).
              </li>
              <li>
                • Planned referrer benefit: <strong className="text-foreground">₹{data.rules.referrerRenewalCreditInr}</strong> non-cash subscription renewal credit per qualified referral (up to {data.rules.maxCreditsPerBusiness} credits, valid for {data.rules.creditExpiryDays} days).
              </li>
              <li>• Renewal credits are non-transferable and cannot be withdrawn as cash.</li>
              <li>• Self-referrals and duplicate claims for the same business or account are blocked automatically.</li>
            </ul>
            {!data.rules.monetaryCreditsLive && (
              <p className="rounded-md border bg-card px-3 py-2 text-[11px] text-foreground/80">
                <strong>Tracking active · credits not live yet:</strong> Referrals are recorded now, and monetary discounts or renewal credits will only be issued once live paid checkout is enabled.
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 border-t pt-5">
          {data.referredBy ? (
            <p className="text-xs text-muted-foreground" data-testid="text-referred-by">
              Referred using code <strong className="font-mono text-foreground">{data.referredBy.code}</strong> on {fmtDate(data.referredBy.createdAt.slice(0, 10))} ({data.referredBy.status}).
            </p>
          ) : (
            <form onSubmit={handleClaim} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="claim-referral-code" className="text-xs font-medium text-muted-foreground">
                Were you referred by another business?
              </label>
              <div className="flex flex-1 max-w-sm items-center gap-2">
                <Input
                  id="claim-referral-code"
                  value={claimCode}
                  onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. VIAN-ABCD1234)"
                  maxLength={24}
                  className="h-8 font-mono text-xs"
                  data-testid="input-claim-referral-code"
                />
                <Button type="submit" size="sm" variant="outline" disabled={claim.isPending || !claimCode.trim()} data-testid="button-claim-referral-code">
                  {claim.isPending ? "Saving..." : "Apply"}
                </Button>
              </div>
              {claimError && <span className="text-xs text-destructive" role="alert" data-testid="text-claim-referral-error">{claimError}</span>}
            </form>
          )}
        </div>

        {data.referrals.length > 0 && (
          <div className="mt-5 overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                  <th className="px-4 py-2 font-semibold">Referred business</th>
                  <th className="py-2 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Joined</th>
                  <th className="px-4 py-2 text-right font-semibold">Planned credit</th>
                </tr>
              </thead>
              <tbody>
                {data.referrals.map((row) => (
                  <tr key={row.id} className="border-b border-border/70 last:border-0">
                    <td className="px-4 py-2.5 font-medium">{row.referredBusinessName}</td>
                    <td className="py-2.5 capitalize text-xs">{row.status}</td>
                    <td className="num py-2.5 text-xs text-muted-foreground">{fmtDate(row.createdAt.slice(0, 10))}</td>
                    <td className="num px-4 py-2.5 text-right text-xs">
                      {row.plannedCreditInr > 0 ? `₹${row.plannedCreditInr}` : "—"}
                      <span className="ml-1.5 text-muted-foreground">({row.creditIssued ? "Issued" : "Pending checkout"})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </section>
  );
}
