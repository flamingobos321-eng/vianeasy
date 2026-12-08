import type { BusinessInput } from "@workspace/api-client-react";

/** Public, fictional fixtures only. Never populate the demo from a real workspace. */
export const demoBusiness: BusinessInput & { logoUrl: string } = {
  name: "Example Traders (demo)",
  gstRegistrationType: "regular",
  gstin: "29AABCE1234F1Z9",
  stateCode: "29",
  address: "12 Example Business Park\nBengaluru, Karnataka — 560001",
  email: "accounts@example.invalid",
  phone: "",
  upiId: "demo.example@upi",
  logoUrl: "/wordmark.png",
  bankAccountHolder: "Example Traders — fictional demo",
  bankName: "Example Bank (not a real bank)",
  bankAccountNumber: "DEMO-NOT-A-REAL-ACCOUNT",
  bankIfsc: "DEMO0000000",
  bankBranch: "Example Branch",
};
