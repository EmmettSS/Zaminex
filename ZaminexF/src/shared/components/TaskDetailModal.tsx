import { useErrorState } from "../lib/useErrorState";
import { TaskDeadline } from "./TaskDeadline";
import { JalaliDateTimeInput } from "./ui/JalaliDateTimeInput";
import { LinkedFollowUpDialog } from "../../features/followups/components/FollowUpDialog";
import { TaskRelatedLink } from "./TaskRelatedLink";
import React, { useState, useCallback, useEffect, useRef } from "react";
import { cx } from "../lib/utils";
import { BadgeV } from "../lib/types";
import { ChevronLeft, ChevronRight, ChevronDown, Check, X, Archive, Trash2, Download, RefreshCw, Clock, Building2, Eye, Edit2, CheckCircle2, MoreVertical, MapPin, User, Lock, Key, Send, Loader2, Shield, Filter, Plus, CheckSquare, BellRing, LayoutDashboard, FileText, Users, Activity, Settings, LogOut } from "lucide-react";
import { Badge } from "./ui/Badge";
import { Btn } from "./ui/Btn";
import { Card } from "./ui/Card";
import { ProfileAvatar } from "./ui/ProfileAvatar";
import { Input } from "./ui/Input";
import { JalaliDateInput } from "./ui/JalaliDateInput";
import { formatJalali, formatJalaliDateTime } from "../lib/jdate";
import { SelectField } from "./ui/SelectField";
import { KpiCard } from "./ui/KpiCard";
import { PageHeader } from "./ui/PageHeader";
import { EmptyState } from "./ui/EmptyState";
import { toast, toPersianTaskStatus, isTaskOverdue } from "../lib/utils";
import { apiFetch, readJson } from "../lib/apiClient";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { statusBadge } from "./ui/StatusBadge";
import { TASK_STATUSES } from "../lib/constants";
import { ConfirmModal } from "./ConfirmModal";

function formatHistoryValue(value?: string | null) {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.includes("T") ? formatJalaliDateTime(value).full : formatJalali(value);
  return value;
}

type TaskDetailProps = { task: any; onClose: () => void; onSave?: (patch: Record<string, any>) => Promise<void> | void; onDelete?: () => Promise<void> | void; canDelete?: boolean; initialAction?: "view" | "reschedule" | "complete"; onFollowupChanged?: () => void };

function TaskDetailModal(props: TaskDetailProps) {
  if (props.task.followupId) return <LinkedFollowUpDialog id={String(props.task.followupId)} onClose={props.onClose} onChanged={props.onFollowupChanged} initialAction={props.initialAction} />;
  return <StandaloneTaskDetailModal {...props} />;
}

