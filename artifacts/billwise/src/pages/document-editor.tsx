import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateDocument, useUpdateDocument, useGetDocument, useListCustomers, useListProducts, useGetWorkspace, getGetDocumentQueryKey,
  useCreateDocumentDraft, useGetDocumentDraft, useUpdateDocumentDraft, useIssueDocumentDraft, useGetDocumentPreferences,
  type Customer, type DocumentInputTaxType, type DocumentInputPaymentMode, type DocumentInput, type LineInput, type Product,
  type DocumentDraftData,
} from "@workspace/api-client-react";
import { PageHeader, Panel, LoadingRows, ErrorState, Field } from "@/components/bits";
import { CustomerDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg, inr, previewTotals, getStateTaxLabel, today, TAX_LABEL, MODE_LABEL } from "@/lib/format";
import {
  PAYMENT_TERM_PRESETS, addDaysToIsoDate, hasCustomerShippingDefault, isPaymentTermPreset,
  matchPaymentTermPreset, paymentTermDays, type PaymentTermChoice,
} from "@/lib/payment-terms";
import {
  customerGstTreatmentLabel, isRegisteredCustomer, previewDocumentClass,
  resolveBusinessGstRegistrationType, resolveCustomerGstTreatment,
} from "@/lib/gst-treatment";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Pencil, Plus, Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import { LineRow, UqcDatalist, newLine, nextKey, type Line, type LineKind } from "@/components/editor/line-items";
import { SupplyPanel, TermsPanel, type Supply, type Terms } from "@/components/editor/supply-panel";
import { DocumentTemplatePicker } from "@/components/document-template-picker";
import { UsageAlertBanner } from "@/components/usage-notifications";
import type { DocumentTemplate } from "@workspace/api-zod/plans";
import { productLineDefaults } from "@/lib/product-line";
import { Textarea } from "@/components/ui/textarea";

const HSN_RE = /^(\d{4}|\d{6}|\d{8})$/;
const blankSupply: Supply = { placeOfSupply: "", deliveryDifferent: false, deliveryName: "", deliveryAddress: "", deliveryStateCode: "", reverseCharge: false, hsnRequirement: "four_digit" };
const blankTerms: Terms = { paymentTerms: "", deliveryTerms: "", authorisedSignatory: "", signatoryDesignation: "" };

