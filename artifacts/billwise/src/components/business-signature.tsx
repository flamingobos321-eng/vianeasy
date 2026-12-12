import { useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetWorkspaceQueryKey, useRequestBusinessLogoUpload, useSaveBusinessLogo, useRemoveBusinessSignature,
  type Business, type BusinessLogoUploadInputContentType,
} from "@workspace/api-client-react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { basePath, errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

export function BusinessSignature({ business }: { business: Business }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const { toast } = useToast();
  const requestUpload = useRequestBusinessLogoUpload();
  const saveImage = useSaveBusinessLogo();
  const removeImage = useRemoveBusinessSignature();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const isPro = business.plan === "pro";

  function saved(b: Business) {
    qc.setQueryData(getGetWorkspaceQueryKey(), { business: b });
    qc.invalidateQueries();
  }

  async function upload(file?: File) {
    if (!file) return;
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPG or WebP image. SVG and animated images are not supported.");
      if (input.current) input.current.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024 || file.size === 0) {
      setError("Choose a non-empty image no larger than 2 MB.");
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const ticket = await requestUpload.mutateAsync({ data: {
        name: file.name, size: file.size,
        contentType: file.type as BusinessLogoUploadInputContentType, assetType: "signature",
      } });
      const local = ticket.uploadUrl.startsWith("/");
      const response = await fetch(local ? `${basePath}${ticket.uploadUrl}` : ticket.uploadUrl, {
        method: "PUT", body: file, credentials: local ? "same-origin" : "omit",
        headers: { "Content-Type": local ? "application/octet-stream" : file.type },
      });
      if (!response.ok) throw new Error("The image could not be uploaded. Please try again.");
      saved(await saveImage.mutateAsync({ data: { uploadId: ticket.uploadId, assetType: "signature" } }));
      setImageFailed(false);
      toast({ title: "Stamp or signature image saved", description: "It will appear on new or edited documents." });
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      saved(await removeImage.mutateAsync());
      toast({ title: "Stamp or signature image removed", description: "Previously issued documents keep their saved image." });
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <section className="mb-7 border-b pb-6" data-testid="business-signature-settings">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Stamp or signature image</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">This is a scanned image, not a certified or digital signature. It is visible to anyone viewing an issued document.</p>
        </div>
        {!isPro && <Link href="/plans" className="text-xs font-semibold text-primary underline-offset-2 hover:underline">Upgrade to Pro</Link>}
      </div>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-44 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/40 p-3">
          {business.signatureUrl && !imageFailed
            ? <img key={business.signatureUrl} src={`${basePath}${business.signatureUrl}`} alt={`${business.name} stamp or signature`} className="max-h-full max-w-full object-contain" onError={() => setImageFailed(true)} data-testid="image-business-signature" />
            : <ImagePlus className="h-7 w-7 text-muted-foreground/60" aria-hidden />}
        </div>
        <div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choose stamp or signature image" disabled={busy || !isPro} onChange={(e) => upload(e.target.files?.[0])} data-testid="input-business-signature" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy || !isPro} onClick={() => input.current?.click()} data-testid="button-upload-signature">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {busy ? "Saving image…" : business.signatureUrl ? "Replace image" : "Upload image"}
            </Button>
            {business.signatureUrl && <Button type="button" variant="ghost" disabled={busy || !isPro} onClick={remove} data-testid="button-remove-signature"><Trash2 className="h-4 w-4" />Remove</Button>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">PNG, JPG or WebP · up to 2 MB · available on Pro and during the Pro trial</p>
          {imageFailed && <p className="mt-1 text-xs text-destructive">The saved image could not be loaded. Try refreshing or replacing it.</p>}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive" data-testid="text-signature-error">{error}</p>}
    </section>
  );
}
