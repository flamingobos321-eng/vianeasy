import { useState } from "react";
import { Redirect, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateWorkspace, useGetWorkspace } from "@workspace/api-client-react";
import { BusinessForm } from "@/components/business-form";
import { Logo, LoadingRows } from "@/components/bits";
import { errMsg } from "@/lib/format";
import { PRO_TRIAL_DAYS } from "@workspace/api-zod/plans";

export default function Onboarding() {
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const ws = useGetWorkspace();
  const create = useCreateWorkspace();
  const [err, setErr] = useState("");

  if (ws.isLoading) return <div className="mx-auto max-w-xl p-10"><div className="mb-6"><Logo /></div><LoadingRows /></div>;
  if (ws.data?.business) return <Redirect to="/dashboard" />;

  return (
    <div className="paper-grain grid min-h-[100dvh] bg-background lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Logo light />
        <div>
          <div className="font-display text-5xl font-semibold leading-tight">Open a fresh ledger.</div>
          <p className="mt-4 max-w-sm text-sidebar-foreground/70">These details print on every invoice. Your registered state decides whether a sale is intra-state or interstate.</p>
        </div>
        <div className="num text-xs text-sidebar-foreground/50">Step 1 of 1 · Business details</div>
      </aside>
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-xl rise">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Business setup</div>
          <h1 className="mb-4 mt-1 font-display text-4xl font-semibold">Tell us about your business</h1>
          <p className="mb-6 text-sm text-muted-foreground" data-testid="text-new-business-trial">
            Creating your workspace starts your one-time {PRO_TRIAL_DAYS}-day Pro trial. No card or automatic charge. Afterwards, your business returns to Free unless paid Pro is active. Your existing documents stay accessible.
          </p>
          <BusinessForm submitLabel="Create my books" pending={create.isPending} serverError={err}
            onSubmit={(data) => create.mutate({ data }, {
              onSuccess: () => { qc.invalidateQueries(); nav("/dashboard"); },
              onError: (e) => setErr(errMsg(e)),
            })} />
        </div>
      </main>
    </div>
  );
}
