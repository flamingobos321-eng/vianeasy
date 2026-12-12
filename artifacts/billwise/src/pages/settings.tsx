import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetWorkspace, useUpdateWorkspace } from "@workspace/api-client-react";
import { BusinessForm } from "@/components/business-form";
import { BusinessLogo } from "@/components/business-logo";
import { BusinessSignature } from "@/components/business-signature";
import { DocumentPreferencesPanel } from "@/components/document-preferences-panel";
import { EmailNotificationsPanel } from "@/components/email-notifications-panel";
import { FoundingMemberRecognitionPanel } from "@/components/founding-member-badge";
import { PageHeader, Panel, LoadingRows, ErrorState } from "@/components/bits";
import { errMsg, fmtDate } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const ws = useGetWorkspace();
  const update = useUpdateWorkspace();
  const [err, setErr] = useState("");
  const b = ws.data?.business;

  return (
    <>
      <PageHeader eyebrow="Settings" title="Business details" />
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <Panel className="p-6">
            {b && <BusinessLogo business={b} />}
            {b && <BusinessSignature business={b} />}
            {ws.isLoading ? <LoadingRows /> : ws.isError || !b ? <ErrorState message={errMsg(ws.error)} onRetry={() => ws.refetch()} /> : (
              <BusinessForm key={b.id} initial={b} submitLabel="Save details" pending={update.isPending} serverError={err}
                onSubmit={(data) => { setErr(""); update.mutate({ data }, {
                  onSuccess: () => { qc.invalidateQueries(); toast({ title: "Business details saved" }); },
                  onError: (e) => setErr(errMsg(e)),
                }); }} />
            )}
          </Panel>
          <DocumentPreferencesPanel />
          <EmailNotificationsPanel />
          <FoundingMemberRecognitionPanel />
        </div>
        <aside className="space-y-3 text-sm text-muted-foreground">
          <p>Business-detail and saved-account changes apply to new or edited documents. Previously issued invoices and quotations retain their saved branding and details.</p>
          {b && <p className="text-xs">Books opened {fmtDate(b.createdAt)}</p>}
        </aside>
      </div>
    </>
  );
}
