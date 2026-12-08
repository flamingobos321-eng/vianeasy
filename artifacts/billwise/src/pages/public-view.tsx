import { useParams } from "wouter";
import { useGetPublicDocument } from "@workspace/api-client-react";
import { DocumentPaper } from "@/components/document-paper";
import { Logo, LoadingRows, ErrorState } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/format";
import { Printer } from "lucide-react";

export default function PublicView() {
  const { token } = useParams<{ token: string }>();
  const q = useGetPublicDocument(token);
  return (
    <div className="min-h-[100dvh] bg-background px-4 py-8 print:min-h-0 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-5 flex max-w-[820px] items-center justify-between">
        <Logo className="opacity-70" />
        {q.data && <Button variant="outline" onClick={() => window.print()} data-testid="button-print-public"><Printer className="h-4 w-4" />Print / Save PDF</Button>}
      </div>
      {q.isLoading ? <div className="mx-auto max-w-[820px] rounded-lg border bg-card"><LoadingRows rows={8} /></div>
        : q.isError || !q.data ? <div className="mx-auto max-w-[820px] rounded-lg border bg-card"><ErrorState message={`This document could not be found. ${errMsg(q.error)}`} /></div>
        : <DocumentPaper doc={q.data.document} business={q.data.business} customer={q.data.customer} />}
    </div>
  );
}
