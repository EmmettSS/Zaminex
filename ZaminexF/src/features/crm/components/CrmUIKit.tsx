import { LoadingState } from "../../../shared/components/LoadingState";
import React, { useEffect } from "react";
import { toast } from "../../../shared/lib/utils";
import { CompanyName } from "../../../shared/components/CompanyName";

export function Shell({ title, subtitle, children, error, loading, onReload, embedded = false, fill = false, eyebrow, actions }: { title: string; subtitle?: string; children: React.ReactNode; error?: string; loading?: boolean; onReload?: () => void; embedded?: boolean; fill?: boolean; eyebrow?: string; actions?: React.ReactNode }) {
  useEffect(() => {
    if (error) toast({ type: "error", message: error });
  }, [error]);

  return (
    // `fill` makes the page own the viewport height instead of growing the document, so a
    // board inside it can scroll on its own axes (used by the operations pipeline). `overflow-hidden`
    // guarantees the page can never spill into the shell's scroll container: without it a fixed
    // minimum or an oversized block added a second scrollbar at the bottom of the page.
    <div className={embedded ? "w-full space-y-4" : fill ? "mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col overflow-hidden p-4 md:p-6" : "mx-auto w-full max-w-7xl p-4 md:p-6"} dir="rtl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 shrink-0">
        <div>
          <div className="text-[0.875rem] font-medium tracking-wide text-muted-foreground">{eyebrow ?? <CompanyName />}</div>
          {embedded ? (
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
          ) : (
            <h1 className="text-page-title font-bold text-foreground">{title}</h1>
          )}
          {subtitle ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {onReload ? <button type="button" onClick={onReload} className="rounded-xl border px-3.5 py-1.5 text-xs md:text-sm hover:bg-secondary transition-colors">تازه‌سازی</button> : null}
        </div>
      </div>
      {error ? (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 dark:bg-red-500/12 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <span>{error}</span>
          {onReload ? <button type="button" onClick={onReload} className="rounded-lg border border-red-300 px-2 py-1 text-xs dark:border-red-500/40">تلاش دوباره</button> : null}
        </div>
      ) : null}
      {loading ? (
        <LoadingState label="در حال دریافت اطلاعات" onRetry={onReload} />
      ) : children}
    </div>
  );
}

export function Card({ children, className = "", variant = "panel" }: { children: React.ReactNode; className?: string; variant?: "panel" | "layout" }) {
  return <div data-surface={variant} className={`${variant === "layout" ? "min-w-0" : "rounded-2xl border bg-card p-4 shadow-sm"} ${className}`}>{children}</div>;
}

export function Btn({ children, onClick, color = "primary", type = "button", disabled = false, ariaExpanded, "aria-label":ariaLabel, title, size = "default" }: { children: React.ReactNode; onClick?: () => void; color?: string; type?: "button" | "submit"; disabled?: boolean; ariaExpanded?: boolean; "aria-label"?:string; title?:string; size?: "default" | "comfortable" | "compact" }) {
  const styles: Record<string, string> = {
    primary: "bg-primary text-primary-foreground hover:opacity-90 dark:border dark:border-primary/60 dark:bg-primary/25 dark:text-foreground dark:hover:bg-primary/35",
    light: "border border-primary/15 bg-primary/[0.03] text-foreground hover:border-primary/30 hover:bg-primary/[0.07] dark:border-primary/25 dark:bg-primary/[0.07] dark:text-foreground dark:hover:border-primary/40 dark:hover:bg-primary/15",
    danger: "bg-red-600 text-white hover:bg-red-700",
    success: "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25",
    negative: "border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25",
    info: "border border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25",
    warning: "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25",
  };
  // `inline-flex` keeps an icon and its label on one line: Tailwind's preflight renders `svg` as a
  // block element, so a plain button stacked every icon above its title.
  return <button type={type} onClick={onClick} disabled={disabled} aria-expanded={ariaExpanded} aria-label={ariaLabel} title={title} className={`inline-flex items-center justify-center gap-1.5 rounded-xl border shadow-none transition-[background-color,border-color,box-shadow,transform] enabled:hover:shadow-sm enabled:active:translate-y-px enabled:active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${size === "comfortable" ? "min-h-11 px-4 py-2.5 text-base" : size === "compact" ? "min-h-10 min-w-0 px-2 py-2 text-sm leading-5" : "px-3 py-2 text-sm"} font-medium ${styles[color] || styles.primary} ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>{children}</button>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-2 block text-muted-foreground">{label}</span>{children}</label>;
}

export const inputCls = "w-full min-h-11 rounded-xl border border-input px-3.5 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring bg-input-background";

export function SearchBar({ value, onChange, placeholder = "جست‌وجو در این فهرست…", flush = false }: { value: string; onChange: (value: string) => void; placeholder?: string; flush?: boolean }) {
  // The bottom margin belongs to a stacked layout only. Inside a `flex items-center` toolbar it
  // shifted the field upwards and broke its alignment with the button beside it, so those toolbars
  // ask for `flush` and own the spacing themselves.
  return (
    <div className={`max-w-xl ${flush ? "" : "mb-4"}`}>
      <label className="sr-only">جست‌وجو</label>
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={inputCls} />
    </div>
  );
}


export function CaseCardHeader({code, title, badges, reserveTitleSpace = true}: {code: string; title: string; badges: React.ReactNode; reserveTitleSpace?: boolean}) {
  return <div className="space-y-2">
    <div className="flex items-start justify-between gap-2">
      <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground">{code}</span>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">{badges}</div>
    </div>
    <h3 className={`${reserveTitleSpace ? "min-h-10 " : ""}line-clamp-2 text-sm font-bold text-foreground`}>{title}</h3>
  </div>;
}
