import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetWorkspaceQueryKey, useRequestBusinessLogoUpload, useSaveBusinessLogo, useRemoveBusinessLogo,
  type Business, type BusinessLogoUploadInputContentType,
} from "@workspace/api-client-react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { basePath, errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";

export function BusinessLogo({ business }: { business: Business }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const { toast } = useToast();
  const requestUpload = useRequestBusinessLogoUpload();
  const saveLogo = useSaveBusinessLogo();
  const removeLogo = useRemoveBusinessLogo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [shownUrl, setShownUrl] = useState(business.logoUrl);
  if (shownUrl !== business.logoUrl) { setShownUrl(business.logoUrl); setImageFailed(false); }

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
        name: file.name, size: file.size, contentType: file.type as BusinessLogoUploadInputContentType,
      } });
      const local = ticket.uploadUrl.startsWith("/");
      const r = await fetch(local ? `${basePath}${ticket.uploadUrl}` : ticket.uploadUrl, {
        method: "PUT", body: file, credentials: local ? "same-origin" : "omit",
        headers: { "Content-Type": local ? "application/octet-stream" : file.type },
      });
      if (!r.ok) throw new Error("The image could not be uploaded. Please try again.");
      saved(await saveLogo.mutateAsync({ data: { uploadId: ticket.uploadId } }));
      toast({ title: "Business logo saved", description: "It will appear on new or edited invoices and quotations." });
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      saved(await removeLogo.mutateAsync());
      toast({ title: "Business logo removed", description: "Previously issued documents keep their original branding." });
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  }
  return (
    <section className="mb-7 border-b pb-6" data-testid="business-logo-settings">
      <h2 className="text-sm font-semibold">Company logo</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Shown on your invoices, quotations, shared documents and PDFs. Logos are visible to anyone viewing those documents.</p>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-24 w-44 shrink-0 items-center justify-center rounded-xl border border-dashed bg-muted/40 p-3">
          {business.logoUrl && !imageFailed
            ? <img key={business.logoUrl} src={`${basePath}${business.logoUrl}`} alt={`${business.name} logo`} className="max-h-full max-w-full object-contain" onError={() => setImageFailed(true)} data-testid="image-business-logo" />
            : <ImagePlus className="h-7 w-7 text-muted-foreground/60" aria-hidden />}
        </div>
        <div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choose company logo" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} data-testid="input-business-logo" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()} data-testid="button-upload-logo">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {busy ? "Saving logo…" : business.logoUrl ? "Replace logo" : "Upload logo"}
            </Button>
            {business.logoUrl && <Button type="button" variant="ghost" disabled={busy} onClick={remove} data-testid="button-remove-logo"><Trash2 className="h-4 w-4" />Remove</Button>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">PNG, JPG or WebP · up to 2 MB · saved immediately</p>
          {imageFailed && <p className="mt-1 text-xs text-destructive">The saved image could not be loaded. Try refreshing or replacing it.</p>}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive" data-testid="text-logo-error">{error}</p>}
    </section>
  );
}
