import {
  CONTACT_ADDRESS,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  OPERATOR,
} from "@/lib/legal-content";

interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args?: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface ModelContextApi {
  registerTool?: (tool: WebMcpToolDefinition) => void;
}

declare global {
  interface Navigator {
    modelContext?: ModelContextApi;
  }
  interface Window {
    __vianeasyWebMcpRegistered?: boolean;
  }
}

let registered = false;

export function registerWebMcpTools(): void {
  if (registered || typeof navigator === "undefined") return;
  if (typeof window !== "undefined" && window.__vianeasyWebMcpRegistered) {
    registered = true;
    return;
  }
  const modelContext = navigator.modelContext;
  if (!modelContext || typeof modelContext.registerTool !== "function") return;

  registered = true;
  if (typeof window !== "undefined") window.__vianeasyWebMcpRegistered = true;

  const tools: WebMcpToolDefinition[] = [
    {
      name: "get_vianeasy_plans",
      description:
        "Returns VianEasy Free plan allowances, 7-day new-workspace Pro trial details, and Standard vs Founding Member Pro pricing in INR.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        currency: "INR",
        freePlan: {
          priceMonthly: 0,
          invoicesPerMonth: 10,
          quotationsPerMonth: 10,
          notes:
            "Per business per calendar month. Copies and cancelled records count towards monthly usage. Includes discreet VianEasy attribution on Free documents.",
        },
        trial: {
          durationDays: 7,
          scope: "One-time Pro trial for newly created business workspaces with no card or auto-charge.",
        },
        proStandard: {
          monthlyExclGst: 199,
          monthlyInclGst18: 234.82,
          yearlyExclGst: 1999,
          yearlyInclGst18: 2358.82,
        },
        proFoundingMemberFirstYear: {
          monthlyExclGst: 149,
          monthlyInclGst18: 175.82,
          yearlyExclGst: 1499,
          yearlyInclGst18: 1768.82,
        },
        scopeLimitations:
          "VianEasy does not file GST returns directly, generate IRP/IRN e-invoices, or create e-way bills.",
      }),
    },
    {
      name: "calculate_gst_preview",
      description:
        "Calculates an Indian GST tax breakdown (CGST + SGST for intra-state, or IGST for inter-state) and invoice total in INR.",
      inputSchema: {
        type: "object",
        properties: {
          taxableAmount: {
            type: "number",
            description: "Taxable base amount in INR before GST.",
            minimum: 0,
          },
          gstRatePercent: {
            type: "number",
            description: "Total GST rate percentage (for example 0, 5, 12, 18, or 28).",
            minimum: 0,
            maximum: 100,
          },
          supplyType: {
            type: "string",
            enum: ["intrastate", "interstate"],
            description: "Use intrastate for CGST + SGST (same state) or interstate for IGST.",
          },
        },
        required: ["taxableAmount", "gstRatePercent", "supplyType"],
        additionalProperties: false,
      },
      execute: (args = {}) => {
        const taxable = Number(args.taxableAmount);
        const rate = Number(args.gstRatePercent);
        const supplyType = args.supplyType === "interstate" ? "interstate" : "intrastate";
        if (!Number.isFinite(taxable) || taxable < 0 || !Number.isFinite(rate) || rate < 0) {
          return { error: "taxableAmount and gstRatePercent must be non-negative numbers." };
        }
        const round2 = (n: number) => Math.round(n * 100) / 100;
        const totalTax = round2((taxable * rate) / 100);
        if (supplyType === "interstate") {
          return {
            currency: "INR",
            supplyType,
            taxableAmount: round2(taxable),
            gstRatePercent: rate,
            cgst: 0,
            sgst: 0,
            igst: totalTax,
            totalTax,
            grandTotal: round2(taxable + totalTax),
          };
        }
        const halfTax = round2(totalTax / 2);
        const cgst = halfTax;
        const sgst = round2(totalTax - halfTax);
        return {
          currency: "INR",
          supplyType,
          taxableAmount: round2(taxable),
          gstRatePercent: rate,
          cgst,
          sgst,
          igst: 0,
          totalTax,
          grandTotal: round2(taxable + totalTax),
        };
      },
    },
    {
      name: "get_vianeasy_business_info",
      description:
        "Returns official operator, contact details, and public documentation URLs for VianEasy.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        brand: "VianEasy",
        tagline: "GST Billing Made Simple.",
        operator: OPERATOR,
        email: CONTACT_EMAIL,
        telephone: CONTACT_PHONE,
        address: CONTACT_ADDRESS,
        urls: {
          home: "https://vianeasy.com/",
          about: "https://vianeasy.com/about",
          contact: "https://vianeasy.com/contact",
          demo: "https://vianeasy.com/demo",
          freePlan: "https://vianeasy.com/free-gst-billing-software",
          gstInvoice: "https://vianeasy.com/gst-invoice-software",
          privacyPolicy: "https://vianeasy.com/privacy-policy",
          termsOfService: "https://vianeasy.com/terms-of-service",
          refundPolicy: "https://vianeasy.com/cancellation-refund-policy",
          llmsTxt: "https://vianeasy.com/llms.txt",
        },
      }),
    },
  ];

  for (const tool of tools) {
    try {
      modelContext.registerTool(tool);
    } catch {
      // Ignore duplicate registration or unsupported browser contexts.
    }
  }
}
