import { DOCUMENT_ATTRIBUTION } from "@workspace/api-zod/plans";
import { basePath } from "@/lib/format";
import { productBrandingAssetUrl } from "@/lib/product-branding-assets";

export function DocumentAttribution() {
  const assetBase = basePath || "/";
  return (
    <a
      href={`${basePath}/`}
      aria-label={DOCUMENT_ATTRIBUTION}
      className="inline-flex flex-col items-end gap-0.5 text-muted-foreground transition-opacity hover:opacity-100"
      data-testid="document-attribution"
    >
      <span className="text-[9px] font-medium leading-none tracking-wide text-muted-foreground">Powered by</span>
      <picture className="inline-flex shrink-0 items-center">
        <source
          type="image/webp"
          sizes="82px"
          srcSet={[
            `${productBrandingAssetUrl("wordmark-134.webp", assetBase)} 134w`,
            `${productBrandingAssetUrl("wordmark-268.webp", assetBase)} 268w`,
          ].join(", ")}
        />
        <img
          src={productBrandingAssetUrl("wordmark.png", assetBase)}
          alt="VianEasy"
          width={82}
          height={18}
          loading="eager"
          className="h-[18px] w-auto object-contain"
          data-testid="image-document-attribution-logo"
        />
      </picture>
    </a>
  );
}
