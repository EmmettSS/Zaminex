import { formatJalaliDT } from "../../lib/jdate";
import { useErrorState } from "../../lib/useErrorState";
import React, { useEffect, useRef, useState } from "react";
import { Sparkles, Check, X, Loader2, AlertTriangle, RefreshCw, Info } from "lucide-react";
import { Card } from "./Card";
import { Btn } from "./Btn";
import { apiFetch, readJson, apiErrorMessage } from "../../lib/apiClient";

export type AIProviderDisclosure = {
  name: string;
  model: string;
};

export type AIDescription = {
  positives: string[];
  negatives: string[];
  summary: string;
  provider?: AIProviderDisclosure;
  generated_at?: string;
  next_refresh_at?: string;
};

function AIDescription({
  title,
  fetchFn,
  className,
  reloadKey,
}: {
  title: string;
  fetchFn: (signal?: AbortSignal) => Promise<AIDescription | null>;
  className?: string;
  reloadKey?: string | number;
}) {
  const [data, setData] = useState<AIDescription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useErrorState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const activeRequest = useRef<AbortController | null>(null);

  const load = async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setError(null);
    setUnavailable(false);
    setData(null);
    try {
      const result = await fetchFn(controller.signal);
      if (controller.signal.aborted) return;
      if (result === null) {
        setUnavailable(true);
        setData(null);
      } else {
        setUnavailable(false);
        setData(result);
      }
    } catch (e: any) {
      if (controller.signal.aborted) return;
      setError(e?.message || "خطا در دریافت توصیف");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => activeRequest.current?.abort();
  }, [reloadKey]);

  return (
    <Card className={`p-5 border-2 border-primary/40 bg-gradient-to-br from-primary/5 via-card to-primary/30 dark:from-card dark:via-card dark:to-card dark:border-primary/30 shadow-md shadow-primary/10 relative overflow-hidden ${className || ""}`}>
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 rounded-xl bg-primary/10 dark:bg-primary/18 text-primary dark:text-primary flex items-center justify-center flex-shrink-0 shadow-sm border border-primary/30 dark:border-primary/35">
          <Sparkles size="1rem" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <span className="text-[0.875rem] font-semibold bg-primary/10 dark:bg-primary/18 text-primary dark:text-primary border border-primary/30 dark:border-primary/35 px-2 py-0.5 rounded-full">
              تحلیل هوش مصنوعی
            </span>
          </div>
        </div>
      </div>

      {data?.provider && (
        <p role="note" className="mb-3 flex items-start gap-1.5 text-[0.875rem] leading-5 text-muted-foreground">
          <Info size="1rem" className="mt-0.5 flex-shrink-0" />
          <span>
            ارائه‌دهنده: <strong className="text-foreground">{data.provider.name}</strong> · مدل: <strong className="text-foreground">{data.provider.model}</strong>.
            داده‌های لازم برای این تحلیل به این سرویس ارسال می‌شوند.
          </span>
        </p>
      )}

      {data?.generated_at && (
        <p className="mb-2 text-xs text-muted-foreground">زمان تهیه تحلیل: {formatJalaliDT(data.generated_at)}</p>
      )}
      {data?.next_refresh_at && (
        <p className="mb-3 text-xs text-muted-foreground">زمان به‌روزرسانی بعدی: {formatJalaliDT(data.next_refresh_at)}</p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-card/80 rounded-xl p-3.5 border border-primary/30 dark:border-primary/35">
          <Loader2 size="1rem" className="animate-spin text-primary dark:text-primary" />در حال تحلیل…
        </div>
      ) : unavailable ? (
        <p className="text-xs text-muted-foreground leading-relaxed bg-card/80 rounded-xl p-3.5 border border-primary/30 dark:border-primary/35">
          تحلیل هوشمند در حال حاضر در دسترس نیست. برای فعال‌سازی با مدیر سیستم هماهنگ کنید.
        </p>
      ) : error ? (
        <div className="flex items-center justify-between gap-3 bg-card/80 rounded-xl p-3.5 border border-red-100 dark:border-red-500/35">
          <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-300">
            <AlertTriangle size="1rem" />{error}
          </div>
          <Btn variant="secondary" size="xs" onClick={load}><RefreshCw size="1rem" />تلاش مجدد</Btn>
        </div>
      ) : data ? (
        <div className="space-y-3">
          {data.summary && (
            <p className="text-xs text-foreground/90 leading-relaxed bg-card/80 backdrop-blur-sm border border-primary/30 dark:border-primary/35 rounded-xl p-3.5 shadow-sm">
              {data.summary}
            </p>
          )}

          {data.positives.length > 0 && (
            <div>
              <p className="text-[0.875rem] font-semibold text-emerald-700 dark:text-emerald-300 mb-1.5">نکات مثبت</p>
              <ul className="space-y-1.5">
                {data.positives.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-foreground/90 bg-emerald-50/70 dark:bg-emerald-500/12 border border-emerald-100 dark:border-emerald-500/35 rounded-lg px-2.5 py-1.5">
                    <Check size="1rem" className="text-emerald-600 dark:text-emerald-300 flex-shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.negatives.length > 0 && (
            <div>
              <p className="text-[0.875rem] font-semibold text-red-700 dark:text-red-300 mb-1.5">نکات منفی</p>
              <ul className="space-y-1.5">
                {data.negatives.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-foreground/90 bg-red-50/70 dark:bg-red-500/12 border border-red-100 dark:border-red-500/35 rounded-lg px-2.5 py-1.5">
                    <X size="1rem" className="text-red-500 dark:text-red-300 flex-shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}

export { AIDescription };

export function makeAIDescriptionFetcher(
  entity: "staff" | "consultant" | "property",
  id: string | number,
  csrfToken?: string
): (signal?: AbortSignal) => Promise<AIDescription | null> {
  return async (signal) => {
    const res = await apiFetch(
      `/common/api/ai/${entity}/${id}/`,
      { method: "POST", signal, notifyErrors: false, retryCsrf: false },
      csrfToken
    );
    const payload = await readJson(res, { notifyErrors: false });
    if (res.status === 503 && ["ai_unavailable", "ai_disabled"].includes(payload?.code)) return null;
    if (!res.ok) {
      throw new Error(apiErrorMessage(payload, "خطا در دریافت توصیف"));
    }
    const invalidMessage = "پاسخ تحلیل نامعتبر است؛ لطفاً دوباره تلاش کنید.";
    const normalizeList = (value: unknown): string[] => {
      if (value == null) return [];
      if (!Array.isArray(value) || value.some(item => typeof item !== "string")) {
        throw new Error(invalidMessage);
      }
      return value.map(item => item.trim()).filter(Boolean);
    };
    if (payload != null && (typeof payload !== "object" || Array.isArray(payload))) {
      throw new Error(invalidMessage);
    }
    if (payload?.summary != null && typeof payload.summary !== "string") {
      throw new Error(invalidMessage);
    }
    const summary = typeof payload?.summary === "string" ? payload.summary.trim() : "";
    const positives = normalizeList(payload?.positives);
    const negatives = normalizeList(payload?.negatives);
    if (!summary && !positives.length && !negatives.length) {
      throw new Error("پاسخ تحلیل خالی است؛ نتیجه‌ای دریافت نشد.");
    }
    const validTimestamp = (value: unknown): string | undefined =>
      typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined;
    return {
      positives,
      negatives,
      summary,
      generated_at: validTimestamp(payload.generated_at),
      next_refresh_at: validTimestamp(payload.next_refresh_at),
      provider:
        typeof payload.provider?.name === "string" &&
        typeof payload.provider?.model === "string"
          ? { name: payload.provider.name, model: payload.provider.model }
          : undefined,
    };
  };
}
