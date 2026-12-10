import { useState } from "react";
import { Link } from "wouter";
import { useGetSubscription } from "@workspace/api-client-react";
import { AlertCircle, AlertTriangle, ArrowRight, CalendarClock, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  dismissNotice,
  evaluateAllUsageNotices,
  evaluateTrialNotice,
  evaluateUsageNotice,
  isNoticeDismissed,
  trialDismissalKey,
  usageDismissalKey,
  type TrialNotice,
  type UsageDocumentKind,
  type UsageNotice,
} from "@/lib/usage-notifications";

const SUBSCRIPTION_QUERY_OPTS = {
  query: {
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  },
} as const;

function formatTrialEnd(endsAt: string): string {
  const date = new Date(endsAt);
  if (Number.isNaN(date.getTime())) return endsAt;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function UsageNoticeCard({
  notice,
  businessId,
  onDismiss,
}: {
  notice: UsageNotice;
  businessId?: string;
  onDismiss: () => void;
}) {
  const toneClasses =
    notice.severity === "limit"
      ? "border-destructive/35 bg-destructive/5"
      : notice.severity === "warning"
        ? "border-[hsl(38_70%_76%)] bg-[hsl(38_85%_96%)]"
        : "border-[hsl(203_50%_82%)] bg-[hsl(203_60%_97%)]";

  const iconClasses =
    notice.severity === "limit"
      ? "bg-destructive/10 text-destructive"
      : notice.severity === "warning"
        ? "bg-[hsl(38_85%_88%)] text-[hsl(28_72%_34%)]"
        : "bg-[hsl(203_70%_90%)] text-primary";

  const Icon =
    notice.severity === "limit"
      ? AlertCircle
      : notice.severity === "warning"
        ? AlertTriangle
        : Sparkles;

  return (
    <div
      role={notice.severity === "limit" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        toneClasses,
      )}
      data-testid={`banner-usage-${notice.kind}`}
      data-severity={notice.severity}
      data-business-id={businessId ?? ""}
    >
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", iconClasses)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="text-sm font-semibold text-foreground">{notice.title}</p>
            <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
              {notice.used} / {notice.limit} {notice.kind === "invoice" ? "invoices" : "quotations"}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">{notice.message}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        <Link
          href="/plans"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
            notice.severity === "limit"
              ? "bg-primary text-primary-foreground hover:brightness-110"
              : "border bg-card text-foreground hover:bg-secondary",
          )}
          data-testid={`link-usage-upgrade-${notice.kind}`}
        >
          {notice.ctaLabel}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {notice.dismissible && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Dismiss ${notice.kind} usage notification`}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
            data-testid={`button-dismiss-usage-${notice.kind}`}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function UsageAlertBanner({
  kind,
  businessId,
  className,
}: {
  kind?: UsageDocumentKind;
  businessId?: string;
  className?: string;
}) {
  const sub = useGetSubscription(SUBSCRIPTION_QUERY_OPTS);
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => new Set());

  if (!sub.data) return null;

  const rawNotices = kind
    ? (() => {
        const single = evaluateUsageNotice(sub.data, kind);
        return single ? [single] : [];
      })()
    : evaluateAllUsageNotices(sub.data);

  const visibleNotices = rawNotices.filter((notice) => {
    if (!notice.dismissible) return true;
    const key = usageDismissalKey({
      businessId,
      period: notice.period,
      kind: notice.kind,
      severity: notice.severity,
    });
    return !dismissedKeys.has(key) && !isNoticeDismissed(key);
  });

  if (visibleNotices.length === 0) return null;

  return (
    <div className={cn("space-y-2.5", className)}>
      {visibleNotices.map((notice) => {
        const key = usageDismissalKey({
          businessId,
          period: notice.period,
          kind: notice.kind,
          severity: notice.severity,
        });
        return (
          <UsageNoticeCard
            key={`${notice.kind}-${notice.severity}-${notice.period}`}
            notice={notice}
            businessId={businessId}
            onDismiss={() => {
              dismissNotice(key);
              setDismissedKeys((prev) => new Set(prev).add(key));
            }}
          />
        );
      })}
    </div>
  );
}

function TrialNoticeCard({
  notice,
  onDismiss,
}: {
  notice: TrialNotice;
  onDismiss: () => void;
}) {
  const isUrgent = notice.stage === "day_7";
  const isReminder = notice.stage === "day_5";

  const toneClasses = isUrgent
    ? "border-[hsl(38_75%_68%)] bg-[hsl(38_92%_95%)]"
    : isReminder
      ? "border-[hsl(38_70%_78%)] bg-[hsl(38_85%_97%)]"
      : "border-[hsl(211_34%_83%)] bg-[hsl(210_50%_97%)]";

  const iconClasses = isUrgent || isReminder
    ? "bg-[hsl(38_85%_88%)] text-[hsl(28_72%_34%)]"
    : "bg-[hsl(211_56%_90%)] text-[hsl(211_67%_35%)]";

  const Icon = isUrgent ? AlertTriangle : CalendarClock;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        toneClasses,
      )}
      data-testid="banner-trial-status"
      data-stage={notice.stage}
    >
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", iconClasses)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="text-sm font-semibold text-foreground">{notice.title}</p>
            <span className="text-xs font-medium text-muted-foreground" data-testid="text-dashboard-trial-expiry">
              Ends {formatTrialEnd(notice.endsAt)}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">{notice.message}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        <Link
          href="/plans"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
            isUrgent
              ? "bg-primary text-primary-foreground hover:brightness-110"
              : "border bg-card text-foreground hover:bg-secondary",
          )}
          data-testid="link-trial-review-plans"
        >
          {notice.ctaLabel}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {notice.dismissible && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss trial notification"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
            data-testid="button-dismiss-trial-notice"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function TrialStatusBanner({
  businessId,
  className,
}: {
  businessId?: string;
  className?: string;
}) {
  const sub = useGetSubscription(SUBSCRIPTION_QUERY_OPTS);
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => new Set());

  if (!sub.data) return null;
  const notice = evaluateTrialNotice(sub.data);
  if (!notice) return null;

  const key = trialDismissalKey({
    businessId,
    endsAt: notice.endsAt,
    stage: notice.stage,
  });
  if (notice.dismissible && (dismissedKeys.has(key) || isNoticeDismissed(key))) {
    return null;
  }

  return (
    <div className={className}>
      <TrialNoticeCard
        notice={notice}
        onDismiss={() => {
          dismissNotice(key);
          setDismissedKeys((prev) => new Set(prev).add(key));
        }}
      />
    </div>
  );
}
