import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RefreshCw } from "lucide-react";

type LoadingStateProps = {
  label?: string;
  layout?: "list" | "dashboard";
  className?: string;
  onRetry?: () => void | Promise<void>;
};

/** Indeterminate loading: motion describes activity, never a percentage or fake stages. */
export function LoadingState({ label = "در حال دریافت اطلاعات", layout = "list", className = "", onRetry }: LoadingStateProps) {
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, [label, attempt]);

  async function retry() {
    if (!onRetry || inFlight.current) return;
    inFlight.current = true;
    setRetrying(true);
    setRetryError("");
    try {
      await onRetry();
      setAttempt(current => current + 1);
    } catch {
      setRetryError("درخواست دوباره انجام نشد؛ دوباره تلاش کنید.");
    } finally {
      inFlight.current = false;
      setRetrying(false);
    }
  }

  return (
    <section dir="rtl" aria-label={label} aria-busy="true" data-paused={paused ? "true" : "false"} className={`zaminex-loading text-foreground ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3" role="status" aria-live="polite">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-primary/60" />
          <div><p className="text-sm text-muted-foreground">{label}</p>{slow ? <p className="mt-1 text-xs leading-6 text-muted-foreground">دریافت اطلاعات بیشتر از معمول طول کشیده است.</p> : null}</div>
        </div>
        <button type="button" aria-pressed={paused} onClick={() => setPaused(value => !value)} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hidden">
          {paused ? <Play size="0.875rem" aria-hidden="true" /> : <Pause size="0.875rem" aria-hidden="true" />}{paused ? "ادامه حرکت" : "توقف حرکت"}
        </button>
      </div>
      <div aria-hidden="true" className="zaminex-loading-content mt-4 space-y-4 select-none">
        {layout === "dashboard" ? <>
          <div className="grid grid-cols-3 gap-4">{[0, 1, 2].map(index => <div key={index} className="rounded-2xl border border-border bg-card p-5"><div className="flex items-center justify-between gap-3"><div className="zaminex-loading-shimmer h-3 w-1/2 rounded-full bg-muted" /><div className="zaminex-loading-shimmer h-9 w-9 rounded-xl bg-muted" /></div><div className="zaminex-loading-shimmer mt-5 h-8 w-1/3 rounded-lg bg-muted" /><div className="zaminex-loading-shimmer mt-3 h-2 w-2/3 rounded-full bg-muted/60" /></div>)}</div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-border bg-card p-5"><div className="zaminex-loading-shimmer h-3 w-1/3 rounded-full bg-muted" /><div className="mt-8 flex h-36 items-end justify-between gap-3 border-b border-border pb-3">{["h-1/2", "h-3/4", "h-2/3", "h-full", "h-3/5", "h-4/5"].map((height, index) => <div key={index} className={`zaminex-loading-shimmer flex-1 rounded-t-lg bg-muted ${height}`} />)}</div></div>
            <div className="space-y-5 rounded-2xl border border-border bg-card p-5"><div className="zaminex-loading-shimmer h-3 w-1/3 rounded-full bg-muted" />{[0, 1, 2].map(index => <div key={index} className="flex items-center gap-3"><div className="zaminex-loading-shimmer h-9 w-9 shrink-0 rounded-full bg-muted" /><div className="flex-1 space-y-2"><div className="zaminex-loading-shimmer h-2 w-2/3 rounded-full bg-muted" /><div className="zaminex-loading-shimmer h-2 w-1/3 rounded-full bg-muted/60" /></div></div>)}</div>
          </div>
        </> : [0, 1, 2, 3].map(index => <div key={index} className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4"><div className="zaminex-loading-shimmer h-11 w-11 shrink-0 rounded-xl bg-muted" /><div className="flex-1 space-y-3"><div className={`zaminex-loading-shimmer h-3 rounded-full bg-muted ${index === 1 ? "w-1/2" : "w-1/3"}`} /><div className="zaminex-loading-shimmer h-2 w-2/3 rounded-full bg-muted/60" /></div><div className="zaminex-loading-shimmer h-8 w-20 rounded-lg bg-muted/60" /></div>)}
      </div>
      {slow && onRetry ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><p className="text-xs text-muted-foreground">اگر دریافت متوقف شده، دوباره درخواست کنید.</p><button type="button" disabled={retrying} onClick={() => void retry()} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60"><RefreshCw size="0.875rem" aria-hidden="true" />{retrying ? "در حال درخواست…" : "دریافت دوباره"}</button></div> : null}
      {retryError ? <p role="alert" className="mt-3 text-sm text-destructive">{retryError}</p> : null}
    </section>
  );
}
