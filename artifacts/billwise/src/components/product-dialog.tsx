import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { type Product, type ProductInput, useCreateProduct, useUpdateProduct, getListProductsQueryKey } from "@workspace/api-client-react";
import { CreateProductBody } from "@workspace/api-zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GST_PRESETS } from "@/components/editor/line-items";
import { errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { PRODUCT_TAX_PREFERENCES, type ProductTaxPreference } from "@/lib/product-tax";

const blankProduct: ProductInput = {
  name: "", kind: "goods", hsn: "", unit: "NOS", rate: 0, gstRate: 18,
  taxPreference: "taxable", intraGstRate: 18, interGstRate: 18,
};

function inputFromProduct(product: Product): ProductInput {
  return {
    name: product.name,
    kind: product.kind,
    hsn: product.hsn ?? "",
    unit: product.unit ?? "",
    rate: product.rate,
    gstRate: product.gstRate,
    taxPreference: product.taxPreference ?? "taxable",
    intraGstRate: product.intraGstRate ?? product.gstRate,
    interGstRate: product.interGstRate ?? product.gstRate,
  };
}

export function ProductDialog({
  open, onOpenChange, product, initialValues,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  initialValues?: ProductInput;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [serverError, setServerError] = useState("");
  const form = useForm<ProductInput>({
    resolver: zodResolver(CreateProductBody),
    defaultValues: blankProduct,
  });
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const pending = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    form.reset(product ? inputFromProduct(product) : { ...blankProduct, ...initialValues });
    setServerError("");
  }, [open, product?.id, initialValues, form]);

  function submit(values: ProductInput) {
    const data: ProductInput = {
      ...values,
      name: values.name.trim(),
      hsn: values.hsn?.trim() ?? "",
      unit: values.unit?.trim().toUpperCase() ?? "",
      gstRate: values.intraGstRate ?? values.gstRate,
      intraGstRate: values.intraGstRate ?? values.gstRate,
      interGstRate: values.interGstRate ?? values.gstRate,
      taxPreference: values.taxPreference ?? "taxable",
    };
    const onSuccess = (saved: Product) => {
      qc.invalidateQueries({ queryKey: getListProductsQueryKey() });
      toast({ title: product ? "Product updated" : "Product saved", description: saved.name });
      onOpenChange(false);
    };
    const onError = (error: unknown) => setServerError(errMsg(error));
    if (product) update.mutate({ id: product.id, data }, { onSuccess, onError });
    else create.mutate({ data }, { onSuccess, onError });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{product ? "Edit saved item" : "Save a product or service"}</DialogTitle>
          <DialogDescription>These defaults fill a new invoice or quotation line. You can still change that document’s values.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Product or service name</FormLabel>
                <FormControl><Input {...field} maxLength={180} data-testid="input-product-name" placeholder="Example: Design service" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="kind" render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger data-testid="select-product-kind"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="goods">Goods</SelectItem><SelectItem value="service">Service</SelectItem></SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="hsn" render={({ field }) => (
                <FormItem>
                  <FormLabel>HSN / SAC</FormLabel>
                  <FormControl><Input {...field} value={field.value ?? ""} inputMode="numeric" maxLength={8} placeholder="Optional · 4, 6 or 8 digits" data-testid="input-product-hsn" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="unit" render={({ field }) => (
                <FormItem>
                  <FormLabel>Unit (UQC)</FormLabel>
                  <FormControl><Input {...field} value={field.value ?? ""} maxLength={16} className="uppercase" placeholder="NOS, KGS, HRS..." data-testid="input-product-unit" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="rate" render={({ field }) => (
                <FormItem>
                  <FormLabel>Default rate (₹)</FormLabel>
                  <FormControl>
                    <Input
                      type="number" min="0" max="10000000" step="0.01"
                      className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      value={field.value ?? ""}
                      onChange={(event) => field.onChange(event.target.value === "" ? undefined : event.target.valueAsNumber)}
                      data-testid="input-product-rate"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="taxPreference" render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Tax preference</FormLabel>
                  <Select value={field.value ?? "taxable"} onValueChange={(value) => field.onChange(value as ProductTaxPreference)}>
                    <FormControl><SelectTrigger data-testid="select-product-tax-preference"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      {PRODUCT_TAX_PREFERENCES.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              {form.watch("taxPreference") === "taxable" ? (
                <>
                  <GstRateField control={form.control} name="intraGstRate" label="Intra-state GST rate" testId="input-product-intra-gst-rate" />
                  <GstRateField control={form.control} name="interGstRate" label="Inter-state IGST rate" testId="input-product-inter-gst-rate" />
                </>
              ) : (
                <p className="sm:col-span-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                  This item will not add GST to invoice totals. Its tax preference is saved on each new invoice line.
                </p>
              )}
            </div>
            {serverError && <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert" data-testid="text-product-error">{serverError}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={pending} data-testid="button-save-product">{pending ? "Saving…" : product ? "Save changes" : "Save product"}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function GstRateField({
  control, name, label, testId,
}: {
  control: ReturnType<typeof useForm<ProductInput>>["control"];
  name: "intraGstRate" | "interGstRate";
  label: string;
  testId: string;
}) {
  return (
    <FormField control={control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <div className="flex gap-2">
          <FormControl>
            <Input
              type="number" min="0" max="100" step="0.01"
              className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              value={field.value ?? ""}
              onChange={(event) => field.onChange(event.target.value === "" ? undefined : event.target.valueAsNumber)}
              data-testid={testId}
            />
          </FormControl>
          <Select value="" onValueChange={(rate) => field.onChange(Number(rate))}>
            <SelectTrigger className="w-24 shrink-0" aria-label={`Choose a standard rate for ${label}`} data-testid={`select-${testId}`}>
              <SelectValue placeholder="Rates" />
            </SelectTrigger>
            <SelectContent align="end">{GST_PRESETS.map((rate) => <SelectItem key={rate} value={rate}>{rate}%</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <FormMessage />
      </FormItem>
    )} />
  );
}
