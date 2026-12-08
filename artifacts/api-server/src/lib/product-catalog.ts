import { randomUUID } from "node:crypto";
import type { Product, ProductInput } from "@workspace/api-zod";
import { sql } from "../db/connection";
import { BillingError } from "./billing-math";

export type ProductRow = {
  id: string;
  business_id: string;
  name: string;
  data: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

const HSN_RE = /^(\d{4}|\d{6}|\d{8})$/;

export function cleanProductInput(input: ProductInput): ProductInput {
  const name = input.name.trim();
  const hsn = input.hsn?.trim() ?? "";
  const unit = input.unit?.trim().toUpperCase() ?? "";
  if (!name) throw new BillingError("Enter a product or service name.", 400);
  if (hsn && !HSN_RE.test(hsn)) throw new BillingError("HSN/SAC must be 4, 6 or 8 digits.", 400);
  const intraGstRate = input.intraGstRate ?? input.gstRate;
  const interGstRate = input.interGstRate ?? input.gstRate;
  const taxPreference = input.taxPreference ?? "taxable";
  return {
    name, kind: input.kind, hsn, unit, rate: input.rate, gstRate: input.gstRate,
    taxPreference, intraGstRate, interGstRate,
  };
}

function fromRow(row: ProductRow): Product {
  let data: Omit<ProductInput, "name">;
  try {
    data = JSON.parse(row.data);
  } catch {
    throw new Error(`Saved catalog entry ${row.id} has invalid data.`);
  }
  if (!data || (data.kind !== "goods" && data.kind !== "service") || !Number.isFinite(data.rate) || !Number.isFinite(data.gstRate)) {
    throw new Error(`Saved catalog entry ${row.id} has invalid data.`);
  }
  const intraGstRate = data.intraGstRate ?? data.gstRate;
  const interGstRate = data.interGstRate ?? data.gstRate;
  const taxPreference = data.taxPreference ?? "taxable";
  if (!Number.isFinite(intraGstRate) || !Number.isFinite(interGstRate) ||
    !["taxable", "non_taxable", "out_of_scope", "non_gst_supply"].includes(taxPreference)) {
    throw new Error(`Saved catalog entry ${row.id} has invalid GST defaults.`);
  }
  return {
    id: row.id,
    name: row.name,
    kind: data.kind,
    hsn: data.hsn ?? "",
    unit: data.unit ?? "",
    rate: data.rate,
    gstRate: data.gstRate,
    taxPreference,
    intraGstRate,
    interGstRate,
    archived: row.archived_at !== null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function storedData(input: ProductInput) {
  const { name: _name, ...data } = input;
  return JSON.stringify(data);
}

export async function listProducts(
  businessId: string,
  options: { search?: string; includeArchived?: boolean } = {},
): Promise<Product[]> {
  let query = sql<ProductRow>("bw_products").where({ business_id: businessId });
  if (!options.includeArchived) query = query.whereNull("archived_at");
  const rows = await query.orderBy("name", "asc");
  const products = rows.map(fromRow);
  const search = options.search?.trim().toLocaleLowerCase("en-IN");
  if (!search) return products;
  return products.filter((product) =>
    [product.name, product.hsn, product.unit, product.kind]
      .some((value) => value?.toLocaleLowerCase("en-IN").includes(search)),
  );
}

export async function createProduct(businessId: string, source: ProductInput): Promise<Product> {
  const input = cleanProductInput(source);
  const id = randomUUID();
  const now = new Date().toISOString();
  const row: ProductRow = {
    id,
    business_id: businessId,
    name: input.name,
    data: storedData(input),
    archived_at: null,
    created_at: now,
    updated_at: now,
  };
  await sql("bw_products").insert(row);
  return fromRow(row);
}

export async function updateProduct(businessId: string, id: string, source: ProductInput): Promise<Product> {
  const input = cleanProductInput(source);
  const now = new Date().toISOString();
  const changed = await sql<ProductRow>("bw_products").where({ id, business_id: businessId }).update({
    name: input.name, data: storedData(input), updated_at: now,
  });
  if (!changed) throw new BillingError("Product or service not found.", 404);
  const row = await sql<ProductRow>("bw_products").where({ id, business_id: businessId }).first();
  if (!row) throw new BillingError("Product or service not found.", 404);
  return fromRow(row);
}

export async function setProductArchived(businessId: string, id: string, archived: boolean): Promise<Product> {
  const now = new Date().toISOString();
  const changed = await sql<ProductRow>("bw_products").where({ id, business_id: businessId }).update({
    archived_at: archived ? now : null, updated_at: now,
  });
  if (!changed) throw new BillingError("Product or service not found.", 404);
  const row = await sql<ProductRow>("bw_products").where({ id, business_id: businessId }).first();
  if (!row) throw new BillingError("Product or service not found.", 404);
  return fromRow(row);
}
