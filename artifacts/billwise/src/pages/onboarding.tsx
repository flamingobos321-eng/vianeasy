import { useEffect, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { useUser } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateWorkspace, useGetWorkspace } from "@workspace/api-client-react";
import { BusinessForm } from "@/components/business-form";
import { Logo, LoadingRows } from "@/components/bits";
import { Input } from "@/components/ui/input";
import { errMsg } from "@/lib/format";
import { trackMetaCompleteRegistration } from "@/lib/meta-pixel";
import { clearStoredReferralCode, getStoredReferralCode } from "@/lib/referral-storage";
import { PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";

export default function Onboarding() {
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { user } = useUser();
  const ws = useGetWorkspace();
  const create = useCreateWorkspace();
  const [err, setErr] = useState("");
  const [referralCode, setReferralCode] = useState(() => getStoredReferralCode());

  // Fire CompleteRegistration once when a newly verified user reaches onboarding
  // (deduplicated persistently by Clerk user ID).
  useEffect(() => {
    if (!user?.id || !user.createdAt) return;
    const ageMs = Date.now() - new Date(user.createdAt).getTime();
    if (ageMs >= 0 && ageMs <= 15 * 60 * 1000) {
      trackMetaCompleteRegistration(user.id);
    }
  }, [user?.id, user?.createdAt]);

  if (ws.isLoading) return <div className="mx-auto max-w-xl p-10"><div className="mb-6"><Logo /></div><LoadingRows /></div>;
  if (ws.data?.business) return <Redirect to="/dashboard" />;

  return (
    <div className="paper-grain grid min-h-[100dvh] w-full overflow-x-clip bg-background lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Logo light />
        <div>
          <div className="font-display text-5xl font-semibold leading-tight">Open a fresh ledger.</div>
          <p className="mt-4 max-w-sm text-sidebar-foreground/70">These details print on every invoice. Your registered state decides whether a sale is intra-state or interstate.</p>
        </div>
        <div className="num text-xs text-sidebar-foreground/50">Step 1 of 1 · Business details</div>
      </aside>
      <main className="flex min-w-0 w-full items-center justify-center px-4 py-8 sm:px-5 sm:py-10">
        <div className="w-full max-w-xl rise">
          <div className="mb-6 lg:hidden"><Logo /></div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Business setup</div>
          <h1 className="mb-3 mt-1 font-display text-2xl font-semibold sm:mb-4 sm:text-4xl">Tell us about your business</h1>
          <p className="mb-6 text-sm text-muted-foreground" data-testid="text-new-business-trial">
            Creating your workspace starts your one-time {PRO_TRIAL_DAYS}-day Pro trial. No card or automatic charge. Afterwards, your business returns to Free unless paid Pro is active. Your existing documents stay accessible.
          </p>
          <div className="mb-5 rounded-lg border bg-muted/40 p-3.5">
            <label htmlFor="onboarding-referral-code" className="block text-xs font-medium text-foreground">
              Referral code <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="onboarding-referral-code"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="e.g. VIAN-ABCD1234"
              maxLength={24}
              className="mt-1.5 h-9 font-mono text-xs"
              data-testid="input-onboarding-referral-code"
            />
          </div>
          <BusinessForm submitLabel="Create my books" pending={create.isPending} serverError={err}
            onSubmit={(data) => create.mutate(
              { data: { ...data, ...(referralCode.trim() ? { referralCode: referralCode.trim() } : {}) } },
              {
                onSuccess: () => {
                  if (user?.id) trackMetaCompleteRegistration(user.id);
                  clearStoredReferralCode();
                  qc.invalidateQueries();
                  nav("/dashboard");
                },
                onError: (e) => setErr(errMsg(e)),
              },
            )} />
        </div>
      </main>
    </div>
  );
}
