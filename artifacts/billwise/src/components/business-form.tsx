import { useState } from "react";
import type { BusinessInput, BusinessInputGstRegistrationType } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/bits";
import { StateSelect } from "@/components/dialogs";
import { BUSINESS_GST_REGISTRATIONS, resolveBusinessGstRegistrationType } from "@/lib/gst-treatment";

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export function BusinessForm({ initial, submitLabel, pending, serverError, onSubmit }: {
  initial?: Partial<BusinessInput>; submitLabel: string; pending: boolean; serverError?: string; onSubmit: (b: BusinessInput) => void;
}) {
  const [f, setF] = useState<BusinessInput>({
    name: initial?.name ?? "", stateCode: initial?.stateCode ?? "", email: initial?.email ?? "", phone: initial?.phone ?? "",
    gstRegistrationType: resolveBusinessGstRegistrationType(initial),
    gstin: initial?.gstin ?? "", address: initial?.address ?? "", upiId: initial?.upiId ?? "",
    bankAccountHolder: initial?.bankAccountHolder ?? "", bankName: initial?.bankName ?? "",
    bankAccountNumber: initial?.bankAccountNumber ?? "", bankIfsc: initial?.bankIfsc ?? "",
    bankBranch: initial?.bankBranch ?? "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof BusinessInput) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const regType = f.gstRegistrationType ?? "unregistered";
  const regMeta = BUSINESS_GST_REGISTRATIONS.find((r) => r.value === regType);
  const isUnregistered = regType === "unregistered";

  function handleRegistrationChange(next: BusinessInputGstRegistrationType) {
    setF((p) => ({ ...p, gstRegistrationType: next, gstin: next === "unregistered" ? "" : p.gstin }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    const gstin = isUnregistered ? "" : (f.gstin || "").trim().toUpperCase();
    if (f.name.trim().length < 2) er.name = "At least 2 characters";
    if (!/^\d{2}$/.test(f.stateCode)) er.stateCode = "Pick your registered state";
    if (!isUnregistered && !gstin) er.gstin = "GSTIN is required for registered businesses";
    else if (gstin && !GSTIN_RE.test(gstin)) er.gstin = "15-character GSTIN, e.g. 27ABCDE1234F1Z5";
    else if (gstin && gstin.slice(0, 2) !== f.stateCode) er.gstin = "GSTIN should start with your state code";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) er.email = "Check the email";
    if (f.upiId && !/^[\w.-]+@[\w.-]+$/.test(f.upiId)) er.upiId = "Looks like name@bank";
    if (f.bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.bankIfsc.trim().toUpperCase())) er.bankIfsc = "Enter a valid 11-character IFSC";
    if (f.bankAccountNumber && !/^[A-Za-z0-9 -]+$/.test(f.bankAccountNumber)) er.bankAccountNumber = "Use letters, numbers, spaces or hyphens";
    setErrs(er);
    if (Object.keys(er).length) return;
    onSubmit({
      ...f,
      name: f.name.trim(),
      gstRegistrationType: regType,
      gstin,
      bankIfsc: (f.bankIfsc || "").trim().toUpperCase(),
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Business name" error={errs.name}><Input data-testid="input-business-name" value={f.name} onChange={(e) => set("name")(e.target.value)} placeholder="Kulkarni Hardware & Paints" maxLength={120} /></Field></div>
      <Field label="GST registration" hint={regMeta?.hint}>
        <Select value={regType} onValueChange={(v) => handleRegistrationChange(v as BusinessInputGstRegistrationType)}>
          <SelectTrigger data-testid="select-business-gst-registration"><SelectValue /></SelectTrigger>
          <SelectContent>
            {BUSINESS_GST_REGISTRATIONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Registered state" error={errs.stateCode}><StateSelect value={f.stateCode} onChange={set("stateCode")} testId="select-business-state" /></Field>
      <div className="sm:col-span-2">
        <Field label="GSTIN" error={errs.gstin} hint={isUnregistered ? "Not applicable for an unregistered business" : "15-character GSTIN matching your registered state"}>
          <Input data-testid="input-business-gstin" className="num uppercase" disabled={isUnregistered} value={isUnregistered ? "" : f.gstin} onChange={(e) => set("gstin")(e.target.value)} maxLength={15} />
        </Field>
      </div>
      <Field label="Phone"><Input data-testid="input-business-phone" value={f.phone} onChange={(e) => set("phone")(e.target.value)} maxLength={15} /></Field>
      <Field label="Email" error={errs.email}><Input data-testid="input-business-email" value={f.email} onChange={(e) => set("email")(e.target.value)} maxLength={150} /></Field>
      <div className="sm:col-span-2"><Field label="UPI ID" error={errs.upiId} hint="Printed on invoices so customers can pay directly"><Input data-testid="input-business-upi" className="num" value={f.upiId} onChange={(e) => set("upiId")(e.target.value)} placeholder="kulkarnihardware@okicici" maxLength={100} /></Field></div>
      <div className="sm:col-span-2"><Field label="Address"><Textarea data-testid="input-business-address" value={f.address} onChange={(e) => set("address")(e.target.value)} rows={3} maxLength={500} /></Field></div>
      <div className="sm:col-span-2 border-t pt-5">
        <h3 className="font-semibold">Company bank details</h3>
        <p className="mt-1 text-xs text-muted-foreground">Optional. Printed on new or edited invoices and quotations, shared documents, PDFs and customer statements. Previously issued documents keep their saved details.</p>
      </div>
      <Field label="Account holder"><Input data-testid="input-bank-account-holder" value={f.bankAccountHolder} onChange={(e) => set("bankAccountHolder")(e.target.value)} maxLength={120} /></Field>
      <Field label="Bank name"><Input data-testid="input-bank-name" value={f.bankName} onChange={(e) => set("bankName")(e.target.value)} maxLength={120} /></Field>
      <Field label="Account number" error={errs.bankAccountNumber}><Input data-testid="input-bank-account-number" className="num" value={f.bankAccountNumber} onChange={(e) => set("bankAccountNumber")(e.target.value)} maxLength={40} /></Field>
      <Field label="IFSC" error={errs.bankIfsc}><Input data-testid="input-bank-ifsc" className="num uppercase" value={f.bankIfsc} onChange={(e) => set("bankIfsc")(e.target.value.toUpperCase())} maxLength={11} /></Field>
      <div className="sm:col-span-2"><Field label="Branch"><Input data-testid="input-bank-branch" value={f.bankBranch} onChange={(e) => set("bankBranch")(e.target.value)} maxLength={120} /></Field></div>
      {serverError && <p className="sm:col-span-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-error">{serverError}</p>}
      <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={pending} data-testid="button-save-business">{pending ? "Saving…" : submitLabel}</Button></div>
    </form>
  );
}
