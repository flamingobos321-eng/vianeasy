import { Link } from "wouter";
import { useGetDashboard, useGetActivity, useGetWorkspace } from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState } from "@/components/bits";
import { DashboardView } from "@/components/dashboard-view";
import { TrialStatusBanner, UsageAlertBanner } from "@/components/usage-notifications";
import { FoundingMemberDashboardCard } from "@/components/founding-member-badge";
import { errMsg } from "@/lib/format";
import { Plus } from "lucide-react";

export default function DashboardPage() {
  const dash = useGetDashboard();
  const act = useGetActivity();
  const ws = useGetWorkspace();
  const businessId = ws.data?.business?.id;
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader eyebrow={greet} title={ws.data?.business?.name ?? "Dashboard"}>
        <Link href="/documents/new?kind=quotation" className="inline-flex items-center gap-2 rounded-lg border bg-card px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-muted" data-testid="link-new-quotation"><Plus className="h-4 w-4" />Quotation</Link>
        <Link href="/documents/new?kind=invoice" className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110" data-testid="link-new-invoice-header"><Plus className="h-4 w-4" />Invoice</Link>
      </PageHeader>
      <FoundingMemberDashboardCard className="mb-4" />
      <TrialStatusBanner businessId={businessId} className="mb-4" />
      <UsageAlertBanner businessId={businessId} className="mb-4" />
      {dash.isLoading ? <Panel><LoadingRows rows={6} /></Panel>
        : dash.isError || !dash.data ? <Panel><ErrorState message={errMsg(dash.error)} onRetry={() => dash.refetch()} /></Panel>
        : <DashboardView dash={dash.data} activity={act.data ?? []} />}
    </>
  );
}
