import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateCustomer, useUpdateCustomer, useRecordPayment,
  type Customer, type CustomerInput, type Document, type PaymentInputMode,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/bits";
import { STATES, errMsg, inr, today, MODE_LABEL } from "@/lib/format";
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

const blank: CustomerInput = { name: "", email: "", phone: "", gstin: "", address: "", stateCode: "" };

export function CustomerDialog({ open, onOpenChange, customer, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; customer?: Customer | null; onSaved?: (c: Customer) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [f, setF] = useState<CustomerInput>(blank);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [serverErr, setServerErr] = useState("");
  const create = useCreateCustomer();
  const update = useUpdateCustomer();
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (open) {
      setF(customer ? { name: customer.name, email: customer.email ?? "", phone: customer.phone ?? "", gstin: customer.gstin ?? "", address: customer.address ?? "", stateCode: customer.stateCode ?? "" } : blank);
      setErrs({}); setServerErr("");
    }
  }, [open, customer]);

  const set = (k: keyof CustomerInput) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  function submit() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "At least 2 characters";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Check the email";
    if (f.gstin && !GSTIN_RE.test(f.gstin.toUpperCase())) e.gstin = "GSTIN should be 15 characters, e.g. 27ABCDE1234F1Z5";
    if (f.phone && f.phone.length > 15) e.phone = "Too long";
    setErrs(e);
    if (Object.keys(e).length) return;
    const data: CustomerInput = { ...f, name: f.name.trim(), gstin: (f.gstin || "").toUpperCase() };
    const opts = {
      onSuccess: (c: Customer) => {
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{customer ? "Edit customer" : "New customer"}</DialogTitle>
          <DialogDescription>State code decides CGST+SGST versus IGST on documents.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Name" error={errs.name}><Input data-testid="input-customer-name" value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="Shree Ganesh Traders" maxLength={120} /></Field></div>
          <Field label="Phone" error={errs.phone}><Input data-testid="input-customer-phone" value={f.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="98200 41736" maxLength={15} /></Field>
          <Field label="Email" error={errs.email}><Input data-testid="input-customer-email" value={f.email} onChange={(e) => set("email")(e.target.value)} placeholder="accounts@example.in" maxLength={150} /></Field>
          <Field label="GSTIN" error={errs.gstin} hint="Optional for unregistered buyers"><Input data-testid="input-customer-gstin" className="num uppercase" value={f.gstin} onChange={(e) => set("gstin")(e.target.value)} maxLength={15} /></Field>
          <Field label="State"><StateSelect allowEmpty value={f.stateCode ?? ""} onChange={set("stateCode")} testId="select-customer-state" /></Field>
          <div className="sm:col-span-2"><Field label="Address"><Textarea data-testid="input-customer-address" value={f.address} onChange={(e) => set("address")(e.target.value)} rows={2} maxLength={500} /></Field></div>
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
