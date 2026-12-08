import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateCustomer, useUpdateCustomer, useRecordPayment, getListCustomersQueryKey,
  type Customer, type CustomerInput, type CustomerInputDefaultPaymentTerms, type CustomerInputGstTreatment,
  type Document, type PaymentInputMode,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/bits";
import { STATES, errMsg, inr, today, MODE_LABEL } from "@/lib/format";
import { PAYMENT_TERM_PRESETS, hasCustomerShippingDefault } from "@/lib/payment-terms";
import { CUSTOMER_GST_TREATMENTS, resolveCustomerGstTreatment } from "@/lib/gst-treatment";
import { useToast } from "@/hooks/use-toast";

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export function StateSelect({ value, onChange, allowEmpty, testId }: { value: string; onChange: (v: string) => void; allowEmpty?: boolean; testId?: string }) {
  return (
    <Select value={value || (allowEmpty ? "none" : "")} onValueChange={(v) => onChange(v === "none" ? "" : v)}>
      <SelectTrigger data-testid={testId}><SelectValue placeholder="Choose state" /></SelectTrigger>
      <SelectContent className="max-h-72">
        {allowEmpty && <SelectItem value="none">Not specified</SelectItem>}
        {STATES.map(([c, n]) => <SelectItem key={c} value={c}>{c} · {n}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

const blank: CustomerInput = {
  name: "", email: "", phone: "", gstTreatment: "unregistered", gstin: "", address: "", stateCode: "",
  defaultPaymentTerms: "", shippingName: "", shippingAddress: "", shippingStateCode: "",
};

export function CustomerDialog({ open, onOpenChange, customer, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; customer?: Customer | null; onSaved?: (c: Customer) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [f, setF] = useState<CustomerInput>(blank);
  const [showShipping, setShowShipping] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [serverErr, setServerErr] = useState("");
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (open) {
      setF(customer ? {
        name: customer.name, email: customer.email ?? "", phone: customer.phone ?? "",
        gstTreatment: resolveCustomerGstTreatment(customer),
        gstin: customer.gstin ?? "",
        address: customer.address ?? "", stateCode: customer.stateCode ?? "",
        defaultPaymentTerms: (customer.defaultPaymentTerms ?? "") as CustomerInputDefaultPaymentTerms,
        shippingName: customer.shippingName ?? "", shippingAddress: customer.shippingAddress ?? "",
        shippingStateCode: customer.shippingStateCode ?? "",
      } : blank);
      setShowShipping(hasCustomerShippingDefault(customer));
      setErrs({}); setServerErr("");
    }
  }, [open, customer]);

  const set = (k: keyof CustomerInput) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const gstTreatment = f.gstTreatment ?? "unregistered";
  const requiresGstin = gstTreatment === "registered_regular" || gstTreatment === "registered_composition";

  function handleTreatmentChange(next: CustomerInputGstTreatment) {
    const nextRegistered = next === "registered_regular" || next === "registered_composition";
    setF((p) => ({ ...p, gstTreatment: next, gstin: nextRegistered ? p.gstin : "" }));
  }

  function submit() {
    const e: Record<string, string> = {};
    const gstin = requiresGstin ? (f.gstin || "").trim().toUpperCase() : "";
    if (f.name.trim().length < 2) e.name = "At least 2 characters";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Check the email";
    if (requiresGstin && !gstin) e.gstin = "GSTIN is required for a registered customer";
    else if (gstin && !GSTIN_RE.test(gstin)) e.gstin = "GSTIN should be 15 characters, e.g. 27ABCDE1234F1Z5";
    else if (gstin && f.stateCode && gstin.slice(0, 2) !== f.stateCode) e.gstin = "GSTIN should start with the customer's state code";
    if (f.phone && f.phone.length > 15) e.phone = "Too long";
    setErrs(e);
    if (Object.keys(e).length) return;
    const data: CustomerInput = {
      ...f,
      name: f.name.trim(),
      gstTreatment,
      gstin,
      defaultPaymentTerms: (f.defaultPaymentTerms || "") as CustomerInputDefaultPaymentTerms,
      shippingName: showShipping ? (f.shippingName ?? "").trim() : "",
      shippingAddress: showShipping ? (f.shippingAddress ?? "").trim() : "",
      shippingStateCode: showShipping ? (f.shippingStateCode ?? "") : "",
    };
    const opts = {
      onSuccess: (c: Customer) => {
        qc.setQueryData<Customer[]>(getListCustomersQueryKey(), (prev) => {
          if (!prev) return [c];
          const next = prev.some((row) => row.id === c.id) ? prev.map((row) => (row.id === c.id ? c : row)) : [...prev, c];
          return next.sort((a, b) => a.name.localeCompare(b.name));
        });
        qc.invalidateQueries();
        toast({ title: customer ? "Customer updated" : "Customer added", description: c.name });
        onSaved?.(c);
        onOpenChange(false);
      },
      onError: (err: unknown) => setServerErr(errMsg(err)),
    };
    if (customer) update.mutate({ id: customer.id, data }, opts);
    else create.mutate({ data }, opts);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{customer ? "Edit customer" : "New customer"}</DialogTitle>
          <DialogDescription>State code decides CGST+SGST versus IGST on documents.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Name" error={errs.name}><Input data-testid="input-customer-name" value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="Shree Ganesh Traders" maxLength={120} /></Field></div>
          <Field label="Phone" error={errs.phone}><Input data-testid="input-customer-phone" value={f.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="98200 41736" maxLength={15} /></Field>
          <Field label="Email" error={errs.email}><Input data-testid="input-customer-email" value={f.email} onChange={(e) => set("email")(e.target.value)} placeholder="accounts@example.in" maxLength={150} /></Field>
          <div className="sm:col-span-2">
            <Field label="GST treatment" hint="Decides B2B vs B2C rules and whether a GSTIN is required.">
              <Select value={gstTreatment} onValueChange={(v) => handleTreatmentChange(v as CustomerInputGstTreatment)}>
                <SelectTrigger data-testid="select-customer-gst-treatment"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CUSTOMER_GST_TREATMENTS.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="GSTIN" error={errs.gstin} hint={requiresGstin ? "Required for registered customers" : "Not applicable for unregistered buyers or consumers"}>
            <Input data-testid="input-customer-gstin" className="num uppercase" disabled={!requiresGstin} value={requiresGstin ? f.gstin : ""} onChange={(e) => set("gstin")(e.target.value)} maxLength={15} />
          </Field>
          <Field label="State"><StateSelect allowEmpty value={f.stateCode ?? ""} onChange={set("stateCode")} testId="select-customer-state" /></Field>
          <div className="sm:col-span-2"><Field label="Billing address"><Textarea data-testid="input-customer-address" value={f.address} onChange={(e) => set("address")(e.target.value)} rows={2} maxLength={500} /></Field></div>
          <div className="sm:col-span-2">
            <Field label="Default payment terms" hint="Auto-fills the due date on new invoices for this customer.">
              <Select
                value={f.defaultPaymentTerms || "none"}
                onValueChange={(v) => set("defaultPaymentTerms")(v === "none" ? "" : v)}
              >
                <SelectTrigger data-testid="select-customer-payment-terms"><SelectValue placeholder="Not set" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not set (use Net 15 default)</SelectItem>
                  {PAYMENT_TERM_PRESETS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-3 rounded-md border p-3">
            <label className="flex items-center justify-between gap-3 text-sm font-medium">
              <span>Default shipping address</span>
              <Switch checked={showShipping} onCheckedChange={setShowShipping} data-testid="switch-customer-shipping" />
            </label>
            {showShipping && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="button-copy-billing-to-shipping"
                    onClick={() => setF((p) => ({
                      ...p,
                      shippingName: p.name.trim(),
                      shippingAddress: p.address ?? "",
                      shippingStateCode: p.stateCode ?? "",
                    }))}
                  >
                    Copy from billing
                  </Button>
                </div>
                <Field label="Shipping name"><Input data-testid="input-customer-shipping-name" value={f.shippingName ?? ""} onChange={(e) => set("shippingName")(e.target.value)} placeholder="Warehouse or recipient" maxLength={120} /></Field>
                <Field label="Shipping state"><StateSelect allowEmpty value={f.shippingStateCode ?? ""} onChange={set("shippingStateCode")} testId="select-customer-shipping-state" /></Field>
                <div className="sm:col-span-2"><Field label="Shipping address"><Textarea data-testid="input-customer-shipping-address" value={f.shippingAddress ?? ""} onChange={(e) => set("shippingAddress")(e.target.value)} rows={2} maxLength={500} /></Field></div>
              </div>
            )}
          </div>
        </div>
        {serverErr && <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-error">{serverErr}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button data-testid="button-save-customer" onClick={submit} disabled={pending}>{pending ? "Saving…" : customer ? "Save changes" : "Add customer"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDialog({ open, onOpenChange, doc }: { open: boolean; onOpenChange: (o: boolean) => void; doc: Document }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const pay = useRecordPayment();
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PaymentInputMode>("upi");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) { setAmount(String(doc.balance)); setMode("upi"); setDate(today()); setNote(""); setErr(""); }
  }, [open, doc.balance]);

  function submit() {
    const n = Number(amount);
    if (!(n > 0)) return setErr("Enter an amount above zero");
    if (n > doc.balance + 0.001) return setErr(`Cannot exceed balance of ${inr(doc.balance)}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr("Pick a date");
    pay.mutate({ id: doc.id, data: { amount: n, mode, date, note: note || undefined } }, {
      onSuccess: () => { qc.invalidateQueries(); toast({ title: "Payment recorded", description: `${inr(n)} against ${doc.number}` }); onOpenChange(false); },
      onError: (e) => setErr(errMsg(e)),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Record payment</DialogTitle>
          <DialogDescription>{doc.number} · {doc.customerName} · balance <span className="num">{inr(doc.balance)}</span></DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)"><Input data-testid="input-payment-amount" className="num" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Date"><Input data-testid="input-payment-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <div className="sm:col-span-2">
            <Field label="Mode">
              <div className="grid grid-cols-4 gap-1 rounded-md border bg-muted p-1">
                {(Object.keys(MODE_LABEL) as PaymentInputMode[]).map((m) => (
                  <button key={m} type="button" data-testid={`button-mode-${m}`} onClick={() => setMode(m)}
                    className={`rounded px-2 py-1.5 text-xs font-medium transition-all ${mode === m ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{m === "bank" ? "Bank" : MODE_LABEL[m]}</button>
                ))}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2"><Field label="Note"><Input data-testid="input-payment-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="UTR / cheque no." maxLength={500} /></Field></div>
        </div>
        {err && <p className="text-sm text-destructive" data-testid="text-payment-error">{err}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button data-testid="button-save-payment" onClick={submit} disabled={pay.isPending}>{pay.isPending ? "Recording…" : "Record payment"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
