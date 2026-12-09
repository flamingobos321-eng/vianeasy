import { Link } from "wouter";
import { useGetSubscription } from "@workspace/api-client-react";
import { DOCUMENT_TEMPLATES, type DocumentTemplate } from "@workspace/api-zod/plans";

export function DocumentTemplatePicker({ value, onChange, locked }: {
  value: DocumentTemplate; onChange: (value: DocumentTemplate) => void; locked: boolean;
}) {
  const subscription = useGetSubscription({ query: {
    enabled: !locked, refetchOnMount: "always", refetchOnWindowFocus: "always", refetchInterval: 60_000,
  } });
  const pro = subscription.data?.plan === "pro";
  return <div className="mb-5 rounded-lg border bg-card px-4 py-3">
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor="document-template" className="text-sm font-semibold">Document template</label>
      <select id="document-template" data-testid="select-document-template" value={value} disabled={locked}
        onChange={(event) => onChange(event.target.value as DocumentTemplate)}
        className="min-h-10 rounded-md border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {DOCUMENT_TEMPLATES.map((template) => <option key={template.id} value={template.id}
          disabled={!locked && template.id !== "standard" && !pro}>
          {template.name}{template.id !== "standard" ? " · Pro" : ""}
        </option>)}
      </select>
      <p className="text-xs text-muted-foreground">
        {locked ? "Issued documents retain their original template and attribution." : pro
          ? "Standard, Classic and Compact are included in Pro."
          : <>Standard is included in Free. <Link href="/plans" className="underline underline-offset-2">View Pro plans and trial details</Link>. Paid Pro is available on the Plans page.</>}
      </p>
    </div>
    {!locked && subscription.isError && <p role="status" className="mt-2 text-xs text-destructive">Could not check your plan. Standard remains available; refresh before choosing a Pro template.</p>}
    <p className="mt-2 text-xs text-muted-foreground">{DOCUMENT_TEMPLATES.find((template) => template.id === value)?.description}</p>
  </div>;
}