function StandaloneTaskDetailModal({ task, onClose, onSave, onDelete, canDelete = true, initialAction = "view" }: TaskDetailProps) {
  const [postponing, setPostponing] = useState(initialAction === "reschedule");
  const [newDue, setNewDue] = useState("");
  const [reason, setReason] = useState("");
  const [rescheduleError, setRescheduleError] = useErrorState("");
  const [status, setStatus] = useState(task.status);
  const [note, setNote] = useState(task.note || "");
  const [completionDate, setCompletionDate] = useState(task.completionDate || task.completed_at || "");
  const [history, setHistory] = useState<{ id: string | number; title: string; from?: string | null; to?: string | null; user: string; createdAt?: string | null; changes?: { fromLabel?: string; toLabel?: string }[] }[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fallback = [{
      id: `create-${task.id}`,
      title: "ایجاد وظیفه",
      user: task.creator || "سیستم",
      createdAt: task.created_at || null,
    }];
    const load = async () => {
      setHistoryLoading(true);
      try {
        const res = await apiFetch(`/tasks/api/tasks/${task.id}/history/`, { method: "GET" });
        const data = await readJson(res);
        if (!res.ok) throw new Error("history");
        const rows = Array.isArray(data?.results) ? data.results : [];
        const mapped = rows.map((row: any) => ({
          id: row.id,
          title: row.title || row.actionLabel || row.action || "تغییر",
          from: row.from,
          to: row.to,
          user: row.user || row.userName || "سیستم",
          createdAt: row.createdAt || null,
          changes: Array.isArray(row.changes) ? row.changes : [],
        }));
        if (!cancelled) setHistory(mapped.length ? mapped : fallback);
      } catch {
        if (!cancelled) setHistory(fallback);
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [task.id, task.updated_at, task.creator, task.created_at]);

  const postpone = async () => {
    if (!task.canReschedule || !newDue || !reason.trim() || saving) return;
    setSaving(true);
    setRescheduleError("");
    try {
      const response = await apiFetch(`/tasks/api/tasks/${task.id}/reschedule/`, {
        method: "POST",
        body: JSON.stringify({ due_at: newDue, reason: reason.trim(), expected_updated_at: task.updated_at }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : typeof data?.error === "string" ? data.error : "تغییر موعد انجام نشد؛ تاریخ و دلیل را بررسی کنید و دوباره تلاش کنید.");
      window.dispatchEvent(new Event("work-items-changed"));
      toast({ type: "success", message: "موعد کار تغییر کرد و دلیل آن ثبت شد." });
      onClose();
    } catch (error: any) {
      setRescheduleError(error?.message || "خطا در تغییر موعد");
    } finally { setSaving(false); }
  };

  const persist = async () => {
    if (!onSave) {
      toast({ type: "success", message: "وظیفه بروزرسانی شد." });
      onClose();
      return;
    }
    try {
      setSaving(true);
      await onSave({ status, completionDate, note: note.trim() });
      toast({ type: "success", message: "وظیفه با موفقیت بروزرسانی شد." });
      onClose();
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطا در ذخیره تغییرات" });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!onDelete) return;
    try {
      setDeleting(true);
      await onDelete();
      toast({ type: "success", message: "وظیفه با موفقیت حذف شد." });
      setConfirmDelete(false);
      onClose();
    } catch (err: any) {
      setDeleting(false);
      setConfirmDelete(false);
      toast({ type: "error", message: err?.message || "خطا در حذف وظیفه" });
    }
  };

  return (
    <>
    <WorkspaceDialog title={confirmDelete ? "حذف وظیفه؟" : "جزئیات وظیفه"} onClose={() => { if (deleting) return; if (confirmDelete) setConfirmDelete(false); else onClose(); }}>
      {confirmDelete ? <Card className="p-6"><h3 className="font-semibold">حذف وظیفه؟</h3><p className="text-sm my-4">این وظیفه برای همیشه حذف خواهد شد. این عملیات قابل بازگشت نیست.</p><div className="flex gap-2"><Btn variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>انصراف</Btn><Btn variant="danger" size="sm" disabled={deleting} onClick={remove}>تأیید حذف</Btn></div></Card> : (
      <Card className="w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 p-5 border-b border-border flex-shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">{statusBadge(status)}{statusBadge(task.priority)}{task.taskType && <Badge label={task.taskType} variant="muted" />}</div>
            <h2 className="text-base font-bold">{task.title}</h2>
            <p className="text-xs text-muted-foreground mt-1">ایجاد توسط {task.creator || "—"}</p>
            <TaskDeadline task={task}/>
          </div>
          <button aria-label="بستن جزئیات وظیفه" onClick={onClose} className="p-1.5 hover:bg-secondary rounded-lg transition-colors flex-shrink-0"><X size="1rem" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {task.canReschedule === true ? <section className="rounded-xl border border-border p-3 space-y-3 bg-card"><Btn variant="secondary" size="sm" onClick={() => setPostponing(value => !value)} disabled={saving}>تعویق</Btn>{postponing ? <><p className="text-xs text-muted-foreground">تاریخ جدید و دلیل تغییر در سابقه کار ثبت می‌شود.</p><JalaliDateTimeInput name="new-task-due-at" label="موعد جدید" value={newDue} onChange={setNewDue} required /><label className="block text-xs">دلیل تغییر موعد<Input value={reason} onChange={setReason} textarea rows={2} /></label>{rescheduleError ? <p role="alert" className="text-sm text-destructive">{rescheduleError}</p> : null}<Btn size="sm" onClick={postpone} disabled={saving || !newDue || !reason.trim()}>{saving ? "در حال ثبت…" : "ثبت موعد جدید"}</Btn></> : null}</section> : null}
          {task.description && (
            <div><p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">توضیحات</p><p className="text-sm text-foreground leading-relaxed bg-secondary rounded-xl p-3">{task.description}</p></div>
          )}
          {task.note && (
            <div><p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">یادداشت</p><p className="text-sm text-foreground leading-relaxed bg-secondary rounded-xl p-3 whitespace-pre-wrap">{task.note}</p></div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <SelectField label="بروزرسانی وضعیت" value={status} onChange={setStatus} options={TASK_STATUSES.map((s) => ({ label: toPersianTaskStatus(s), value: s }))} />
            {status === "COMPLETED" && <JalaliDateInput label="تاریخ تکمیل" value={completionDate} onChange={setCompletionDate} />}
          </div>

          <TaskRelatedLink task={task} onOpen={onClose} />
          {(task.property || task.propertyId) && <div className="flex items-center gap-2 p-3 bg-secondary rounded-xl text-xs"><Building2 size="1rem" className="text-muted-foreground" /><span className="text-muted-foreground">ملک:</span><span className="font-medium">{task.property_detail?.title || task.property_detail?.internal_code || "—"}</span></div>}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">افزودن یادداشت</p>
            <Input placeholder="یادداشتی درباره این وظیفه بنویسید…" value={note} onChange={setNote} textarea rows={3} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">سابقه تغییرات</p>
            <div className="relative">
              <div className="absolute right-3 top-0 bottom-0 w-[0.0625rem] bg-border" />
              <div className="space-y-3 pr-8">
                {historyLoading && <p className="text-xs text-muted-foreground">در حال بارگذاری سابقه…</p>}
                {!historyLoading && history.map((h) => {
                  const when = formatJalaliDateTime(h.createdAt);
                  const extraChanges = (h.changes || []).filter((c) => c.fromLabel && c.toLabel);
                  const showPrimary = Boolean(h.from && h.to) && extraChanges.length <= 1;
                  return (
                    <div key={h.id} className="relative">
                      <div className="absolute -right-5 top-1.5 w-2 h-2 rounded-full bg-primary/50 border-2 border-white" />
                      <div className="bg-secondary rounded-xl p-3">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-semibold">{h.title}</span>
                          <span className="text-xs text-muted-foreground font-mono tabular-nums flex-shrink-0">{when.time}</span>
                        </div>
                        {showPrimary && <p className="text-xs text-muted-foreground"><span className="line-through">{formatHistoryValue(h.from)}</span> → <span className="font-medium text-foreground">{formatHistoryValue(h.to)}</span></p>}
                        {!showPrimary && extraChanges.length > 1 && extraChanges.map((c, i) => (
                          <p key={i} className="text-xs text-muted-foreground"><span className="line-through">{formatHistoryValue(c.fromLabel)}</span> → <span className="font-medium text-foreground">{formatHistoryValue(c.toLabel)}</span></p>
                        ))}
                        <p className="text-xs text-muted-foreground mt-1">توسط {h.user}{when.date && when.date !== "—" ? ` · ${when.date}` : ""}</p>
                      </div>
                    </div>
                  );
                })}
                {!historyLoading && history.length === 0 && <p className="text-xs text-muted-foreground">سابقه‌ای ثبت نشده است.</p>}
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-2 justify-end p-5 border-t border-border flex-shrink-0">
          <Btn variant="secondary" size="sm" onClick={onClose}>بستن</Btn>
          <Btn variant="primary" size="sm" onClick={persist} disabled={saving}><Check size="1rem" />{saving ? "در حال ذخیره…" : "ذخیره تغییرات"}</Btn>
          {onDelete && canDelete && <Btn variant="danger" size="sm" onClick={() => setConfirmDelete(true)} disabled={deleting}><Trash2 size="1rem" />{deleting ? "در حال حذف…" : "حذف وظیفه"}</Btn>}
        </div>
      </Card>
      )}
    </WorkspaceDialog>
    </>
  );
}


export { TaskDetailModal };
