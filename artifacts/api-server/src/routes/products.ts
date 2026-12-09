import { Router } from "express";
import {
  CreateProductBody, CreateProductResponse, ListProductsQueryParams, ListProductsResponse,
  SetProductArchivedBody, SetProductArchivedParams, SetProductArchivedResponse,
  UpdateProductBody, UpdateProductParams, UpdateProductResponse,
} from "@workspace/api-zod";
import { BillingError } from "../lib/billing-math";
import { createProduct, listProducts, setProductArchived, updateProduct } from "../lib/product-catalog";
import { businessId, requireBusiness, requireUser } from "./billing-context";

const router = Router();
router.use("/products", requireUser, requireBusiness);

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
  res.json(ListProductsResponse.parse(products));
});

router.post("/products", async (req, res): Promise<void> => {
  const product = await createProduct(businessId(res.locals), CreateProductBody.parse(req.body));
  res.status(201).json(CreateProductResponse.parse(product));
});

router.put("/products/:id", async (req, res): Promise<void> => {
  const { id } = UpdateProductParams.parse(req.params);
  const product = await updateProduct(businessId(res.locals), id, UpdateProductBody.parse(req.body));
  res.json(UpdateProductResponse.parse(product));
});

router.patch("/products/:id/archive", async (req, res): Promise<void> => {
  const { id } = SetProductArchivedParams.parse(req.params);
  const { archived } = SetProductArchivedBody.parse(req.body);
  const product = await setProductArchived(businessId(res.locals), id, archived);
  res.json(SetProductArchivedResponse.parse(product));
});

export default router;
