import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateCreditNote, type Document, type LineInput } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/bits";
import { errMsg, inr, previewTotals, today } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Trash2 } from "lucide-react";
import { productTaxPreferenceLabel } from "@/lib/product-tax";

type DraftLine = {
  id: number;
  kind: LineInput["kind"];
  name: string;
  description: string;
  specifications: NonNullable<LineInput["specifications"]>;
  hsn: string;
  unit: string;
  quantity: string;
  rate: string;
  discountPercent: string;
  gstRate: string;
  taxPreference: NonNullable<LineInput["taxPreference"]>;
};

const REASONS = ["Sales return", "Invoice reversal", "Rate difference", "Post-sale discount"];

export function CreditNoteDialog({
  open,
  onOpenChange,
  doc,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: Document;
  onCreated?: (creditNote: Document) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const createCn = useCreateCreditNote();
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("Invoice reversal");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [err, setErr] = useState("");

  const remaining = Math.max(0, Number((doc.total - (doc.credited ?? 0)).toFixed(2)));

  useEffect(() => {
    if (!open) return;
    const defaultDate = today() < doc.date ? doc.date : today();
    setDate(defaultDate);
    setReason("Invoice reversal");
    setNotes("");
    setErr("");
    setLines(
      doc.items.map((it, idx) => ({
        id: idx + 1,
        kind: it.kind ?? "goods",
        name: it.name,
        description: it.description ?? "",
        specifications: it.specifications ?? [],
        hsn: it.hsn ?? "",
        unit: it.unit ?? "",
        quantity: String(it.quantity),
        rate: String(it.rate),
        discountPercent: it.discountPercent ? String(it.discountPercent) : "0",
        gstRate: String(it.gstRate),
        taxPreference: it.taxPreference ?? "taxable",
      })),
    );
  }, [open, doc]);

  const parsedItems: LineInput[] = useMemo(
    () =>
      lines.map((l) => ({
        kind: l.kind,
        name: l.name.trim(),
        ...(l.description.trim() ? { description: l.description.trim() } : {}),
        ...(l.specifications.length ? { specifications: l.specifications } : {}),
        hsn: l.hsn.trim(),
        unit: l.unit.trim(),
        quantity: Number(l.quantity),
        rate: Number(l.rate),
        discountPercent: Number(l.discountPercent || 0),
        gstRate: doc.taxType === "no_gst" || l.taxPreference !== "taxable" ? 0 : Number(l.gstRate),
        taxPreference: l.taxPreference,
      })),
    [lines, doc.taxType],
  );

  const totals = previewTotals(parsedItems, doc.taxType, doc.inclusive && !doc.reverseCharge, !!doc.reverseCharge);

  function updateLine(id: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function submit() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr("Choose a valid date.");
    if (date < doc.date) return setErr(`Credit note date cannot be before invoice date (${doc.date}).`);
    if (lines.length === 0) return setErr("Keep at least one line item.");
    for (let i = 0; i < parsedItems.length; i++) {
      const it = parsedItems[i];
      if (!it.name) return setErr(`Line ${i + 1}: name is required.`);
      if (!(it.quantity > 0)) return setErr(`Line ${i + 1}: quantity must be above zero.`);
      if (!(it.rate >= 0) || lines[i].rate === "") return setErr(`Line ${i + 1}: enter a valid rate.`);
    }
    if (!(totals.total > 0)) return setErr("Credit note total must be above zero.");
    if (totals.total > remaining + 0.001) {
      return setErr(`Total ${inr(totals.total)} exceeds the remaining creditable amount of ${inr(remaining)}.`);
    }
    setErr("");
    createCn.mutate(
      { id: doc.id, data: { date, reason: reason.trim(), notes: notes.trim(), items: parsedItems } },
      {
        onSuccess: (cn) => {
          qc.invalidateQueries();
          toast({ title: `${cn.number} issued`, description: `Linked to ${doc.number} for ${inr(cn.total)}` });
          onOpenChange(false);
          onCreated?.(cn);
        },
        onError: (e) => setErr(errMsg(e)),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Issue credit note</DialogTitle>
          <DialogDescription>
            Against {doc.number} · {doc.customerName} · remaining creditable <span className="num font-medium">{inr(remaining)}</span>. Original invoice snapshot is not altered.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Credit note date">
              <Input type="date" value={date} min={doc.date} onChange={(e) => setDate(e.target.value)} data-testid="input-credit-note-date" />
            </Field>
            <Field label="Reason">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Sales return or reversal" maxLength={500} data-testid="input-credit-note-reason" />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${reason === r ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Items to credit</span>
              <span className="text-xs text-muted-foreground">Adjust qty or rate for a partial credit note</span>
            </div>
            <div className="divide-y divide-dashed">
              {lines.map((l, idx) => (
                <div key={l.id} className="grid gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_84px_110px_32px] sm:items-center">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{l.name}</div>
                    {l.description && <div className="whitespace-pre-line text-xs text-muted-foreground">{l.description}</div>}
                    {!!l.specifications.length && <div className="text-[11px] text-muted-foreground">{l.specifications.map((specification) => `${specification.name}: ${specification.value}`).join(" · ")}</div>}
                    <div className="text-[11px] text-muted-foreground">
                      {[l.hsn && `HSN ${l.hsn}`, productTaxPreferenceLabel(l.taxPreference), doc.taxType !== "no_gst" && l.taxPreference === "taxable" && `GST ${l.gstRate}%`, Number(l.discountPercent) > 0 && `Disc ${l.discountPercent}%`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    aria-label={`Line ${idx + 1} quantity`}
                    data-testid={`input-cn-qty-${idx}`}
                    className="num"
                    value={l.quantity}
                    onChange={(e) => updateLine(l.id, { quantity: e.target.value })}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label={`Line ${idx + 1} rate`}
                    data-testid={`input-cn-rate-${idx}`}
                    className="num"
                    value={l.rate}
                    onChange={(e) => updateLine(l.id, { rate: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={lines.length <= 1}
                    aria-label="Remove line"
                    onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="num flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-sm">
              <span className="text-muted-foreground">
                Taxable {inr(totals.subtotal)}
                {doc.taxType !== "no_gst" && ` · GST ${inr(totals.cgst + totals.sgst + totals.igst)}`}
              </span>
              <span className="font-semibold" data-testid="text-cn-preview-total">Credit total {inr(totals.total)}</span>
            </div>
          </div>

          <Field label="Notes (optional)">
            <Textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reference to returned goods or refund mode" data-testid="input-credit-note-notes" />
          </Field>

          {err && <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-credit-note-error">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={createCn.isPending} data-testid="button-submit-credit-note">
            {createCn.isPending ? "Issuing…" : `Issue credit note (${inr(totals.total)})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
