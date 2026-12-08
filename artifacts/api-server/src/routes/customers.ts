import { Router } from "express";
import { randomUUID } from "node:crypto";
import {
  CreateCustomerBody, CreateCustomerResponse, UpdateCustomerBody, UpdateCustomerParams, UpdateCustomerResponse,
  DeleteCustomerParams, DeleteCustomerResponse, ListCustomersQueryParams, ListCustomersResponse,
  GetCustomerStatementParams, GetCustomerStatementResponse, type CustomerInput,
} from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "../lib/billing-math";
import { addActivity, allDocuments, customerViews, type CustomerRow } from "../lib/billing-store";
import { resolveCustomerGstTreatment, validateCustomerGstTreatment } from "../lib/gst-document-validation";
import { businessId, requireBusiness, requireUser, validateContact, type Context } from "./billing-context";
import { resolveEntitlement } from "../lib/plan-entitlements";

const router = Router();
router.use("/customers", requireUser, requireBusiness);
const STATE_CODE_RE = /^(0[1-9]|[12]\d|3[0-8]|97|99)$/;
const clean = (input: CustomerInput) => {
  const gstin = input.gstin?.trim().toUpperCase() ?? "";
  return {
    name: input.name.trim(), email: input.email?.trim() ?? "", phone: input.phone?.trim() ?? "",
    address: input.address?.trim() ?? "", gstin,
    gstTreatment: resolveCustomerGstTreatment({ ...input, gstin }),
    stateCode: input.stateCode ?? "",
    defaultPaymentTerms: input.defaultPaymentTerms ?? "",
    shippingName: input.shippingName?.trim() ?? "",
    shippingAddress: input.shippingAddress?.trim() ?? "",
    shippingStateCode: input.shippingStateCode ?? "",
  };
};
function validateCustomerDefaults(input: ReturnType<typeof clean>) {
  validateCustomerGstTreatment(input);
  if (input.shippingStateCode && !STATE_CODE_RE.test(input.shippingStateCode)) {
    throw new BillingError("Choose a valid Indian state or territory for shipping.");
  }
}
router.get("/customers", async (req, res): Promise<void> => {
  const { search } = ListCustomersQueryParams.parse(req.query);
  let rows = await customerViews(businessId(res.locals));
  if (search) {
    const s = search.toLowerCase();
    rows = rows.filter((c) => [c.name, c.email, c.phone, c.gstin].some((v) => v?.toLowerCase().includes(s)));
  }
  res.json(ListCustomersResponse.parse(rows));
});
router.post("/customers", async (req, res): Promise<void> => {
  const input = clean(CreateCustomerBody.parse(req.body));
  validateContact(input);
  validateCustomerDefaults(input);
  const b = businessId(res.locals);
  const id = randomUUID();
  await sql.transaction(async (trx) => {
    await trx("bw_customers").insert({ id, business_id: b, name: input.name, data: JSON.stringify(input) });
    await addActivity(trx, b, `${input.name} added as a customer`, "customer");
  });
  res.status(201).json(CreateCustomerResponse.parse({ ...input, id, balance: 0, invoiced: 0, paid: 0, documentCount: 0 }));
});
router.put("/customers/:id", async (req, res): Promise<void> => {
  const { id } = UpdateCustomerParams.parse(req.params);
  const input = clean(UpdateCustomerBody.parse(req.body));
  validateContact(input);
  validateCustomerDefaults(input);
  const b = businessId(res.locals);
  const count = await sql<CustomerRow>("bw_customers").where({ id, business_id: b }).update({ name: input.name, data: JSON.stringify(input) });
  if (!count) throw new BillingError("Customer not found.", 404);
  res.json(UpdateCustomerResponse.parse((await customerViews(b)).find((c) => c.id === id)));
});
router.delete("/customers/:id", async (req, res): Promise<void> => {
  const { id } = DeleteCustomerParams.parse(req.params);
  const b = businessId(res.locals);
  await sql.transaction(async (trx) => {
    const row = await trx("bw_customers").where({ id, business_id: b }).forUpdate().first();
    if (!row) throw new BillingError("Customer not found.", 404);
    if (await trx("bw_documents").where({ customer_id: id, business_id: b }).first()) {
      throw new BillingError("This customer has documents and cannot be deleted. Keep them for your records.", 409);
    }
    await trx("bw_customers").where({ id, business_id: b }).delete();
  });
  res.json(DeleteCustomerResponse.parse({ success: true }));
});
router.get("/customers/:id/statement", async (req, res): Promise<void> => {
  const { id } = GetCustomerStatementParams.parse(req.params);
  const b = businessId(res.locals);
  const docs = await allDocuments(b);
  const customer = (await customerViews(b, docs)).find((c) => c.id === id);
  if (!customer) throw new BillingError("Customer not found.", 404);
  res.json(GetCustomerStatementResponse.parse({
    showAttribution: resolveEntitlement(JSON.parse((res.locals.billing as Context).business!.data)).plan === "free",
    customer, documents: docs.filter((d) => d.customerId === id && (d.kind === "invoice" || d.kind === "credit_note") && d.status !== "cancelled"),
    total: customer.invoiced, paid: customer.paid, balance: customer.balance,
  }));
});
export default router;
