import type { Knex } from "knex";
import type { BankAccountSnapshot, DocumentPreferences } from "@workspace/api-zod";
import { BillingError } from "./billing-math";
import { resolveEntitlement } from "./plan-entitlements";

type DocumentKind = "invoice" | "quotation" | "credit_note";
type NumberedBusiness = { id: string; data: string };

export const DEFAULT_DOCUMENT_PREFERENCES: Omit<DocumentPreferences, "plan"> = {
  bankAccounts: [],
  termsPresets: [],
  numbering: {
    invoicePrefix: "INV",
    quotationPrefix: "QT",
    creditNotePrefix: "CN",
    financialYear: false,
    startNumber: 1,
  },
  whatsappTemplates: {
    invoice: "Hello {customer}, here is invoice {invoice} for {amount}. {link}",
    reminder: "Hello {customer}, a payment of {amount} is due for invoice {invoice}. {link}",
  },
};

export function documentPreferences(data: Record<string, unknown>): Omit<DocumentPreferences, "plan"> {
  const saved = data._documentPreferences as Partial<DocumentPreferences> | undefined;
  return {
    ...DEFAULT_DOCUMENT_PREFERENCES,
    ...saved,
    bankAccounts: saved?.bankAccounts ?? DEFAULT_DOCUMENT_PREFERENCES.bankAccounts,
    termsPresets: saved?.termsPresets ?? DEFAULT_DOCUMENT_PREFERENCES.termsPresets,
    numbering: { ...DEFAULT_DOCUMENT_PREFERENCES.numbering, ...saved?.numbering },
    whatsappTemplates: { ...DEFAULT_DOCUMENT_PREFERENCES.whatsappTemplates, ...saved?.whatsappTemplates },
  };
}

export function resolveBankAccountSnapshot(
  businessData: Record<string, unknown>,
  accountId?: string,
): BankAccountSnapshot | null {
  if (!accountId) return null;
  const saved = documentPreferences(businessData).bankAccounts.find((account) => account.id === accountId);
  if (saved) {
    return {
      label: saved.label,
      accountHolder: saved.accountHolder ?? "",
      bankName: saved.bankName ?? "",
      accountNumber: saved.accountNumber ?? "",
      ifsc: saved.ifsc ?? "",
      branch: saved.branch ?? "",
    };
  }
  if (accountId === "legacy-default") {
    return {
      label: "Primary bank account",
      accountHolder: String(businessData.bankAccountHolder ?? ""),
      bankName: String(businessData.bankName ?? ""),
      accountNumber: String(businessData.bankAccountNumber ?? ""),
      ifsc: String(businessData.bankIfsc ?? ""),
      branch: String(businessData.bankBranch ?? ""),
    };
  }
  throw new BillingError("Choose a saved bank account from your business settings.");
}

export function financialYear(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function documentNumberBase(prefix: string, date: string, useFinancialYear: boolean) {
  return useFinancialYear ? `${prefix}/${financialYear(date)}/` : `${prefix}-`;
}

export function nextSequence(existingNumbers: string[], base: string, startNumber: number) {
  const pattern = new RegExp(`^${escapeRegExp(base)}(\\d+)$`);
  const max = existingNumbers.reduce((highest, number) => {
    const match = number.match(pattern);
    return match ? Math.max(highest, Number(match[1]) || 0) : highest;
  }, startNumber - 1);
  return max + 1;
}

export async function nextDocumentNumber(
  trx: Knex.Transaction,
  business: NumberedBusiness,
  kind: DocumentKind,
  date: string,
): Promise<string> {
  const data = JSON.parse(business.data) as Record<string, unknown>;
  const settings = resolveEntitlement(data).plan === "pro"
    ? documentPreferences(data).numbering
    : DEFAULT_DOCUMENT_PREFERENCES.numbering;
  const prefix = kind === "invoice" ? settings.invoicePrefix
    : kind === "quotation" ? settings.quotationPrefix : settings.creditNotePrefix;
  const base = documentNumberBase(prefix, date, settings.financialYear);
  const existing = await trx("bw_documents")
    .where("business_id", business.id)
    .where("kind", kind)
    .select("number") as unknown as { number: string }[];
  let sequence = nextSequence(existing.map((row) => row.number), base, settings.startNumber);
  for (let attempt = 0; attempt < 1000; attempt++, sequence++) {
    const number = `${base}${String(sequence).padStart(4, "0")}`;
    if (number.length > 40) throw new BillingError("This document number is too long. Shorten the prefix in document settings.");
    const collision = await trx("bw_documents").where({ business_id: business.id, number }).first("id");
    if (!collision) return number;
  }
  throw new BillingError("Could not find an unused document number. Change the prefix or starting number.");
}
