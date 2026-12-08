import { useState } from "react";
import {
  useGetGstReturnReport,
  type GstHsnSummaryRow,
  type GstReturnDocument,
  type GstReturnSummaryRow,
} from "@workspace/api-client-react";
import { Panel, LoadingRows, ErrorState } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { downloadCsv, errMsg, fmtDate, inr } from "@/lib/format";
import { Download, Info } from "lucide-react";

const sections = [
  { id: "transaction-summary", label: "Transaction Summary" },
  { id: "hsn", label: "HSN" },
  { id: "nil", label: "Nil" },
  { id: "b2cs", label: "B2CS" },
  { id: "documents-issued", label: "Documents Issued" },
] as const;

const classificationLabel: Record<string, string> = {
  b2b: "B2B",
  b2cl: "B2C Large",
  b2cs: "B2CS",
  nil_exempt_non_gst: "Nil / exempt / non-GST",
  out_of_scope: "Out of scope",
  unclassified: "Needs review",
};

function Amount({ value, testId }: { value: number; testId: string }) {
  return <span className="num whitespace-nowrap" data-testid={testId}>{inr(value)}</span>;
}

function EmptyTableRow({ columns }: { columns: number }) {
  return (
    <tr>
      <td colSpan={columns} className="px-4 py-8 text-center text-sm text-muted-foreground" data-testid="text-gst-report-empty">
        No issued records for this section and month.
      </td>
    </tr>
  );
}

