import { useQueryClient } from "@tanstack/react-query";
import {
  getGetNotificationPreferencesQueryKey,
  useGetNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@workspace/api-client-react";
import { Panel } from "@/components/bits";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/format";

export function EmailNotificationsPanel() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const prefs = useGetNotificationPreferences({
    query: {
      staleTime: 30_000,
    },
  });
  const updatePrefs = useUpdateNotificationPreferences();

  if (prefs.isError) return null;

  const enabled = prefs.data?.trialReminderEmails ?? true;

  return (
    <Panel title="Email notifications" className="p-6" data-testid="panel-email-notifications">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">Pro trial expiry reminders</p>
          <p className="max-w-lg text-xs text-muted-foreground">
            Receive automated email reminders on day 5 and day 7 of your 7-day Pro trial before your workspace returns to Free. You can also unsubscribe from any reminder email.
          </p>
        </div>
        <Switch
          checked={enabled}
          disabled={prefs.isLoading || updatePrefs.isPending}
          onCheckedChange={(checked) => {
            updatePrefs.mutate(
              { data: { trialReminderEmails: checked } },
              {
                onSuccess: () => {
                  qc.invalidateQueries({ queryKey: getGetNotificationPreferencesQueryKey() });
                  toast({
                    title: checked ? "Trial reminder emails enabled" : "Trial reminder emails paused",
                    description: checked
                      ? "We'll send day 5 and day 7 reminders if your workspace is on a Pro trial."
                      : "You will no longer receive automated Pro trial reminder emails.",
                  });
                },
                onError: (error) => {
                  toast({
                    title: "Could not update email preference",
                    description: errMsg(error),
                    variant: "destructive",
                  });
                },
              },
            );
          }}
          data-testid="switch-trial-reminder-emails"
        />
      </div>
    </Panel>
  );
}
