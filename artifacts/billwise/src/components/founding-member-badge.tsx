import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  getGetPublicFoundingSupportersQueryKey,
  getGetSubscriptionQueryKey,
  useGetSubscription,
  useUpdateFoundingMemberPreferences,
} from "@workspace/api-client-react";
import { Panel } from "@/components/bits";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Award, Mail, Sparkles } from "lucide-react";

const SUBSCRIPTION_QUERY_OPTS = {
  query: {
    staleTime: 30_000,
  },
} as const;

/** Discreet dashboard recognition card shown only to verified Founding Members. */
export function FoundingMemberDashboardCard({ className }: { className?: string }) {
  const sub = useGetSubscription(SUBSCRIPTION_QUERY_OPTS);
  const founding = sub.data?.foundingMember;
  if (!founding?.isFoundingMember) return null;

  const feedbackHref = `mailto:${founding.priorityFeedbackEmail}?subject=${encodeURIComponent("VianEasy Founding Member Feedback")}`;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-[hsl(203_45%_82%)] bg-[hsl(203_60%_98%)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
      data-testid="card-founding-member-badge"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[hsl(206_88%_19%)] text-white">
          <Award className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground" data-testid="badge-founding-member">
              Founding Member
            </span>
            {founding.earlyAccessEnabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(153_40%_92%)] px-2 py-0.5 text-[11px] font-semibold text-[hsl(157_54%_28%)]">
                <Sparkles className="h-3 w-3" /> Early access active
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Thank you for backing VianEasy early. You have early access to selected upcoming features and a direct priority feedback channel.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:self-center">
        <a
          href={feedbackHref}
          className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
          data-testid="link-founding-priority-feedback"
        >
          <Mail className="h-3.5 w-3.5 text-primary" />
          Priority feedback
        </a>
        <Link
          href="/settings"
          className="text-xs font-medium text-primary hover:underline"
          data-testid="link-founding-recognition-settings"
        >
          Recognition settings
        </Link>
      </div>
    </div>
  );
}

/** Opt-in public supporter recognition toggle in Business Settings (defaults OFF). */
export function FoundingMemberRecognitionPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const sub = useGetSubscription(SUBSCRIPTION_QUERY_OPTS);
  const updatePrefs = useUpdateFoundingMemberPreferences();
  const founding = sub.data?.foundingMember;

  if (!founding?.isFoundingMember) return null;

  const feedbackHref = `mailto:${founding.priorityFeedbackEmail}?subject=${encodeURIComponent("VianEasy Founding Member Feedback")}`;

  return (
    <Panel title="Founding Member benefits" className="p-6" data-testid="panel-founding-recognition">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Public supporter recognition</p>
            <p className="max-w-lg text-xs text-muted-foreground">
              Opt in if you would like your business name listed as an early VianEasy Founding Member supporter. This stays off by default unless you enable it.
            </p>
          </div>
          <Switch
            checked={founding.publicRecognitionOptIn}
            disabled={updatePrefs.isPending}
            onCheckedChange={(checked) => {
              updatePrefs.mutate(
                { data: { publicRecognitionOptIn: checked } },
                {
                  onSuccess: () => {
                    qc.invalidateQueries({ queryKey: getGetSubscriptionQueryKey() });
                    qc.invalidateQueries({ queryKey: getGetPublicFoundingSupportersQueryKey() });
                    toast({
                      title: checked ? "Supporter recognition enabled" : "Supporter recognition disabled",
                      description: checked
                        ? "You opted in to optional public Founding Member recognition."
                        : "Your business will remain private and unlisted.",
                    });
                  },
                  onError: (error) => {
                    toast({ title: "Could not update preference", description: errMsg(error), variant: "destructive" });
                  },
                },
              );
            }}
            data-testid="switch-founding-recognition"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <span>
            Early access: <strong className="text-foreground">{founding.earlyAccessEnabled ? "Enabled" : "Standard"}</strong>
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/founding-supporters"
              className="font-medium text-primary hover:underline"
              data-testid="link-view-founding-supporters"
            >
              View Founding Supporters page
            </Link>
            <a href={feedbackHref} className="font-medium text-primary hover:underline">
              Send priority feedback ({founding.priorityFeedbackEmail})
            </a>
          </div>
        </div>
      </div>
    </Panel>
  );
}
