import { useState } from "react";
import type { BusinessInput } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/bits";
import { StateSelect } from "@/components/dialogs";

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export function BusinessForm({ initial, submitLabel, pending, serverError, onSubmit }: {
  initial?: Partial<BusinessInput>; submitLabel: string; pending: boolean; serverError?: string; onSubmit: (b: BusinessInput) => void;
}) {
  const [f, setF] = useState<BusinessInput>({
    name: initial?.name ?? "", stateCode: initial?.stateCode ?? "", email: initial?.email ?? "", phone: initial?.phone ?? "",
    gstin: initial?.gstin ?? "", address: initial?.address ?? "", upiId: initial?.upiId ?? "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof BusinessInput) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = "At least 2 characters";
    if (!/^\d{2}$/.test(f.stateCode)) er.stateCode = "Pick your registered state";
    if (f.gstin && !GSTIN_RE.test(f.gstin.toUpperCase())) er.gstin = "15-character GSTIN, e.g. 27ABCDE1234F1Z5";
    else if (f.gstin && f.gstin.slice(0, 2) !== f.stateCode) er.gstin = "GSTIN should start with your state code";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) er.email = "Check the email";
    if (f.upiId && !/^[\w.-]+@[\w.-]+$/.test(f.upiId)) er.upiId = "Looks like name@bank";
    setErrs(er);
    if (Object.keys(er).length) return;
    onSubmit({ ...f, name: f.name.trim(), gstin: (f.gstin || "").toUpperCase() });
  }

  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Business name" error={errs.name}><Input data-testid="input-business-name" value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="Kulkarni Hardware & Paints" maxLength={120} /></Field></div>
      <Field label="Registered state" error={errs.stateCode}><StateSelect value={f.stateCode} onChange={set("stateCode")} testId="select-business-state" /></Field>
      <Field label="GSTIN" error={errs.gstin} hint="Leave blank if not GST registered"><Input data-testid="input-business-gstin" className="num uppercase" value={f.gstin} onChange={(e) => set("gstin")(e.target.value)} maxLength={15} /></Field>
      <Field label="Phone"><Input data-testid="input-business-phone" value={f.phone} onChange={(e) => set("phone")(e.target.value)} maxLength={15} /></Field>
      <Field label="Email" error={errs.email}><Input data-testid="input-business-email" value={f.email} onChange={(e) => set("email")(e.target.value)} maxLength={150} /></Field>
      <div className="sm:col-span-2"><Field label="UPI ID" error={errs.upiId} hint="Printed on invoices so customers can pay directly"><Input data-testid="input-business-upi" className="num" value={f.upiId} onChange={(e) => set("upiId")(e.target.value)} placeholder="kulkarnihardware@okicici" maxLength={100} /></Field></div>
      <div className="sm:col-span-2"><Field label="Address"><Textarea data-testid="input-business-address" value={f.address} onChange={(e) => set("address")(e.target.value)} rows={3} maxLength={500} /></Field></div>
      {serverError && <p className="sm:col-span-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-error">{serverError}</p>}
      <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={pending} data-testid="button-save-business">{pending ? "Saving…" : submitLabel}</Button></div>
    </form>
  );
}
