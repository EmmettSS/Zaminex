import { FollowUpResolution } from "../components/FollowUpResolution";
import React, { useEffect, useRef } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, FileText, RefreshCw, UserRound } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { statusBadge } from "../../../shared/components/ui/StatusBadge";
import { TaskRelatedLink } from "../../../shared/components/TaskRelatedLink";
import { formatJalaliDT } from "../../../shared/lib/jdate";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-medium break-words">{children || "—"}</dd></div>;
}

export function FollowUpDetails({ id, record, loading, error, onBack, onRetry, actions, actionError, embedded = false }: {
  id: string;
  record: Record<string, any> | null;
  loading: boolean;
  error: string;
  onBack: () => void;
  onRetry: () => void;
  actions?: React.ReactNode;
  actionError?: string;
  embedded?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [id, loading]);
  const nextAction = record?.nextAction || record?.next_action;
  const nextDate = record?.nextActionAt || record?.next_action_at;
  const creator = record?.creator || "نامشخص (رکورد قدیمی)";
  return <section aria-label="جزئیات پیگیری" className="space-y-6">
    {!embedded ? <Btn variant="ghost" size="sm" onClick={onBack}><ArrowRight size="1rem" aria-hidden="true" />بازگشت به پیگیری‌ها</Btn> : null}
    {actionError ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{actionError}</p> : null}
    {loading ? <div role="status" className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">در حال دریافت پیگیری…</div> : error ? <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
      <h1 className="text-page-title font-bold" ref={heading} tabIndex={-1}>پیگیری در دسترس نیست</h1>
      <p role="alert" className="text-sm text-destructive">{error}</p>
      <Btn variant="secondary" onClick={onRetry}><RefreshCw size="1rem" aria-hidden="true" />تلاش دوباره</Btn>
    </div> : record ? <>
      <header className="flex items-start justify-between gap-6 border-b border-border pb-6">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">{statusBadge(record.type)}{statusBadge(record.status)}{record.is_archived ? <Badge label="بایگانی‌شده" variant="muted" /> : null}</div>
          <h1 ref={heading} tabIndex={-1} className="text-page-title font-bold leading-relaxed break-words focus:outline-none">{record.title || "جزئیات پیگیری"}</h1>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays size="1rem" aria-hidden="true" />{formatJalaliDT(record.date || record.scheduled_at)}</p>
        </div>
        {actions ? <div className="shrink-0 rounded-xl border border-border bg-card p-1">{actions}</div> : null}
      </header>
      <div className="grid items-start gap-6 md:grid-cols-3">
        <div className="min-w-0 rounded-2xl border border-border bg-card px-6 md:col-span-2 divide-y divide-border">
          <section className="py-6 space-y-3" aria-labelledby="followup-notes-heading">
            <h2 id="followup-notes-heading" className="flex items-center gap-2 text-base font-semibold"><FileText size="1.125rem" className="text-muted-foreground" aria-hidden="true" />شرح پیگیری</h2>
            <p className="text-sm leading-8 whitespace-pre-wrap break-words">{record.notes || record.description || "توضیحی برای این پیگیری ثبت نشده است."}</p>
          </section>
          <section className="py-6 space-y-3" aria-labelledby="followup-result-heading">
            <h2 id="followup-result-heading" className="flex items-center gap-2 text-base font-semibold"><CheckCircle2 size="1.125rem" className="text-muted-foreground" aria-hidden="true" />نتیجه پیگیری</h2>
            <p className="text-sm leading-8 whitespace-pre-wrap break-words">{record.outcome || (record.status === "cancelled" ? "این پیگیری لغو شده است؛ انجام‌شده محسوب نمی‌شود." : "هنوز نتیجه‌ای برای این پیگیری ثبت نشده است.")}</p>
            <FollowUpResolution record={record} />
            {record.completed_at ? <p className="text-xs text-muted-foreground">زمان تکمیل: {formatJalaliDT(record.completed_at)}</p> : null}
          </section>
          {nextAction ? <section className="py-6 space-y-3" aria-labelledby="followup-next-heading">
            <h2 id="followup-next-heading" className="flex items-center gap-2 text-base font-semibold"><Clock3 size="1.125rem" className="text-muted-foreground" aria-hidden="true" />اقدام بعدی</h2>
            <p className="text-sm leading-8 whitespace-pre-wrap break-words">{nextAction}</p>
            {nextDate ? <p className="text-xs text-muted-foreground">{formatJalaliDT(nextDate)}</p> : null}
          </section> : null}
        </div>
        <aside className="min-w-0 rounded-2xl border border-border bg-card p-6 space-y-5" aria-label="اطلاعات پیگیری">
          <h2 className="flex items-center gap-2 text-base font-semibold"><UserRound size="1.125rem" className="text-muted-foreground" aria-hidden="true" />اطلاعات پیگیری</h2>
          <dl className="space-y-5">
            <Detail label="مخاطب">{record.contact || record.contact_name}</Detail>
            <Detail label="کارشناس مسئول">{record.consultant || record.consultant_name}</Detail>
            <Detail label="ثبت‌کننده">{creator}</Detail>
            {record.createdAt ? <Detail label="زمان ثبت">{formatJalaliDT(record.createdAt)}</Detail> : null}
          </dl>
          <div className="border-t border-border pt-3"><TaskRelatedLink task={record} /></div>
        </aside>
      </div>
    </> : <p role="status" className="text-sm text-muted-foreground">اطلاعات پیگیری دریافت نشد.</p>}
  </section>;
}
