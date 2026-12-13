import { useErrorState } from "../../../shared/lib/useErrorState";
import React, { useState } from "react";
import { X, Clock3, Check, Archive, Trash2 } from "lucide-react";
import { WorkspaceDialog } from "../../../shared/components/WorkspaceDialog";
import { ActionMenu } from "../../../shared/components/ActionMenu";
import { Btn } from "../../../shared/components/ui/Btn";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { apiFetch, readJson, apiErrorMessage } from "../../../shared/lib/apiClient";
import { usePermissions } from "../../../shared/lib/permissions";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { FollowUpDetails } from "../pages/FollowUpDetails";

export type FollowUpAction = "view" | "complete" | "reschedule";
type Props = {
  id: string;
  record: Record<string, any> | null;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onClose: () => void;
  onChanged?: () => void;
  initialAction?: FollowUpAction;
  csrfToken?: string;
};

/** One dialog owns the record and its commands; forms replace its body, never stack dialogs. */
export function FollowUpDialog({ id, record, loading = false, error = "", onRetry, onClose, onChanged, initialAction = "view", csrfToken }: Props) {
  const { can } = usePermissions();
  const canManage = can("followup.manage");
  const scheduled = Boolean(record && !record.is_archived && record.status === "scheduled");
  const canComplete = canManage && scheduled && !error && !loading && !record?.managedByWorkflow;
  const canPostpone = canComplete && record?.canReschedule === true;
  const [mode, setMode] = useState<FollowUpAction | "delete">(initialAction);
  const [outcome, setOutcome] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [date, setDate] = useState("");
  const [commandError, setCommandError] = useErrorState("");
  const [saving, setSaving] = useState(false);
  const commandAllowed = mode === "complete" ? canComplete : mode === "reschedule" ? canPostpone : mode === "delete" ? canManage && !record?.linkedTaskId : true;
  const activeMode = commandAllowed ? mode : "view";
  const close = () => { if (!saving) onClose(); };
  const start = (next: FollowUpAction | "delete") => { setMode(next); setCommandError(""); };

  async function run(action: string, payload: Record<string, unknown> = {}) {
    if (!record || saving || !canManage) return;
    setSaving(true); setCommandError("");
    try {
      const deleting = action === "delete";
      const response = await apiFetch(`/followups/api/followups/${id}/${deleting ? "" : `${action}/`}`, {
        method: deleting ? "DELETE" : "POST",
        ...(deleting ? {} : {body: JSON.stringify({...payload, version: record.version})}),
      }, csrfToken);
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "ذخیره انجام نشد؛ دوباره تلاش کنید."));
      onChanged?.();
      window.dispatchEvent(new Event("work-items-changed"));
      onClose();
    } catch (caught) { setCommandError(caught instanceof Error ? caught.message : "ذخیره انجام نشد."); }
    finally { setSaving(false); }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!record || saving || !commandAllowed) return;
    const complete = activeMode === "complete";
    if (!outcome.trim()) { setCommandError(complete ? "نتیجه واقعی پیگیری را بنویسید." : "دلیل تعویق را بنویسید."); return; }
    if ((!complete || nextAction.trim() || date) && (!date || !Number.isFinite(Date.parse(date)) || Date.parse(date) <= Date.now())) {
      setCommandError("تاریخ و ساعت معتبر در آینده انتخاب کنید."); return;
    }
    if (complete && Boolean(nextAction.trim()) !== Boolean(date)) { setCommandError("اقدام بعدی و زمان آن را با هم وارد کنید."); return; }
    if (!complete && Date.parse(date) <= Date.parse(record.date || record.scheduled_at)) { setCommandError("زمان جدید باید بعد از زمان فعلی پیگیری باشد."); return; }
    void run(complete ? "complete" : "reschedule", complete
      ? {outcome: outcome.trim(), probability: record.probability ?? 50, ...(nextAction.trim() ? {next_action: nextAction.trim(), next_action_at: date} : {})}
      : {scheduled_at: date, reason: outcome.trim()});
  }

  return <WorkspaceDialog title={activeMode === "complete" ? "ثبت نتیجه پیگیری" : activeMode === "reschedule" ? "تعویق پیگیری" : "جزئیات پیگیری"} onClose={close} className="max-w-3xl">
    <div className="max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <p className="text-sm font-semibold">{activeMode === "view" ? "جزئیات پیگیری" : activeMode === "complete" ? "ثبت نتیجه پیگیری" : activeMode === "reschedule" ? "تعویق پیگیری" : "حذف پیگیری"}</p>
        <button type="button" aria-label="بستن جزئیات پیگیری" disabled={saving} onClick={close} className="flex min-h-10 min-w-10 items-center justify-center rounded-lg hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"><X size="1.125rem" aria-hidden="true" /></button>
      </div>
      <div className="min-h-0 overflow-y-auto p-5">
        {activeMode === "view" || !record ? <FollowUpDetails embedded id={id} record={record} loading={loading} error={error} onBack={close} onRetry={onRetry || (() => undefined)} /> : activeMode === "delete" ? <div className="space-y-4">
          <h2 className="font-semibold">حذف «{record.title}»؟</h2><p className="text-sm">این پیگیری برای همیشه حذف خواهد شد.</p>
          <div className="flex gap-2"><Btn variant="danger" disabled={saving} onClick={() => void run("delete")}>تأیید حذف</Btn><Btn variant="secondary" disabled={saving} onClick={() => start("view")}>انصراف</Btn></div>
        </div> : <form noValidate onSubmit={submit} className="space-y-5">
          <h2 className="font-semibold leading-relaxed">{record.title}</h2>
          <label className="block text-sm">{activeMode === "complete" ? "نتیجه پیگیری" : "دلیل تعویق"}<textarea autoFocus value={outcome} onChange={event => setOutcome(event.target.value)} rows={4} className="mt-2 block w-full rounded-xl border border-input bg-input-background p-3 resize-none" /></label>
          {activeMode === "complete" ? <label className="block text-sm">اقدام بعدی (اختیاری)<input value={nextAction} onChange={event => setNextAction(event.target.value)} className="mt-2 block w-full rounded-xl border border-input bg-input-background p-3" /></label> : null}
          <JalaliDateTimeInput name="followup-command-date" label={activeMode === "complete" ? "زمان اقدام بعدی" : "زمان جدید پیگیری"} value={date} onChange={setDate} required={activeMode === "reschedule"} />
          <div className="flex flex-wrap gap-2"><Btn type="submit" disabled={saving}>{saving ? "در حال ذخیره…" : activeMode === "complete" ? "ثبت نتیجه و تکمیل" : "ثبت تعویق"}</Btn><Btn variant="secondary" disabled={saving} onClick={() => start("view")}>انصراف</Btn></div>
        </form>}
        {commandError ? <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{commandError}</p> : null}
      </div>
      {record && !error && !loading && activeMode === "view" ? <footer className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-4">
        {canComplete ? <Btn disabled={saving} onClick={() => start("complete")}><Check size="1rem" aria-hidden="true" />ثبت نتیجه</Btn> : null}
        {canPostpone ? <Btn variant="secondary" disabled={saving} onClick={() => start("reschedule")}><Clock3 size="1rem" aria-hidden="true" />تعویق</Btn> : null}
        <Btn variant="ghost" disabled={saving} onClick={close}>بستن</Btn>
        {canManage ? <div className="mr-auto"><ActionMenu actions={[
          {label: record.is_archived ? "بازگردانی از بایگانی" : "بایگانی", icon: <Archive size="1rem" />, onClick: () => { void run(record.is_archived ? "unarchive" : "archive"); }},
          ...(!record.linkedTaskId ? [{label: "حذف", icon: <Trash2 size="1rem" />, onClick: () => start("delete"), danger: true}] : []),
        ]} /></div> : null}
      </footer> : null}
    </div>
  </WorkspaceDialog>;
}

/** Used by every task entry point, without opening a task modal underneath it. */
export function LinkedFollowUpDialog({ id, onClose, onChanged, initialAction = "view" }: {id: string; onClose: () => void; onChanged?: () => void; initialAction?: FollowUpAction}) {
  const linked = useLinkedRecord("/followups/api/followups/", "followup", id);
  return <FollowUpDialog id={id} record={linked.record} loading={linked.loading} error={linked.error} onRetry={linked.reload} onClose={onClose} onChanged={onChanged} initialAction={initialAction} />;
}
