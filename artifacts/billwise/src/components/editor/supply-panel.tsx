import { Panel, Field } from "@/components/bits";
import { StateSelect } from "@/components/dialogs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DocumentInputHsnRequirement } from "@workspace/api-client-react";

export type Supply = {
  placeOfSupply: string; deliveryDifferent: boolean; deliveryName: string; deliveryAddress: string; deliveryStateCode: string;
  reverseCharge: boolean; hsnRequirement: DocumentInputHsnRequirement;
};

type Props = {
  v: Supply; set: (p: Partial<Supply>) => void; posSuggestion?: string; posTouched: boolean; onPosChange: (v: string) => void;
  buyerRegistered: boolean; noGst: boolean; isInvoice: boolean;
};

export function SupplyPanel({ v, set, posSuggestion, posTouched, onPosChange, buyerRegistered, noGst, isInvoice }: Props) {
  return (
    <Panel title="Supply details" className="">
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Place of supply" hint={!posTouched && posSuggestion ? `Suggested from customer state ${posSuggestion}. You can override it.` : "Decides CGST+SGST/UTGST or IGST."}>
          <StateSelect allowEmpty value={v.placeOfSupply} onChange={onPosChange} testId="select-place-of-supply" />
        </Field>
        <Field label="HSN/SAC digits on this document" hint={v.hsnRequirement === "b2c_exempt"
          ? "Only if your aggregate turnover was up to Rs 5 crore in the previous FY and this is a supply to an unregistered buyer. You must verify eligibility yourself."
          : "Use 4 digits up to Rs 5 crore turnover, 6 digits above it."}>
          <Select value={v.hsnRequirement} onValueChange={(x) => set({ hsnRequirement: x as DocumentInputHsnRequirement })}>
            <SelectTrigger data-testid="select-hsn-requirement"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="four_digit">4-digit HSN/SAC</SelectItem>
              <SelectItem value="six_digit">6-digit HSN/SAC</SelectItem>
              <SelectItem value="b2c_exempt" disabled={buyerRegistered}>Eligible B2C exemption{buyerRegistered ? " (not for registered buyers)" : ""}</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <div className="sm:col-span-2 space-y-2 rounded-md border p-3">
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            <span>Reverse charge applies</span>
            <Switch checked={v.reverseCharge} disabled={noGst} onCheckedChange={(c) => set({ reverseCharge: c })} data-testid="switch-reverse-charge" />
          </label>
          <p className="text-xs text-muted-foreground">
            {noGst ? "Not available when No GST is selected." : v.reverseCharge
              ? "Tax is shown on the document but the buyer pays it directly to the government. It is excluded from the amount payable to you, and rates are treated as GST-exclusive."
              : "Turn on only for supplies where the recipient is liable to pay GST."}
          </p>
        </div>

        <div className="sm:col-span-2 space-y-3 rounded-md border p-3">
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            <span>Ship to a different address</span>
            <Switch checked={v.deliveryDifferent} onCheckedChange={(c) => set({ deliveryDifferent: c })} data-testid="switch-delivery-different" />
          </label>
          {v.deliveryDifferent && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Delivery name"><Input value={v.deliveryName} maxLength={120} onChange={(e) => set({ deliveryName: e.target.value })} data-testid="input-delivery-name" /></Field>
              <Field label="Delivery state"><StateSelect allowEmpty value={v.deliveryStateCode} onChange={(x) => set({ deliveryStateCode: x })} testId="select-delivery-state" /></Field>
              <div className="sm:col-span-2"><Field label="Delivery address"><Textarea rows={2} maxLength={500} value={v.deliveryAddress} onChange={(e) => set({ deliveryAddress: e.target.value })} data-testid="input-delivery-address" /></Field></div>
              <p className="text-xs text-muted-foreground sm:col-span-2">Delivery state does not change place of supply automatically.</p>
            </div>
          )}
        </div>
        {isInvoice && !noGst && (
          <p className="text-xs text-muted-foreground sm:col-span-2" data-testid="text-einvoice-note">
            VianEasy does not register invoices on the IRP (e-invoice) or digitally sign them. If e-invoicing applies to your business, generate the IRN through your IRP process.
          </p>
        )}
      </div>
    </Panel>
  );
}

export type Terms = { paymentTerms: string; deliveryTerms: string; authorisedSignatory: string; signatoryDesignation: string };

export function TermsPanel({ v, set, notes, setNotes }: { v: Terms; set: (p: Partial<Terms>) => void; notes: string; setNotes: (s: string) => void }) {
  return (
    <Panel className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Payment terms"><Textarea rows={2} maxLength={1000} value={v.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} placeholder="50% advance, balance within 15 days" data-testid="input-payment-terms" /></Field>
      <Field label="Delivery terms"><Textarea rows={2} maxLength={1000} value={v.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} placeholder="Ex-works, delivery in 7 days" data-testid="input-delivery-terms" /></Field>
      <div className="sm:col-span-2"><Field label="Notes"><Textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Goods once sold will be exchanged within 7 days." data-testid="input-notes" /></Field></div>
      <Field label="Authorised signatory"><Input maxLength={100} value={v.authorisedSignatory} onChange={(e) => set({ authorisedSignatory: e.target.value })} placeholder="Name" data-testid="input-authorised-signatory" /></Field>
      <Field label="Designation"><Input maxLength={100} value={v.signatoryDesignation} onChange={(e) => set({ signatoryDesignation: e.target.value })} placeholder="Proprietor" data-testid="input-signatory-designation" /></Field>
      <p className="text-xs text-muted-foreground sm:col-span-2">Adds a space for a handwritten signature on the printed document. This is not a digital signature.</p>
    </Panel>
  );
}
