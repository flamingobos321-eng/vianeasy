import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetDocumentPreferences, useUpdateDocumentPreferences,
  type BankAccountInput, type DocumentPreferencesInput, type TermsPresetInput,
} from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState, Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Link } from "wouter";
import { errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2 } from "lucide-react";

function newId() {
  return crypto.randomUUID();
}

export function DocumentPreferencesPanel() {
  const query = useGetDocumentPreferences();
  const save = useUpdateDocumentPreferences();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<DocumentPreferencesInput | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!query.data || form) return;
    const { plan: _plan, ...input } = query.data;
    setForm(input);
  }, [query.data, form]);

  if (query.isLoading) return <Panel title="Document tools"><LoadingRows rows={5} /></Panel>;
  if (query.isError || !query.data || !form) return <Panel title="Document tools"><ErrorState message={errMsg(query.error)} onRetry={() => query.refetch()} /></Panel>;
  const isPro = query.data.plan === "pro";
  const update = <K extends keyof DocumentPreferencesInput>(key: K, value: DocumentPreferencesInput[K]) =>
    setForm((current) => current ? { ...current, [key]: value } : current);
  const saveSettings = () => {
    setError("");
    save.mutate({ data: form }, {
      onSuccess: (data) => {
        setForm({
          bankAccounts: data.bankAccounts, termsPresets: data.termsPresets,
          numbering: data.numbering, whatsappTemplates: data.whatsappTemplates,
        });
        qc.invalidateQueries();
        toast({ title: "Document settings saved" });
      },
      onError: (e) => setError(errMsg(e)),
    });
  };

  function updateBank(id: string, patch: Partial<BankAccountInput>) {
    setForm((current) => current ? {
      ...current,
      bankAccounts: current.bankAccounts.map((account) => account.id === id ? { ...account, ...patch } : account),
    } : current);
  }
  function updateTerms(id: string, patch: Partial<TermsPresetInput>) {
    setForm((current) => current ? {
      ...current,
      termsPresets: current.termsPresets.map((preset) => preset.id === id ? { ...preset, ...patch } : preset),
    } : current);
  }

  return (
    <Panel title="Pro document tools" action={!isPro
      ? <Link href="/plans" className="text-sm font-semibold text-primary underline-offset-2 hover:underline">Upgrade to Pro</Link>
      : undefined}>
      <div className="space-y-7 p-5">
        {!isPro && <div className="rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
          These tools are available during the seven-day Pro trial and while Pro is active. After expiry, your saved settings remain stored; Pro controls become read-only.
        </div>}
        <fieldset disabled={!isPro || save.isPending} className="space-y-7 disabled:opacity-70">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div><h3 className="font-semibold">Saved bank accounts</h3><p className="text-xs text-muted-foreground">Choose an account per document. Issued documents keep a copy of the selected details.</p></div>
              <Button type="button" variant="outline" size="sm" disabled={form.bankAccounts.length >= 10} onClick={() => update("bankAccounts", [...form.bankAccounts, { id: newId(), label: "" }])} data-testid="button-add-bank-account"><Plus className="h-4 w-4" />Add</Button>
            </div>
            {form.bankAccounts.map((account, index) => (
              <div key={account.id} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" data-testid={`bank-account-${index}`}>
                <Field label="Account label"><Input value={account.label} maxLength={60} onChange={(e) => updateBank(account.id, { label: e.target.value })} placeholder="Main account" /></Field>
                <Field label="Account holder"><Input value={account.accountHolder ?? ""} maxLength={120} onChange={(e) => updateBank(account.id, { accountHolder: e.target.value })} /></Field>
                <Field label="Bank name"><Input value={account.bankName ?? ""} maxLength={120} onChange={(e) => updateBank(account.id, { bankName: e.target.value })} /></Field>
                <Field label="Account number"><Input value={account.accountNumber ?? ""} maxLength={40} onChange={(e) => updateBank(account.id, { accountNumber: e.target.value })} /></Field>
                <Field label="IFSC"><Input value={account.ifsc ?? ""} maxLength={11} onChange={(e) => updateBank(account.id, { ifsc: e.target.value.toUpperCase() })} /></Field>
                <Field label="Branch"><Input value={account.branch ?? ""} maxLength={120} onChange={(e) => updateBank(account.id, { branch: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => update("bankAccounts", form.bankAccounts.filter((x) => x.id !== account.id))}><Trash2 className="h-4 w-4" />Remove account</Button></div>
              </div>
            ))}
          </section>

          <section className="space-y-3 border-t pt-6">
            <div className="flex items-center justify-between gap-3">
              <div><h3 className="font-semibold">Reusable terms</h3><p className="text-xs text-muted-foreground">Apply the payment and delivery wording while preparing an invoice or quote.</p></div>
              <Button type="button" variant="outline" size="sm" disabled={form.termsPresets.length >= 10} onClick={() => update("termsPresets", [...form.termsPresets, { id: newId(), name: "", paymentTerms: "", deliveryTerms: "" }])} data-testid="button-add-terms-preset"><Plus className="h-4 w-4" />Add</Button>
            </div>
            {form.termsPresets.map((preset, index) => (
              <div key={preset.id} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2" data-testid={`terms-preset-${index}`}>
                <Field label="Preset name"><Input value={preset.name} maxLength={60} onChange={(e) => updateTerms(preset.id, { name: e.target.value })} placeholder="Net 30" /></Field>
                <div className="flex justify-end sm:items-end"><Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => update("termsPresets", form.termsPresets.filter((x) => x.id !== preset.id))}><Trash2 className="h-4 w-4" />Remove preset</Button></div>
                <Field label="Payment terms"><Textarea rows={2} maxLength={1000} value={preset.paymentTerms} onChange={(e) => updateTerms(preset.id, { paymentTerms: e.target.value })} /></Field>
                <Field label="Delivery terms"><Textarea rows={2} maxLength={1000} value={preset.deliveryTerms} onChange={(e) => updateTerms(preset.id, { deliveryTerms: e.target.value })} /></Field>
              </div>
            ))}
          </section>

          <section className="space-y-4 border-t pt-6">
            <div><h3 className="font-semibold">Document numbers</h3><p className="text-xs text-muted-foreground">Issued numbers are never changed. Prefix updates apply to documents issued next.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Invoice prefix"><Input maxLength={8} value={form.numbering.invoicePrefix} onChange={(e) => update("numbering", { ...form.numbering, invoicePrefix: e.target.value })} /></Field>
              <Field label="Quotation prefix"><Input maxLength={8} value={form.numbering.quotationPrefix} onChange={(e) => update("numbering", { ...form.numbering, quotationPrefix: e.target.value })} /></Field>
              <Field label="Credit note prefix"><Input maxLength={8} value={form.numbering.creditNotePrefix} onChange={(e) => update("numbering", { ...form.numbering, creditNotePrefix: e.target.value })} /></Field>
              <Field label="Starting number"><Input type="number" min={1} max={999999} value={form.numbering.startNumber} onChange={(e) => update("numbering", { ...form.numbering, startNumber: Number(e.target.value) || 1 })} /></Field>
            </div>
            <label className="flex items-center gap-3 text-sm"><Switch checked={form.numbering.financialYear} onCheckedChange={(financialYear) => update("numbering", { ...form.numbering, financialYear })} />Include Indian financial year (April–March)</label>
          </section>

          <section className="space-y-3 border-t pt-6">
            <div><h3 className="font-semibold">WhatsApp messages</h3><p className="text-xs text-muted-foreground">Clicking WhatsApp opens a prefilled message. You review and send it yourself; nothing is sent automatically.</p></div>
            <Field label="Invoice message"><Textarea rows={3} maxLength={1000} value={form.whatsappTemplates.invoice} onChange={(e) => update("whatsappTemplates", { ...form.whatsappTemplates, invoice: e.target.value })} /></Field>
            <Field label="Payment reminder"><Textarea rows={3} maxLength={1000} value={form.whatsappTemplates.reminder} onChange={(e) => update("whatsappTemplates", { ...form.whatsappTemplates, reminder: e.target.value })} /></Field>
            <p className="text-xs text-muted-foreground">Available placeholders: {"{customer}"}, {"{invoice}"}, {"{amount}"}, {"{due_date}"}, {"{link}"}.</p>
          </section>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </fieldset>
        {isPro && <div className="flex justify-end border-t pt-5"><Button onClick={saveSettings} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save settings"}</Button></div>}
      </div>
    </Panel>
  );
}
