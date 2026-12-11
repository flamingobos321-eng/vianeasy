import { Router } from "express";
import {
  CreateProductBody, CreateProductResponse, ListProductsQueryParams, ListProductsResponse,
  SetProductArchivedBody, SetProductArchivedParams, SetProductArchivedResponse,
  UpdateProductBody, UpdateProductParams, UpdateProductResponse, type Product,
} from "@workspace/api-zod";
import { BillingError } from "../lib/billing-math";
import { resolveEntitlement } from "../lib/plan-entitlements";
import { assertProductDetailsPlan, createProduct, listProducts, setProductArchived, updateProduct } from "../lib/product-catalog";
import { businessId, requireBusiness, requireUser, type Context } from "./billing-context";

const router = Router();
router.use("/products", requireUser, requireBusiness);

function hasProDetails(context: Context): boolean {
  return resolveEntitlement(JSON.parse(context.business!.data)).plan === "pro";
}

function hideProDetails(product: Product): Product {
  return { ...product, description: "", specifications: [] };
}

router.get("/products", async (req, res): Promise<void> => {
  const rawArchived = req.query.includeArchived;
  if (rawArchived !== undefined && rawArchived !== "true" && rawArchived !== "false") {
    throw new BillingError("includeArchived must be true or false.", 400);
  }
  const query = ListProductsQueryParams.parse({
    ...req.query,
    includeArchived: rawArchived === "true",
  });
  const products = await listProducts(businessId(res.locals), query);
  const visible = hasProDetails(res.locals.billing as Context) ? products : products.map(hideProDetails);
  res.json(ListProductsResponse.parse(visible));
});

router.post("/products", async (req, res): Promise<void> => {
  const input = CreateProductBody.parse(req.body);
  const plan = resolveEntitlement(JSON.parse((res.locals.billing as Context).business!.data)).plan;
  const isPro = plan === "pro";
  assertProductDetailsPlan(input, plan);
  const product = await createProduct(businessId(res.locals), input);
  res.status(201).json(CreateProductResponse.parse(isPro ? product : hideProDetails(product)));
});

router.put("/products/:id", async (req, res): Promise<void> => {
  const { id } = UpdateProductParams.parse(req.params);
  const input = UpdateProductBody.parse(req.body);
  const plan = resolveEntitlement(JSON.parse((res.locals.billing as Context).business!.data)).plan;
  const isPro = plan === "pro";
  assertProductDetailsPlan(input, plan);
  const product = await updateProduct(businessId(res.locals), id, input, { preserveProDetails: !isPro });
  res.json(UpdateProductResponse.parse(isPro ? product : hideProDetails(product)));
});

router.patch("/products/:id/archive", async (req, res): Promise<void> => {
  const { id } = SetProductArchivedParams.parse(req.params);
  const { archived } = SetProductArchivedBody.parse(req.body);
  const product = await setProductArchived(businessId(res.locals), id, archived);
  res.json(SetProductArchivedResponse.parse(product));
});

export default router;
