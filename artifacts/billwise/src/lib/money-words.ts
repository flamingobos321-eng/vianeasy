const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function small(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  return `${ONES[Math.floor(n / 100)]} Hundred ${small(n % 100)}`.trim();
}
function whole(n: number): string {
  if (!n) return "Zero";
  const parts: string[] = [];
  for (const [unit, label] of [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]] as const) {
    if (n >= unit) { parts.push(`${small(Math.floor(n / unit))} ${label}`); n %= unit; }
  }
  if (n) parts.push(small(n));
  return parts.join(" ");
}
export function amountInWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000) return "—";
  const paise = Math.round(amount * 100);
  return `Indian Rupees ${whole(Math.floor(paise / 100))}${paise % 100 ? ` and ${small(paise % 100)} Paise` : ""} Only`;
}
