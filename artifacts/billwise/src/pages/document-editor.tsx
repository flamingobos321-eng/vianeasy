import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateDocument, useUpdateDocument, useGetDocument, useListCustomers, useGetWorkspace, getGetDocumentQueryKey,
  type DocumentInputTaxType, type DocumentInputPaymentMode, type DocumentInput,
} from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, Field } from "@/components/bits";
import { CustomerDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg, inr, previewTotals, today, TAX_LABEL, MODE_LABEL } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DocumentTemplatePicker } from "@/components/document-template-picker";
import type { DocumentTemplate } from "@workspace/api-zod/plans";

type Line = { key: number; name: string; hsn: string; quantity: string; rate: string; gstRate: string };
const GST_RATES = ["0", "5", "12", "18", "28"];
let k = 0;
const newLine = (): Line => ({ key: ++k, name: "", hsn: "", quantity: "1", rate: "", gstRate: "18" });

export default function DocumentEditor() {
  const params = useParams<{ id?: string }>();
  const id = params.id;
  const isEdit = !!id;
  const sp = new URLSearchParams(useSearch());
  const [, nav] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const existing = useGetDocument(id ?? "", { query: { enabled: isEdit, queryKey: getGetDocumentQueryKey(id ?? "") } });
  const customers = useListCustomers();
  const ws = useGetWorkspace();
  const create = useCreateDocument();
  const update = useUpdateDocument();

  const [kind, setKind] = useState<"invoice" | "quotation">(sp.get("kind") === "quotation" ? "quotation" : "invoice");
  const [customerId, setCustomerId] = useState(sp.get("customerId") ?? "");
  const [date, setDate] = useState(today());
  const [dueDate, setDueDate] = useState(today(15));
  const [taxType, setTaxType] = useState<DocumentInputTaxType>("same_state");
  const [taxTouched, setTaxTouched] = useState(false);
  const [inclusive, setInclusive] = useState(false);
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [template, setTemplate] = useState<DocumentTemplate>("standard");
  const [initialPayment, setInitialPayment] = useState("0");
  const [paymentMode, setPaymentMode] = useState<DocumentInputPaymentMode>("upi");
  const [errors, setErrors] = useState<string[]>([]);
  const [newCust, setNewCust] = useState(false);
  const init = useRef<string | null>(null);

  useEffect(() => {
    const d = existing.data;
    if (d && init.current !== d.id) {
      init.current = d.id;
      setTemplate(d.presentation?.template ?? "standard");
      setKind(d.kind); setCustomerId(d.customerId); setDate(d.date); setDueDate(d.dueDate);
      setTaxType(d.taxType); setTaxTouched(true); setInclusive(d.inclusive); setNotes(d.notes ?? "");
      setLines(d.items.map((it) => ({ key: ++k, name: it.name, hsn: it.hsn ?? "", quantity: String(it.quantity), rate: String(it.rate), gstRate: String(it.gstRate) })));
    }
  }, [existing.data]);

  // Suggest tax type from customer vs business state (until user overrides)
  const bizState = ws.data?.business?.stateCode;
  const bizGstin = ws.data?.business?.gstin;
  const cust = customers.data?.find((c) => c.id === customerId);
  useEffect(() => {
    if (taxTouched) return;
    if (!bizGstin) { setTaxType("no_gst"); return; }
    if (!cust || !bizState) return;
    if (cust.stateCode) setTaxType(cust.stateCode === bizState ? "same_state" : "interstate");
  }, [cust, bizState, bizGstin, taxTouched]);

  const items = useMemo(() => lines.map((l) => ({ name: l.name.trim(), hsn: l.hsn.trim() || undefined, quantity: Number(l.quantity), rate: Number(l.rate), gstRate: taxType === "no_gst" ? 0 : Number(l.gstRate) })), [lines, taxType]);
  const t = previewTotals(items, taxType, inclusive);
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function save() {
    const e: string[] = [];
    if (taxType !== "no_gst" && !bizGstin) e.push("Add your GSTIN in business settings before charging GST, or choose No GST.");
    if (!customerId) e.push("Choose a customer.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) e.push("Set both dates.");
    else if (dueDate < date) e.push(`${kind === "quotation" ? "Valid-till" : "Due"} date cannot be before the document date.`);
    items.forEach((it, i) => {
      if (!it.name) e.push(`Line ${i + 1}: item name is required.`);
      if (!(it.quantity > 0)) e.push(`Line ${i + 1}: quantity must be above zero.`);
      if (!(it.rate >= 0) || lines[i].rate === "") e.push(`Line ${i + 1}: enter a rate.`);
    });
    const ip = kind === "quotation" ? 0 : Number(initialPayment || 0);
    if (!(ip >= 0)) e.push("Initial payment cannot be negative.");
    if (ip > t.total + 0.001) e.push("Initial payment cannot exceed the total.");
    setErrors(e);
    if (e.length) return;
    const data: DocumentInput = { template, kind, customerId, date, dueDate, taxType, inclusive, items, notes: notes || undefined, initialPayment: ip, ...(ip > 0 ? { paymentMode } : {}) };
    const opts = {
      onSuccess: (d: { id: string; number: string }) => { qc.invalidateQueries(); toast({ title: isEdit ? "Saved" : `${d.number} created` }); nav(`/documents/${d.id}`); },
      onError: (err: unknown) => setErrors([errMsg(err)]),
    };
    if (isEdit) update.mutate({ id: id!, data }, opts); else create.mutate({ data }, opts);
  }

  if (isEdit && existing.isLoading) return <Panel><LoadingRows rows={8} /></Panel>;
  if (isEdit && existing.isError) return <Panel><ErrorState message={errMsg(existing.error)} onRetry={() => existing.refetch()} /></Panel>;
  const pending = create.isPending || update.isPending;
  const label = kind === "quotation" ? "quotation" : "invoice";

  return (
    <>
      <DocumentTemplatePicker value={template} onChange={setTemplate} locked={isEdit} />
      <Link href={isEdit ? `/documents/${id}` : kind === "quotation" ? "/quotations" : "/invoices"} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Back</Link>
      <PageHeader eyebrow={isEdit ? existing.data?.number : "Draft"} title={isEdit ? `Edit ${label}` : `New ${label}`}>
        {!isEdit && (
          <div className="flex rounded-md border bg-muted p-1">
            {(["invoice", "quotation"] as const).map((x) => (
              <button key={x} onClick={() => setKind(x)} data-testid={`toggle-kind-${x}`} className={cn("rounded px-3 py-1 text-sm capitalize transition-all", kind === x ? "bg-card shadow-sm font-semibold" : "text-muted-foreground")}>{x}</button>
            ))}
          </div>
        )}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Panel className="grid gap-4 p-5 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <Field label="Customer">
                <div className="flex gap-2">
                  <Select value={customerId} onValueChange={setCustomerId}>
                    <SelectTrigger data-testid="select-customer"><SelectValue placeholder={customers.isLoading ? "Loading…" : "Choose customer"} /></SelectTrigger>
                    <SelectContent>
                      {(customers.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.stateCode ? ` · ${c.stateCode}` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" onClick={() => setNewCust(true)} data-testid="button-add-customer-inline"><Plus className="h-4 w-4" />New</Button>
                </div>
              </Field>
            </div>
            <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="input-date" /></Field>
            <Field label={kind === "quotation" ? "Valid till" : "Due date"}><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} data-testid="input-due-date" /></Field>
            <Field label="Tax">
              <Select value={taxType} onValueChange={(v) => { setTaxType(v as DocumentInputTaxType); setTaxTouched(true); }}>
                <SelectTrigger data-testid="select-tax-type"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(TAX_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {cust && bizState && cust.stateCode && !taxTouched && (
              <p className="text-xs text-muted-foreground sm:col-span-3">Suggested from states: business {bizState}, customer {cust.stateCode}.</p>
            )}
          </Panel>

          <Panel title="Items" action={
            <label className="flex items-center gap-2 text-xs"><Switch checked={inclusive} onCheckedChange={setInclusive} data-testid="switch-inclusive" disabled={taxType === "no_gst"} />Rates include GST</label>
          }>
            <div className="divide-y divide-dashed">
              {lines.map((l, i) => (
                <div key={l.key} className="grid grid-cols-6 gap-2 px-4 py-3 md:grid-cols-[24px_2.2fr_1fr_0.8fr_1.1fr_0.9fr_1.1fr_32px] md:items-center" data-testid={`row-line-${i}`}>
                  <span className="num hidden text-xs text-muted-foreground md:block">{i + 1}</span>
                  <Input className="col-span-6 md:col-span-1" placeholder="Item or service" value={l.name} maxLength={180} onChange={(e) => setLine(l.key, { name: e.target.value })} data-testid={`input-item-name-${i}`} />
                  <Input className="num col-span-2 md:col-span-1" placeholder="HSN" value={l.hsn} maxLength={8} onChange={(e) => setLine(l.key, { hsn: e.target.value })} data-testid={`input-item-hsn-${i}`} />
                  <Input className="num col-span-2 md:col-span-1" type="number" min="0" step="any" placeholder="Qty" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} data-testid={`input-item-qty-${i}`} />
                  <Input className="num col-span-2 md:col-span-1" type="number" min="0" step="0.01" placeholder="Rate" value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value })} data-testid={`input-item-rate-${i}`} />
                  <Select value={taxType === "no_gst" ? "0" : l.gstRate} onValueChange={(v) => setLine(l.key, { gstRate: v })} disabled={taxType === "no_gst"}>
                    <SelectTrigger className="num col-span-2 md:col-span-1" data-testid={`select-item-gst-${i}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{GST_RATES.map((r) => <SelectItem key={r} value={r}>{r}%</SelectItem>)}</SelectContent>
                  </Select>
                  <div className="num col-span-3 text-right text-sm md:col-span-1">{inr((Number(l.quantity) || 0) * (Number(l.rate) || 0))}</div>
                  <button type="button" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="col-span-1 justify-self-end rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30" data-testid={`button-remove-line-${i}`}><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
            <div className="border-t px-4 py-3">
              <Button type="button" variant="ghost" size="sm" disabled={lines.length >= 100} onClick={() => setLines((ls) => [...ls, newLine()])} data-testid="button-add-line"><Plus className="h-4 w-4" />Add line</Button>
            </div>
          </Panel>

          <Panel className="p-5">
            <Field label="Notes / terms"><Textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Goods once sold will be exchanged within 7 days." data-testid="input-notes" /></Field>
          </Panel>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:h-fit">
          <Panel className="p-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Preview totals</div>
            <dl className="num mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="font-sans text-muted-foreground">Taxable</dt><dd>{inr(t.subtotal)}</dd></div>
              {taxType === "same_state" && <><div className="flex justify-between"><dt className="font-sans text-muted-foreground">CGST</dt><dd>{inr(t.cgst)}</dd></div><div className="flex justify-between"><dt className="font-sans text-muted-foreground">SGST</dt><dd>{inr(t.sgst)}</dd></div></>}
              {taxType === "interstate" && <div className="flex justify-between"><dt className="font-sans text-muted-foreground">IGST</dt><dd>{inr(t.igst)}</dd></div>}
              <div className="flex justify-between border-t-2 border-foreground/80 pt-2 text-lg font-semibold"><dt className="font-sans">Total</dt><dd data-testid="text-preview-total">{inr(t.total)}</dd></div>
            </dl>
            <p className="mt-2 text-[11px] text-muted-foreground">Final figures are computed by the server on save.</p>
          </Panel>

          {kind === "invoice" && !isEdit && (
            <Panel className="space-y-3 p-5">
              <Field label="Received now (₹)" hint="Leave at 0 if nothing has been paid yet">
                <Input className="num" type="number" min="0" step="0.01" value={initialPayment} onChange={(e) => setInitialPayment(e.target.value)} data-testid="input-initial-payment" />
              </Field>
              {Number(initialPayment) > 0 && (
                <Field label="Mode">
                  <Select value={paymentMode} onValueChange={(v) => setPaymentMode(v as DocumentInputPaymentMode)}>
                    <SelectTrigger data-testid="select-payment-mode"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(MODE_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              )}
            </Panel>
          )}

          {errors.length > 0 && (
            <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="text-editor-errors">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
          <Button className="w-full" size="lg" onClick={save} disabled={pending} data-testid="button-save-document">{pending ? "Saving…" : isEdit ? "Save changes" : `Create ${label}`}</Button>
        </aside>
      </div>
      <CustomerDialog open={newCust} onOpenChange={setNewCust} onSaved={(c) => setCustomerId(c.id)} />
    </>
  );
}
