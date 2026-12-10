import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { productBrandingAssetUrl } from "@/lib/product-branding-assets";

export function Logo({ className, light, priority = false }: { className?: string; light?: boolean; priority?: boolean }) {
  return (
    <span
      className={cn("inline-flex flex-col items-start gap-0.5", className)}
      role="img"
      aria-label="VianEasy — GST Billing Made Simple."
    >
      <span className={cn("inline-flex rounded-sm", light && "bg-white px-1.5 py-1")}>
        <picture>
          <source
            type="image/webp"
            sizes="134px"
            srcSet={[
              `${productBrandingAssetUrl("wordmark-134.webp", import.meta.env.BASE_URL)} 134w`,
              `${productBrandingAssetUrl("wordmark-268.webp", import.meta.env.BASE_URL)} 268w`,
              `${productBrandingAssetUrl("wordmark-536.webp", import.meta.env.BASE_URL)} 536w`,
            ].join(", ")}
          />
          <img
            src={productBrandingAssetUrl("wordmark.png", import.meta.env.BASE_URL)}
            alt=""
            width={134}
            height={30}
            fetchPriority={priority ? "high" : undefined}
            loading={priority ? "eager" : undefined}
            decoding="async"
            className="h-[30px] w-[134px] object-contain object-left"
          />
        </picture>
      </span>
      <span className={cn("text-[10px] font-medium tracking-normal opacity-60", light && "text-sidebar-foreground")}>
        GST Billing Made Simple.
      </span>
    </span>
  );
}

const STATUS_STYLE: Record<string, string> = {
  paid: "bg-[hsl(160_40%_90%)] text-[hsl(160_45%_24%)] border-[hsl(160_35%_75%)]",
  part_paid: "bg-[hsl(38_85%_90%)] text-[hsl(30_70%_30%)] border-[hsl(38_70%_72%)]",
  unpaid: "bg-secondary text-secondary-foreground border-border",
  overdue: "bg-[hsl(8_72%_93%)] text-[hsl(8_70%_38%)] border-[hsl(8_60%_78%)]",
  open: "bg-[hsl(228_45%_93%)] text-[hsl(228_48%_28%)] border-[hsl(228_30%_80%)]",
  invoiced: "bg-[hsl(160_40%_90%)] text-[hsl(160_45%_24%)] border-[hsl(160_35%_75%)]",
  issued: "bg-[hsl(203_75%_92%)] text-[hsl(206_75%_26%)] border-[hsl(203_55%_76%)]",
  credited: "bg-[hsl(203_75%_92%)] text-[hsl(206_75%_26%)] border-[hsl(203_55%_76%)]",
  cancelled: "bg-muted text-muted-foreground border-border line-through",
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  return (
    <span data-testid={`status-${status}`} className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-medium", STATUS_STYLE[status] ?? STATUS_STYLE.unpaid, className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:mb-7 md:flex-row md:items-end md:justify-between rise">
      <div>
        {eyebrow && <div className="mb-1 text-xs font-medium text-muted-foreground md:mb-1.5 md:text-[13px]">{eyebrow}</div>}
        <h1 className="font-display text-2xl font-semibold leading-tight md:text-[32px]">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cn("surface overflow-hidden", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3 md:px-5 md:py-3.5">
          <h2 className="text-[14.5px] font-semibold tracking-tight text-foreground md:text-[15px]">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "accent" | "good" | "warn"; hint?: string }) {
  return (
    <div className="surface relative p-3.5 transition-transform duration-200 sm:p-5 md:hover:-translate-y-0.5">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground sm:gap-2 sm:text-[13px]">
        <span className={cn("h-2 w-2 shrink-0 rounded-full bg-[hsl(214_15%_75%)]", tone === "accent" && "bg-primary", tone === "good" && "bg-[hsl(160_55%_38%)]", tone === "warn" && "bg-[hsl(28_85%_52%)]")} />
        <span className="truncate">{label}</span>
      </div>
      <div data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`} className={cn("num mt-1.5 truncate text-xl font-semibold tracking-tight text-foreground sm:mt-2 sm:text-[26px]", tone === "accent" && "text-[hsl(206_88%_19%)]", tone === "warn" && "text-[hsl(20_75%_38%)]")}>{value}</div>
      {hint && <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground sm:text-xs">{hint}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 p-10 text-center">
      <AlertTriangle className="h-6 w-6 text-accent" />
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry} data-testid="button-retry">Try again</Button>}
    </div>
  );
}

export function EmptyState({ title, body, children, icon }: { title: string; body: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="ledger-rule flex flex-col items-center gap-3 px-6 py-14 text-center">
      {icon && <div className="grid h-12 w-12 place-items-center rounded-xl bg-[hsl(203_80%_95%)] text-primary">{icon}</div>}
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}

export function Field({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-medium text-foreground/80">{label}</span>
      {children}
      {error ? <span className="block text-xs text-destructive">{error}</span> : hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
