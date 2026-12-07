import type { BusinessInput } from "@workspace/api-client-react";

export function CompanyBankDetails({ business }: { business?: Partial<BusinessInput> | null }) {
  const entries = [
    ["Account holder", business?.bankAccountHolder],
    ["Bank", business?.bankName],
    ["Account number", business?.bankAccountNumber],
    ["IFSC", business?.bankIfsc],
    ["Branch", business?.bankBranch],
  ].filter((entry) => entry[1]?.trim());
  if (!entries.length) return null;
  return (
    <section className="break-inside-avoid rounded-md border p-3 text-xs" data-testid="company-bank-details">
      <h3 className="mb-2 font-semibold uppercase tracking-wider">Company bank details</h3>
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
