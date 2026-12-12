import type { BankAccountSnapshot, BusinessInput } from "@workspace/api-client-react";

export function CompanyBankDetails({ business, bankAccountSnapshot }: {
  business?: Partial<BusinessInput> | null; bankAccountSnapshot?: BankAccountSnapshot | null;
}) {
  const account = bankAccountSnapshot ?? {
    accountHolder: business?.bankAccountHolder,
    bankName: business?.bankName,
    accountNumber: business?.bankAccountNumber,
    ifsc: business?.bankIfsc,
    branch: business?.bankBranch,
  };
  const entries = [
    ["Account holder", account.accountHolder],
    ["Bank", account.bankName],
    ["Account number", account.accountNumber],
    ["IFSC", account.ifsc],
    ["Branch", account.branch],
  ].filter((entry) => entry[1]?.trim());
  if (!entries.length) return null;
  return (
    <section className="break-inside-avoid rounded-md border p-3 text-xs" data-testid="company-bank-details">
      <h3 className="mb-2 font-semibold uppercase tracking-wider">{bankAccountSnapshot?.label ?? "Company bank details"}</h3>
      <dl className="space-y-1">
        {entries.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[100px_1fr] gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