export default function DocumentEditor() {
  const params = useParams<{ id?: string }>();
  const id = params.id;
  const [location, nav] = useLocation();
  const isDraft = !!id && location.startsWith("/drafts/");
  const isEdit = !!id && !isDraft;
  const sp = new URLSearchParams(useSearch());
  const qc = useQueryClient();
  const { toast } = useToast();
  const existing = useGetDocument(id ?? "", { query: { enabled: isEdit, queryKey: getGetDocumentQueryKey(id ?? "") } });
  const draft = useGetDocumentDraft(id ?? "", { query: { enabled: isDraft } });
  const customers = useListCustomers();
  const products = useListProducts();
  const ws = useGetWorkspace();
  const preferences = useGetDocumentPreferences();
  const create = useCreateDocument();
  const update = useUpdateDocument();
  const createDraft = useCreateDocumentDraft();
  const updateDraft = useUpdateDocumentDraft();
  const issueDraft = useIssueDocumentDraft();

  const [kind, setKind] = useState<"invoice" | "quotation">(sp.get("kind") === "quotation" ? "quotation" : "invoice");
  const [customerId, setCustomerId] = useState(sp.get("customerId") ?? "");
  const [date, setDate] = useState(today());
  const [paymentTerm, setPaymentTerm] = useState<PaymentTermChoice>("net_15");
  const [termTouched, setTermTouched] = useState(false);
  const [dueDate, setDueDate] = useState(today(15));
  const [taxType, setTaxType] = useState<DocumentInputTaxType>("same_state");
  const [taxTouched, setTaxTouched] = useState(false);
  const [inclusive, setInclusive] = useState(false);
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [template, setTemplate] = useState<DocumentTemplate>("standard");
  const [supply, setSupplyState] = useState<Supply>(blankSupply);
  const [posTouched, setPosTouched] = useState(false);
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const [terms, setTermsState] = useState<Terms>(blankTerms);
  const [initialPayment, setInitialPayment] = useState("0");
  const [paymentMode, setPaymentMode] = useState<DocumentInputPaymentMode>("upi");
  const [purchaseOrderNumber, setPurchaseOrderNumber] = useState("");
  const [purchaseOrderDate, setPurchaseOrderDate] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [ewayBillNumber, setEwayBillNumber] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [errorKeys, setErrorKeys] = useState<Set<string>>(new Set());
  const [newCust, setNewCust] = useState(false);
  const [editCust, setEditCust] = useState(false);
  const init = useRef<string | null>(null);
  const appliedInitialCust = useRef<string | null>(null);
  const setSupply = (p: Partial<Supply>) => {
    if ("deliveryDifferent" in p || "deliveryName" in p || "deliveryAddress" in p || "deliveryStateCode" in p) {
      setDeliveryTouched(true);
    }
    setSupplyState((s) => ({ ...s, ...p }));
  };
  const setTerms = (p: Partial<Terms>) => setTermsState((s) => ({ ...s, ...p }));

  function applyCustomerDefaults(target?: Customer, baseDate = date) {
    if (isEdit) return;
    if (!termTouched && kind === "invoice") {
      if (isPaymentTermPreset(target?.defaultPaymentTerms)) {
        setPaymentTerm(target.defaultPaymentTerms);
        setDueDate(addDaysToIsoDate(baseDate, paymentTermDays(target.defaultPaymentTerms)));
      } else {
        setPaymentTerm("net_15");
        setDueDate(addDaysToIsoDate(baseDate, 15));
      }
    }
    if (!deliveryTouched) {
      if (hasCustomerShippingDefault(target)) {
        setSupplyState((s) => ({
          ...s,
          deliveryDifferent: true,
          deliveryName: target?.shippingName?.trim() || target?.name || "",
          deliveryAddress: target?.shippingAddress?.trim() || "",
          deliveryStateCode: target?.shippingStateCode || target?.stateCode || "",
        }));
      } else {
        setSupplyState((s) => ({
          ...s,
          deliveryDifferent: false,
          deliveryName: "",
          deliveryAddress: "",
          deliveryStateCode: "",
        }));
      }
    }
  }

  function handleDateChange(nextDate: string) {
    setDate(nextDate);
    if (kind === "invoice" && paymentTerm !== "custom") {
      setDueDate(addDaysToIsoDate(nextDate, paymentTermDays(paymentTerm)));
    }
  }

  function handlePaymentTermChange(nextTerm: PaymentTermChoice) {
    setTermTouched(true);
    setPaymentTerm(nextTerm);
    if (nextTerm !== "custom") {
      setDueDate(addDaysToIsoDate(date, paymentTermDays(nextTerm)));
    }
  }

  function handleDueDateChange(nextDueDate: string) {
    setDueDate(nextDueDate);
    if (kind === "invoice") {
      setTermTouched(true);
      setPaymentTerm(matchPaymentTermPreset(date, nextDueDate));
    }
  }

  useEffect(() => {
    const d = existing.data;
    if (!d) return;
    if (d.kind === "credit_note") {
      nav(`/documents/${d.id}`);
      return;
    }
    if (init.current !== d.id) {
      init.current = d.id;
      setKind(d.kind); setCustomerId(d.customerId); setDate(d.date); setDueDate(d.dueDate);
      setPaymentTerm(matchPaymentTermPreset(d.date, d.dueDate)); setTermTouched(true);
      setTaxType(d.taxType); setTaxTouched(true); setInclusive(d.inclusive); setNotes(d.notes ?? "");
      setLines(d.items.map((it) => ({
        key: nextKey(), kind: (it.kind ?? "goods") as LineKind, name: it.name, hsn: it.hsn ?? "", unit: it.unit ?? "",
         description: it.description ?? "", specifications: it.specifications ?? [],
        quantity: String(it.quantity), rate: String(it.rate), discountPercent: it.discountPercent ? String(it.discountPercent) : "", gstRate: String(it.gstRate),
        taxPreference: it.taxPreference ?? "taxable",
      })));
      setSupplyState({
        placeOfSupply: d.placeOfSupply ?? "", deliveryDifferent: !!d.deliveryDifferent, deliveryName: d.deliveryName ?? "",
        deliveryAddress: d.deliveryAddress ?? "", deliveryStateCode: d.deliveryStateCode ?? "", reverseCharge: !!d.reverseCharge,
        hsnRequirement: d.hsnRequirement ?? "four_digit",
      });
      setPosTouched(true);
      setDeliveryTouched(true);
      setTemplate(d.presentation?.template ?? "standard");
      setTermsState({ paymentTerms: d.paymentTerms ?? "", deliveryTerms: d.deliveryTerms ?? "", authorisedSignatory: d.authorisedSignatory ?? "", signatoryDesignation: d.signatoryDesignation ?? "" });
       setPurchaseOrderNumber(d.purchaseOrderNumber ?? "");
       setPurchaseOrderDate(d.purchaseOrderDate ?? "");
       setVehicleNumber(d.vehicleNumber ?? "");
       setEwayBillNumber(d.ewayBillNumber ?? "");
       setBankAccountId(d.bankAccountId ?? "");
    }
  }, [existing.data]);

  useEffect(() => {
    const saved = draft.data?.data;
    if (!saved || init.current === `draft:${id}`) return;
    init.current = `draft:${id}`;
    const value = saved as Record<string, unknown>;
    if (value.kind === "invoice" || value.kind === "quotation") setKind(value.kind);
    if (typeof value.customerId === "string") setCustomerId(value.customerId);
    if (typeof value.date === "string") setDate(value.date);
    if (typeof value.dueDate === "string") setDueDate(value.dueDate);
    if (typeof value.paymentTerm === "string") setPaymentTerm(value.paymentTerm as PaymentTermChoice);
    if (typeof value.termTouched === "boolean") setTermTouched(value.termTouched);
    if (typeof value.taxType === "string") setTaxType(value.taxType as DocumentInputTaxType);
    if (typeof value.taxTouched === "boolean") setTaxTouched(value.taxTouched);
    if (typeof value.inclusive === "boolean") setInclusive(value.inclusive);
    if (Array.isArray(value.lines) && value.lines.length) setLines(value.lines as Line[]);
    if (typeof value.notes === "string") setNotes(value.notes);
    if (typeof value.template === "string") setTemplate(value.template as DocumentTemplate);
    if (value.supply && typeof value.supply === "object") setSupplyState(value.supply as Supply);
    if (typeof value.posTouched === "boolean") setPosTouched(value.posTouched);
    if (typeof value.deliveryTouched === "boolean") setDeliveryTouched(value.deliveryTouched);
    if (value.terms && typeof value.terms === "object") setTermsState(value.terms as Terms);
    if (typeof value.initialPayment === "string") setInitialPayment(value.initialPayment);
    if (typeof value.paymentMode === "string") setPaymentMode(value.paymentMode as DocumentInputPaymentMode);
    if (typeof value.purchaseOrderNumber === "string") setPurchaseOrderNumber(value.purchaseOrderNumber);
    if (typeof value.purchaseOrderDate === "string") setPurchaseOrderDate(value.purchaseOrderDate);
    if (typeof value.vehicleNumber === "string") setVehicleNumber(value.vehicleNumber);
    if (typeof value.ewayBillNumber === "string") setEwayBillNumber(value.ewayBillNumber);
    if (typeof value.bankAccountId === "string") setBankAccountId(value.bankAccountId);
  }, [draft.data, id]);

  const biz = ws.data?.business;
  const hasProTools = biz?.plan === "pro";
  const bizState = biz?.stateCode;
  const bizGstin = biz?.gstin;
  const bizReg = resolveBusinessGstRegistrationType(biz);
  const canChargeGst = bizReg === "regular";
  const cust = customers.data?.find((c) => c.id === customerId);
  const buyerRegistered = isRegisteredCustomer(cust);
  const noGst = taxType === "no_gst";

  // Apply defaults once when a new document starts with a pre-selected customerId query param
  useEffect(() => {
    if (isEdit || !cust || appliedInitialCust.current === cust.id) return;
    appliedInitialCust.current = cust.id;
    applyCustomerDefaults(cust);
  }, [isEdit, cust]);

  // POS suggestion from customer state until user overrides
  useEffect(() => {
    if (posTouched) return;
    setSupplyState((s) => ({ ...s, placeOfSupply: cust?.stateCode ?? "" }));
  }, [cust?.stateCode, posTouched]);

  // Tax type suggestion from POS vs business state (until user overrides)
  const pos = supply.placeOfSupply;
  useEffect(() => {
    if (!canChargeGst) {
      if (taxType !== "no_gst") setTaxType("no_gst");
      return;
    }
    if (taxTouched) return;
    if (!bizGstin) { setTaxType("no_gst"); return; }
    if (pos && bizState) setTaxType(pos === bizState ? "same_state" : "interstate");
  }, [pos, bizState, bizGstin, canChargeGst, taxTouched, taxType]);

  // Keep catalog defaults aligned if the place-of-supply selection changes after item selection.
  useEffect(() => {
    setLines((current) => current.map((line) => {
      if (!line.productId || line.gstRateOverridden) return line;
      const rate = taxType === "interstate" ? line.interGstRate : line.intraGstRate;
      return rate === undefined ? line : { ...line, gstRate: rate };
    }));
  }, [taxType]);

  // Guards: B2C exemption not for registered buyers; RCM forces exclusive and needs GST
  useEffect(() => { if (buyerRegistered && supply.hsnRequirement === "b2c_exempt") setSupply({ hsnRequirement: "four_digit" }); }, [buyerRegistered, supply.hsnRequirement]);
  useEffect(() => { if (noGst && supply.reverseCharge) setSupply({ reverseCharge: false }); }, [noGst, supply.reverseCharge]);
  useEffect(() => { if (supply.reverseCharge && inclusive) setInclusive(false); }, [supply.reverseCharge, inclusive]);

  const items: LineInput[] = useMemo(() => lines.map((l) => ({
    kind: l.kind, name: l.name.trim(), hsn: l.hsn.trim(), unit: l.unit.trim(),
    ...(biz?.plan === "pro" || isEdit || isDraft ? {
      ...(l.description.trim() ? { description: l.description.trim() } : {}),
      ...(l.specifications.some((specification) => specification.name.trim() || specification.value.trim())
        ? { specifications: l.specifications.filter((specification) => specification.name.trim() || specification.value.trim()) }
        : {}),
    } : {}),
    quantity: Number(l.quantity), rate: Number(l.rate), discountPercent: Number(l.discountPercent || 0),
    gstRate: noGst || l.taxPreference !== "taxable" ? 0 : Number(l.gstRate),
    taxPreference: l.taxPreference,
  })), [biz?.plan, isEdit, lines, noGst]);
  const rcm = supply.reverseCharge && !noGst;
  const t = previewTotals(items, taxType, inclusive && !rcm, rcm);
  const docClassPreview = previewDocumentClass({ kind, taxType, items, business: biz, customer: cust });
  const stateLabel = getStateTaxLabel(pos || cust?.stateCode || "");
  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const isGstInvoice = kind === "invoice" && !noGst;
  const isCompositionInvoice = kind === "invoice" && bizReg === "composition";
  const needBuyerAddress = isGstInvoice && (buyerRegistered || t.subtotal >= 50000);
  const missingBizGstin = (!noGst || bizReg === "composition") && !bizGstin;
  const missingBizAddr = (isGstInvoice || isCompositionInvoice) && !biz?.address?.trim();
  const missingBuyerAddr = !!cust && needBuyerAddress && !cust.address?.trim();

  function save() {
    const e: string[] = [];
    const keys = new Set<string>();
    if (missingBizGstin) e.push(bizReg === "composition" ? "Add your GSTIN in business settings before issuing a Bill of Supply." : "Add your GSTIN in business settings before charging GST, or choose No GST.");
    if (missingBizAddr) e.push(bizReg === "composition" ? "Add your business address in business settings before issuing a Bill of Supply." : "Add your business address in business settings for a GST invoice.");
    if (bizReg === "composition" && pos && bizState && pos !== bizState) e.push("Composition scheme businesses cannot make inter-state outward supplies.");
    if (docClassPreview.warning) e.push(docClassPreview.warning);
    if (!customerId) e.push("Choose a customer.");
    if (!noGst && !/^\d{2}$/.test(pos)) e.push("Choose the place of supply.");
    if (missingBuyerAddr) e.push(buyerRegistered ? "Registered buyer needs a billing address. Use Edit customer." : "Buyer address is required when the taxable value is Rs 50,000 or more. Use Edit customer.");
    if (supply.deliveryDifferent) {
      if (!supply.deliveryName.trim()) e.push("Enter the delivery name.");
      if (!supply.deliveryAddress.trim()) e.push("Enter the delivery address.");
      if (!supply.deliveryStateCode) e.push("Choose the delivery state.");
    }
    if (buyerRegistered && supply.hsnRequirement === "b2c_exempt") e.push("B2C HSN exemption cannot be used for a GST-registered buyer.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) e.push("Set both dates.");
    else if (dueDate < date) e.push(`${kind === "quotation" ? "Valid-till" : "Due"} date cannot be before the document date.`);
    const minHsn = supply.hsnRequirement === "six_digit" ? 6 : supply.hsnRequirement === "four_digit" ? 4 : 0;
    items.forEach((it, i) => {
      const n = `Line ${i + 1}`;
      const bad = (f: string, m: string) => { e.push(`${n}: ${m}`); keys.add(`${i}:${f}`); };
      if (!it.name) bad("name", "name is required.");
      if (!(it.quantity > 0)) bad("qty", "quantity must be above zero.");
      if (!(it.rate >= 0) || lines[i].rate === "") bad("rate", "enter a rate.");
      const dp = it.discountPercent ?? 0;
      if (!(dp >= 0 && dp <= 100)) bad("disc", "discount must be 0 to 100%.");
      if (biz?.plan === "pro" && lines[i].specifications.some((specification) =>
        Boolean(specification.name.trim()) !== Boolean(specification.value.trim()))) {
        bad("details", "each specification needs both a name and a value.");
      }
      if (!noGst && (!(it.gstRate >= 0 && it.gstRate <= 100) || lines[i].gstRate === "")) bad("gst", "GST rate must be 0 to 100%.");
      if (it.hsn && !HSN_RE.test(it.hsn)) bad("hsn", "HSN/SAC must be 4, 6 or 8 digits.");
      else if (isGstInvoice && minHsn && (it.hsn?.length ?? 0) < minHsn) bad("hsn", `HSN/SAC of at least ${minHsn} digits is required.`);
      if (isGstInvoice && it.kind === "goods" && !it.unit) bad("unit", "unit (UQC) is required for goods.");
    });
    const ip = kind === "quotation" || isEdit ? 0 : Number(initialPayment || 0);
    if (!(ip >= 0)) e.push("Initial payment cannot be negative.");
    if (ip > t.total + 0.001) e.push("Initial payment cannot exceed the total.");
    setErrors(e); setErrorKeys(keys);
    if (e.length) return;
    const dd = supply.deliveryDifferent;
    const data: DocumentInput = {
      template,
      kind, customerId, date, dueDate, taxType, inclusive: inclusive && !rcm, items, notes,
      placeOfSupply: pos, reverseCharge: rcm, hsnRequirement: supply.hsnRequirement,
      deliveryDifferent: dd, deliveryName: dd ? supply.deliveryName.trim() : "", deliveryAddress: dd ? supply.deliveryAddress.trim() : "", deliveryStateCode: dd ? supply.deliveryStateCode : "",
      paymentTerms: terms.paymentTerms.trim(), deliveryTerms: terms.deliveryTerms.trim(),
      authorisedSignatory: terms.authorisedSignatory.trim(), signatoryDesignation: terms.signatoryDesignation.trim(),
      initialPayment: ip, ...(ip > 0 ? { paymentMode } : {}),
      ...(biz?.plan === "pro" || isEdit || isDraft ? {
        ...(purchaseOrderNumber.trim() ? { purchaseOrderNumber: purchaseOrderNumber.trim() } : {}),
        ...(purchaseOrderDate ? { purchaseOrderDate } : {}),
        ...(vehicleNumber.trim() ? { vehicleNumber: vehicleNumber.trim() } : {}),
        ...(ewayBillNumber.trim() ? { ewayBillNumber: ewayBillNumber.trim() } : {}),
        ...(bankAccountId ? { bankAccountId } : {}),
      } : {}),
    };
    const opts = {
      onSuccess: (d: { id: string; number: string }) => { qc.invalidateQueries(); toast({ title: isEdit ? "Saved" : `${d.number} created` }); nav(`/documents/${d.id}`); },
      onError: (err: unknown) => setErrors([errMsg(err)]),
    };
    if (isDraft) {
      issueDraft.mutate({ id: id!, data }, opts);
    } else if (isEdit) update.mutate({ id: id!, data }, opts);
    else create.mutate({ data }, opts);
  }

  function saveDraft() {
    const draftData: DocumentDraftData = {
      kind, customerId, date, paymentTerm, termTouched, dueDate, taxType, taxTouched,
      inclusive, lines, notes, template, supply, posTouched, deliveryTouched, terms,
      initialPayment, paymentMode, purchaseOrderNumber, purchaseOrderDate, vehicleNumber,
      ewayBillNumber, bankAccountId,
    };
    setErrors([]);
    const body = { kind, data: draftData };
    const onSuccess = (saved: { id: string }) => {
      qc.invalidateQueries();
      toast({ title: "Draft saved", description: "No invoice or quotation number has been assigned yet." });
      if (!isDraft) nav(`/drafts/${saved.id}/edit`);
    };
    const onError = (err: unknown) => setErrors([errMsg(err)]);
    if (isDraft) updateDraft.mutate({ id: id!, data: body }, { onSuccess, onError });
    else createDraft.mutate({ data: body }, { onSuccess, onError });
  }

  if (isDraft && draft.isLoading) return <Panel><LoadingRows rows={8} /></Panel>;
  if (isDraft && (draft.isError || !draft.data)) return <Panel><ErrorState message={errMsg(draft.error)} onRetry={() => draft.refetch()} /></Panel>;
  if (isEdit && existing.isLoading) return <Panel><LoadingRows rows={8} /></Panel>;
  if (isEdit && existing.isError) return <Panel><ErrorState message={errMsg(existing.error)} onRetry={() => existing.refetch()} /></Panel>;
  const pending = create.isPending || update.isPending || createDraft.isPending || updateDraft.isPending || issueDraft.isPending;
  const label = kind === "quotation" ? "quotation" : "invoice";
  const Row = ({ k, v, id: tid }: { k: string; v: number; id?: string }) => (
    <div className="flex justify-between"><dt className="font-sans text-muted-foreground">{k}</dt><dd data-testid={tid}>{inr(v)}</dd></div>
  );
  const taxSum = t.cgst + t.sgst + t.igst;

  return (
    <>
      <UqcDatalist />
      <DocumentTemplatePicker value={template} onChange={setTemplate} locked={isEdit} />
      <Link href={isDraft ? "/drafts" : isEdit ? `/documents/${id}` : kind === "quotation" ? "/quotations" : "/invoices"} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Back</Link>
      <PageHeader eyebrow={isDraft ? "Saved draft" : isEdit ? existing.data?.number : "New document"} title={isDraft ? `Resume ${label}` : isEdit ? `Edit ${label}` : `New ${label}`}>
        {!isEdit && (
          <div className="flex rounded-md border bg-muted p-1">
            {(["invoice", "quotation"] as const).map((x) => (
              <button key={x} onClick={() => setKind(x)} data-testid={`toggle-kind-${x}`} className={cn("rounded px-3 py-1 text-sm capitalize transition-all", kind === x ? "bg-card shadow-sm font-semibold" : "text-muted-foreground")}>{x}</button>
            ))}
          </div>
        )}
      </PageHeader>

      {!isEdit && !isDraft && <UsageAlertBanner kind={kind} businessId={biz?.id} className="mb-4" />}
      {isDraft && !hasProTools && <div className="mb-4 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
        Your Pro access has ended. You can issue this draft on Free if you remove any Pro-only product details and options, or upgrade to keep using Pro tools. The saved draft is not deleted.
      </div>}
      {isDraft && <div className="mb-4 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm">
        This is a saved draft. It has no final document number and does not count toward invoice or quotation reports until issued.
      </div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {(missingBizGstin || missingBizAddr) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm" data-testid="text-business-missing">
              <span>{missingBizGstin ? "Your business GSTIN is missing, so GST cannot be charged." : "Your business address is missing, which a GST invoice needs."}</span>
              <Link href="/settings" className="font-semibold text-primary hover:underline" data-testid="link-business-settings">Open business settings</Link>
            </div>
          )}
          <Panel className={cn("grid gap-4 p-5", kind === "invoice" ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
            <div className={kind === "invoice" ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-3"}>
              <Field label="Customer">
                <div className="flex min-w-0 flex-wrap gap-2 sm:flex-nowrap">
                  <Select
                    value={customerId}
                    onValueChange={(v) => {
                      if (v === "__new__") {
                        setNewCust(true);
                        return;
                      }
                      setCustomerId(v);
                      appliedInitialCust.current = v;
                      applyCustomerDefaults(customers.data?.find((c) => c.id === v));
                    }}
                  >
                    <SelectTrigger className="min-w-0 flex-1 basis-full sm:basis-0" data-testid="select-customer"><SelectValue placeholder={customers.isLoading ? "Loading..." : "Select or add a customer"} /></SelectTrigger>
                    <SelectContent>
                      {(customers.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.stateCode ? ` · ${c.stateCode}` : ""}</SelectItem>)}
                      <SelectItem value="__new__" className="font-medium text-primary" data-testid="option-add-customer-inline">+ Add new customer</SelectItem>
                    </SelectContent>
                  </Select>
                  {cust && <Button type="button" variant="outline" onClick={() => setEditCust(true)} data-testid="button-edit-customer-inline"><Pencil className="h-4 w-4" />Edit</Button>}
                  <Button type="button" variant="outline" onClick={() => setNewCust(true)} data-testid="button-add-customer-inline"><Plus className="h-4 w-4" />New</Button>
                </div>
              </Field>
              {cust && (
                <p className={cn("mt-1.5 text-xs", missingBuyerAddr ? "text-destructive" : "text-muted-foreground")} data-testid="text-customer-summary">
                  {customerGstTreatmentLabel(resolveCustomerGstTreatment(cust))}{cust.gstin ? ` · GSTIN ${cust.gstin}` : ""} · {cust.address?.trim() ? cust.address : "No billing address"}
                  {missingBuyerAddr && " (required for this invoice)"}
                </p>
              )}
            </div>
            <Field label="Date"><Input type="date" value={date} onChange={(e) => handleDateChange(e.target.value)} data-testid="input-date" /></Field>
            {kind === "invoice" && (
              <Field label="Payment terms">
                <Select value={paymentTerm} onValueChange={(v) => handlePaymentTermChange(v as PaymentTermChoice)}>
                  <SelectTrigger data-testid="select-payment-terms"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERM_PRESETS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label={kind === "quotation" ? "Valid till" : "Due date"}><Input type="date" value={dueDate} onChange={(e) => handleDueDateChange(e.target.value)} data-testid="input-due-date" /></Field>
            <Field label="Tax">
              <Select value={taxType} disabled={!canChargeGst} onValueChange={(v) => { setTaxType(v as DocumentInputTaxType); setTaxTouched(true); }}>
                <SelectTrigger data-testid="select-tax-type"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(TAX_LABEL).map(([v, l]) => <SelectItem key={v} value={v} disabled={!canChargeGst && v !== "no_gst"}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {!canChargeGst ? (
              <p className={cn("text-xs text-muted-foreground", kind === "invoice" ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-3")} data-testid="text-business-gst-mode">
                {bizReg === "composition"
                  ? "Composition scheme business: invoices are issued as a Bill of Supply without collecting GST (intra-state only)."
                  : "Unregistered business: invoices are issued without GST. Update Business settings if you register for GST."}
              </p>
            ) : pos && bizState && !taxTouched && (
              <p className={cn("text-xs text-muted-foreground", kind === "invoice" ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-3")}>Suggested from states: business {bizState}, place of supply {pos}.</p>
            )}
          </Panel>

          {(hasProTools || isEdit || isDraft) && (
            <Panel title="Business references and bank account">
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Purchase order number"><Input maxLength={60} value={purchaseOrderNumber} onChange={(e) => setPurchaseOrderNumber(e.target.value)} data-testid="input-purchase-order-number" /></Field>
                <Field label="Purchase order date"><Input type="date" value={purchaseOrderDate} onChange={(e) => setPurchaseOrderDate(e.target.value)} data-testid="input-purchase-order-date" /></Field>
                <Field label="Vehicle / LR number"><Input maxLength={60} value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} data-testid="input-vehicle-number" /></Field>
                <Field label="E-way bill reference"><Input maxLength={60} value={ewayBillNumber} onChange={(e) => setEwayBillNumber(e.target.value)} data-testid="input-eway-bill-reference" /></Field>
                <Field label="Bank account for this document">
                  <Select value={bankAccountId || "__default__"} onValueChange={(value) => setBankAccountId(value === "__default__" ? "" : value)}>
                    <SelectTrigger data-testid="select-document-bank-account"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__default__">Use business default</SelectItem>
                      {(preferences.data?.bankAccounts ?? []).map((account) => (
                        <SelectItem key={account.id} value={account.id}>{account.label}{account.bankName ? ` · ${account.bankName}` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <p className="self-end text-xs text-muted-foreground">E-way bill references are entered manually. VianEasy does not generate or verify e-way bills.</p>
              </div>
            </Panel>
          )}

          <Panel title="Items" action={
            <label className="flex items-center gap-2 text-xs"><Switch checked={inclusive && !rcm} onCheckedChange={setInclusive} data-testid="switch-inclusive" disabled={noGst || rcm} />Rates include GST</label>
          }>
            <div className="divide-y divide-dashed">
              {lines.map((l, i) => (
                <LineRow key={l.key} line={l} index={i} noGst={noGst} canRemove={lines.length > 1} errorKeys={errorKeys}
                  products={products.data ?? []} productsLoading={products.isLoading} productsError={products.isError} retryProducts={() => products.refetch()}
                  onSelectProduct={(product: Product) => setLine(l.key, productLineDefaults(product, taxType))}
                  hasPro={biz?.plan === "pro" || isDraft}
                  onChange={(p) => setLine(l.key, { ...p, ...(p.gstRate !== undefined ? { gstRateOverridden: true } : {}) })} onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
              ))}
            </div>
            <div className="flex flex-wrap gap-1 border-t px-4 py-3">
              <Button type="button" variant="ghost" size="sm" disabled={lines.length >= 100} onClick={() => setLines((ls) => [...ls, newLine()])} data-testid="button-add-line"><Plus className="h-4 w-4" />Add line</Button>
              <Button type="button" variant="ghost" size="sm" disabled={lines.length >= 100} onClick={() => setLines((ls) => [...ls, newLine("charge")])} data-testid="button-add-charge"><Truck className="h-4 w-4" />Add freight / other charge</Button>
            </div>
          </Panel>

          <SupplyPanel v={supply} set={setSupply} posSuggestion={cust?.stateCode} posTouched={posTouched}
            onPosChange={(v) => { setPosTouched(true); setSupply({ placeOfSupply: v }); }}
            buyerRegistered={buyerRegistered} noGst={noGst} isInvoice={kind === "invoice"} />

          {hasProTools && (preferences.data?.termsPresets.length ?? 0) > 0 && (
            <Panel title="Reusable terms">
              <div className="p-5">
                <Field label="Apply saved terms">
                  <Select value="__manual__" onValueChange={(value) => {
                    const preset = preferences.data?.termsPresets.find((item) => item.id === value);
                    if (preset) setTerms({ paymentTerms: preset.paymentTerms, deliveryTerms: preset.deliveryTerms });
                  }}>
                    <SelectTrigger data-testid="select-terms-preset"><SelectValue placeholder="Choose a preset" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__manual__">Keep current wording</SelectItem>
                      {preferences.data?.termsPresets.map((preset) => <SelectItem key={preset.id} value={preset.id}>{preset.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </Panel>
          )}
          <TermsPanel v={terms} set={setTerms} notes={notes} setNotes={setNotes} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:h-fit">
          <Panel className="p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Preview totals</div>
              <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold text-foreground" data-testid="text-preview-doc-class">{docClassPreview.label}</span>
            </div>
            {docClassPreview.warning && (
              <p className="mt-2 rounded border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive" data-testid="text-doc-class-warning">
                {docClassPreview.warning}
              </p>
            )}
            <dl className="num mt-3 space-y-1.5 text-sm">
              {t.discountTotal > 0 && <Row k="Discount" v={-t.discountTotal} id="text-preview-discount" />}
              <Row k="Taxable" v={t.subtotal} />
              {taxType === "same_state" && <><Row k="CGST" v={t.cgst} /><Row k={stateLabel} v={t.sgst} /></>}
              {taxType === "interstate" && <Row k="IGST" v={t.igst} />}
              <div className="flex justify-between border-t-2 border-foreground/80 pt-2 text-lg font-semibold"><dt className="font-sans">{rcm ? "Payable" : "Total"}</dt><dd data-testid="text-preview-total">{inr(t.total)}</dd></div>
            </dl>
            {rcm && (
              <p className="mt-2 rounded border px-2 py-1.5 text-[11px] text-muted-foreground" data-testid="text-rcm-note">
                Reverse charge: tax of {inr(taxSum)} is shown on the document but payable by the buyer directly to the government, so it is not included in the payable amount.
              </p>
            )}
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
          {!isEdit && hasProTools && <Button className="w-full" variant="outline" onClick={saveDraft} disabled={pending} data-testid="button-save-draft">{pending ? "Saving…" : isDraft ? "Save draft changes" : "Save as draft"}</Button>}
          <Button className="w-full" size="lg" onClick={save} disabled={pending} data-testid={isDraft ? "button-issue-draft" : "button-save-document"}>
            {pending ? "Saving…" : isDraft ? `Issue ${label}` : isEdit ? "Save changes" : `Create ${label}`}
          </Button>
        </aside>
      </div>
      <CustomerDialog
        open={newCust}
        onOpenChange={setNewCust}
        onSaved={(c) => {
          setCustomerId(c.id);
          appliedInitialCust.current = c.id;
          applyCustomerDefaults(c);
        }}
      />
      <CustomerDialog
        open={editCust}
        onOpenChange={setEditCust}
        customer={cust ?? null}
        onSaved={(c) => {
          if (!isEdit) applyCustomerDefaults(c);
        }}
      />
    </>
  );
}