function SummaryTable({ rows, prefix }: { rows: GstReturnSummaryRow[]; prefix: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <th className="px-4 py-3">Category</th>
            <th className="px-3 py-3 text-right">Documents</th>
            <th className="px-3 py-3 text-right">Taxable value</th>
            <th className="px-3 py-3 text-right">CGST</th>
            <th className="px-3 py-3 text-right">SGST / UTGST</th>
            <th className="px-3 py-3 text-right">IGST</th>
            <th className="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyTableRow columns={7} /> : rows.map((row) => (
            <tr key={row.key} className="border-b border-dashed last:border-0" data-testid={`row-${prefix}-${row.key}`}>
              <th scope="row" className="px-4 py-3 text-left font-medium">{row.label}</th>
              <td className="num px-3 py-3 text-right">{row.count}</td>
              <td className="px-3 py-3 text-right"><Amount value={row.taxable} testId={`value-${prefix}-${row.key}-taxable`} /></td>
              <td className="px-3 py-3 text-right"><Amount value={row.cgst} testId={`value-${prefix}-${row.key}-cgst`} /></td>
              <td className="px-3 py-3 text-right"><Amount value={row.sgst} testId={`value-${prefix}-${row.key}-sgst`} /></td>
              <td className="px-3 py-3 text-right"><Amount value={row.igst} testId={`value-${prefix}-${row.key}-igst`} /></td>
              <td className="px-4 py-3 text-right font-medium"><Amount value={row.total} testId={`value-${prefix}-${row.key}-total`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HsnTable({ rows }: { rows: GstHsnSummaryRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <th className="px-4 py-3">HSN / SAC</th>
            <th className="px-3 py-3">Description</th>
            <th className="px-3 py-3">UQC</th>
            <th className="px-3 py-3 text-right">Quantity</th>
            <th className="px-3 py-3">Recipient</th>
            <th className="px-3 py-3 text-right">Rate</th>
            <th className="px-3 py-3 text-right">Taxable value</th>
            <th className="px-4 py-3 text-right">Tax</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyTableRow columns={8} /> : rows.map((row, index) => (
            <tr key={`${row.hsn}-${row.recipientGroup}-${row.rate}-${index}`} className="border-b border-dashed last:border-0" data-testid={`row-hsn-${index}`}>
              <th scope="row" className="px-4 py-3 text-left font-mono text-xs font-semibold">{row.hsn}</th>
              <td className="max-w-56 truncate px-3 py-3">{row.description}</td>
              <td className="px-3 py-3 text-muted-foreground">{row.unit}</td>
              <td className="num px-3 py-3 text-right">{row.quantity}</td>
              <td className="px-3 py-3">{row.recipientGroup.toUpperCase()}</td>
              <td className="num px-3 py-3 text-right">{row.rate}%</td>
              <td className="px-3 py-3 text-right"><Amount value={row.taxable} testId={`value-hsn-${index}-taxable`} /></td>
              <td className="px-4 py-3 text-right"><Amount value={row.cgst + row.sgst + row.igst} testId={`value-hsn-${index}-tax`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DocumentsTable({ rows }: { rows: GstReturnDocument[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            <th className="px-4 py-3">Document</th>
            <th className="px-3 py-3">Date</th>
            <th className="px-3 py-3">Customer</th>
            <th className="px-3 py-3">GSTIN</th>
            <th className="px-3 py-3">Type</th>
            <th className="px-3 py-3 text-right">Taxable value</th>
            <th className="px-3 py-3 text-right">Tax</th>
            <th className="px-4 py-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyTableRow columns={8} /> : rows.map((doc) => (
            <tr key={doc.id} className="border-b border-dashed last:border-0" data-testid={`row-issued-${doc.id}`}>
              <th scope="row" className="px-4 py-3 text-left font-medium">{doc.number}</th>
              <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{fmtDate(doc.date)}</td>
              <td className="max-w-44 truncate px-3 py-3">{doc.customerName}</td>
              <td className="px-3 py-3 font-mono text-xs">{doc.customerGstin || "—"}</td>
              <td className="px-3 py-3">{classificationLabel[doc.classification] ?? doc.classification}</td>
              <td className="px-3 py-3 text-right"><Amount value={doc.taxable} testId={`value-issued-${doc.id}-taxable`} /></td>
              <td className="px-3 py-3 text-right"><Amount value={doc.cgst + doc.sgst + doc.igst} testId={`value-issued-${doc.id}-tax`} /></td>
              <td className="px-4 py-3 text-right font-medium"><Amount value={doc.total} testId={`value-issued-${doc.id}-total`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GstReportSection({ month }: { month: string }) {
  const [section, setSection] = useState<(typeof sections)[number]["id"]>("transaction-summary");
  const reportQuery = useGetGstReturnReport({ month });
  const report = reportQuery.data;
  const restricted = !!report && !report.applicable;

  function exportSection() {
    if (!report) return;
    const suffix = report.month;
    if (section === "transaction-summary") {
      downloadCsv(`vianeasy-gstr1-summary-${suffix}.csv`, [
        ["Category", "Documents", "Taxable value", "CGST", "SGST/UTGST", "IGST", "Total"],
        ...report.gstr1.transactionSummary.map((row) => [row.label, row.count, row.taxable, row.cgst, row.sgst, row.igst, row.total]),
      ]);
    } else if (section === "hsn") {
      downloadCsv(`vianeasy-gstr1-hsn-${suffix}.csv`, [
        ["HSN/SAC", "Description", "UQC", "Quantity", "Recipient", "Rate", "Taxable value", "CGST", "SGST/UTGST", "IGST", "Total"],
        ...report.gstr1.hsnSummary.map((row) => [row.hsn, row.description, row.unit, row.quantity, row.recipientGroup, row.rate, row.taxable, row.cgst, row.sgst, row.igst, row.total]),
      ]);
    } else if (section === "nil") {
      downloadCsv(`vianeasy-gstr1-nil-${suffix}.csv`, [
        ["Supply category", "Documents", "Taxable value", "CGST", "SGST/UTGST", "IGST", "Total"],
        ...report.gstr1.nilSummary.map((row) => [row.label, row.count, row.taxable, row.cgst, row.sgst, row.igst, row.total]),
      ]);
    } else if (section === "b2cs") {
      downloadCsv(`vianeasy-gstr1-b2cs-${suffix}.csv`, [
        ["Place of supply and rate", "Documents", "Taxable value", "CGST", "SGST/UTGST", "IGST", "Total"],
        ...report.gstr1.b2cs.map((row) => [row.label, row.count, row.taxable, row.cgst, row.sgst, row.igst, row.total]),
      ]);
    } else {
      downloadCsv(`vianeasy-gstr1-documents-${suffix}.csv`, [
        ["Document", "Date", "Customer", "GSTIN", "Treatment", "Classification", "Place of supply", "Taxable value", "CGST", "SGST/UTGST", "IGST", "Total"],
        ...report.gstr1.documentsIssued.map((doc) => [
          doc.number, doc.date, doc.customerName, doc.customerGstin ?? "", doc.customerTreatment,
          classificationLabel[doc.classification] ?? doc.classification, doc.placeOfSupply,
          doc.taxable, doc.cgst, doc.sgst, doc.igst, doc.total,
        ]),
      ]);
    }
  }

  const selectedLabel = sections.find((item) => item.id === section)?.label ?? "Transaction Summary";

  return (
    <>
      {reportQuery.isLoading ? (
        <Panel><LoadingRows rows={6} /></Panel>
      ) : reportQuery.isError || !report ? (
        <Panel><ErrorState message={errMsg(reportQuery.error)} onRetry={() => reportQuery.refetch()} /></Panel>
      ) : restricted ? (
        <Panel className="p-5" data-testid="status-gst-report-not-applicable">
          <h2 className="font-semibold">GST reports are available for Regular GST businesses</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            This report is available only for a business with a Regular GST registration. Your current registration is {report.registrationType}.
          </p>
          {report.scopeWarnings.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              {report.scopeWarnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          )}
        </Panel>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="outline" onClick={exportSection} disabled={restricted} data-testid="button-export-gst-section">
              <Download className="h-4 w-4" />Export {selectedLabel}
            </Button>
          </div>
          <div className="flex items-start gap-3 rounded-lg border bg-muted/35 px-4 py-3" data-testid="status-gst-review-only">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium">Review your issued records before using them for GST returns.</p>
              <p className="mt-1 text-xs text-muted-foreground">This page summarizes saved billing records for review. Cancelled documents and quotations are excluded.</p>
              {report.scopeWarnings.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-primary">View important details ({report.scopeWarnings.length})</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                    {report.scopeWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </details>
              )}
            </div>
          </div>

          <Tabs value={section} onValueChange={(value) => setSection(value as typeof section)} className="space-y-4">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-5" aria-label="GST report sections">
              {sections.map((item) => (
                <TabsTrigger key={item.id} value={item.id} className="min-h-9 px-2 text-xs" data-testid={`tab-gst-${item.id}`}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="transaction-summary">
              <Panel title="Transaction Summary">
                <SummaryTable rows={report.gstr1.transactionSummary} prefix="transaction" />
              </Panel>
            </TabsContent>
            <TabsContent value="hsn">
              <Panel title="HSN">
                <HsnTable rows={report.gstr1.hsnSummary} />
              </Panel>
            </TabsContent>
            <TabsContent value="nil">
              <Panel title="Nil">
                <p className="px-4 pb-3 text-xs text-muted-foreground">Non-Taxable items combine nil-rated and exempt supplies. Review this classification before using the figures.</p>
                <SummaryTable rows={report.gstr1.nilSummary} prefix="nil" />
              </Panel>
            </TabsContent>
            <TabsContent value="b2cs">
              <Panel title="B2CS">
                <SummaryTable rows={report.gstr1.b2cs} prefix="b2cs" />
              </Panel>
            </TabsContent>
            <TabsContent value="documents-issued">
              <Panel title="Documents Issued">
                <DocumentsTable rows={report.gstr1.documentsIssued} />
              </Panel>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </>
  );
}
