import { DOCUMENT_ATTRIBUTION } from "@workspace/api-zod/plans";
import { basePath } from "@/lib/format";

export function DocumentAttribution() {
  return <a href={`${basePath}/`} className="text-[10px] text-muted-foreground underline-offset-2 hover:underline" data-testid="document-attribution">{DOCUMENT_ATTRIBUTION}</a>;
}
