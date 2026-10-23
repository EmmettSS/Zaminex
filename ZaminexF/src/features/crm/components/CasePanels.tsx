import React, { useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Btn, Field, inputCls } from "../components/CrmUIKit";
import type { Row } from "../types";

export function CaseActivityPanel({ csrfToken, subject, subjectType }: { csrfToken: string; subject: Row; subjectType: "property_case" | "inquiry" }) {
  const resource = subjectType === "property_case" ? "property-cases" : "inquiries";
  const subjectField = subjectType;
  const timelineUrl = `/crm/api/${resource}/${subject.id}/timeline/`;
  const { data, error, loading, reload } = useLoad([timelineUrl], csrfToken);
  const [message, setMessage] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const assignedId = subject.assigned_to ? Number(subject.assigned_to) : null;
  const events: Row[] = data[timelineUrl] || [];

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!taskTitle.trim() || !taskDue) return;
    try {
      await post(csrfToken, "/tasks/api/tasks/", {
        title: taskTitle.trim(),
        description: "",
        task_type: "FOLLOW_UP",
        priority: "MEDIUM",
        assigned_to: assignedId,
        due_date: taskDue,
        [subjectField]: Number(subject.id),
      });
      setTaskTitle("");
      setTaskDue("");
      setMessage("وظیفهٔ مرتبط ثبت شد.");
      reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "ثبت وظیفه ناموفق بود.");
    }
  }

  async function createFollowup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assignedId) {
      setMessage("برای ثبت پیگیری ابتدا باید مسئول پرونده مشخص شود.");
      return;
    }
    if (!followupTitle.trim() || !followupDate) return;
    try {
      await post(csrfToken, "/followups/api/followups/", {
        title: followupTitle.trim(),
        type: "Call",
        contact: subject.contact_name || subject.code,
        date: new Date(followupDate).toISOString(),
        consultantId: assignedId,
        [subjectField === "property_case" ? "propertyCaseId" : "inquiryId"]: Number(subject.id),
        notes: "",
      });
      setFollowupTitle("");
      setFollowupDate("");
      setMessage("پیگیریِ مرتبط ثبت شد.");
      reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "ثبت پیگیری ناموفق بود.");
    }
  }

  return (
    <section className="space-y-3 border-t pt-4">
      <div><h4 className="font-bold">فعالیت و timeline</h4><p className="text-xs text-muted-foreground">سوابق پرونده، ارجاع، بررسی، مذاکره، وظایف و پیگیری‌های مرتبط.</p></div>
      {message ? <div role="status" className="rounded-lg bg-surface-muted px-3 py-2 text-xs">{message}</div> : null}
      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/12 dark:text-red-300">{error}</div> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <form onSubmit={createTask} className="space-y-2 rounded-xl border p-3">
          <strong className="text-sm">وظیفهٔ مرتبط</strong>
          <input aria-label="عنوان وظیفه" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="عنوان وظیفه" className={inputCls} required />
          <input aria-label="موعد وظیفه" type="date" value={taskDue} onChange={(event) => setTaskDue(event.target.value)} className={inputCls} required />
          <Btn type="submit" color="light" disabled={!taskTitle.trim() || !taskDue}>ثبت وظیفه</Btn>
        </form>
        <form onSubmit={createFollowup} className="space-y-2 rounded-xl border p-3">
          <strong className="text-sm">پیگیریِ مرتبط</strong>
          <input aria-label="عنوان پیگیری" value={followupTitle} onChange={(event) => setFollowupTitle(event.target.value)} placeholder="عنوان پیگیری" className={inputCls} required />
          <input aria-label="زمان پیگیری" type="datetime-local" value={followupDate} onChange={(event) => setFollowupDate(event.target.value)} className={inputCls} required />
          <Btn type="submit" color="light" disabled={!assignedId || !followupTitle.trim() || !followupDate}>ثبت پیگیری</Btn>
        </form>
      </div>
      {loading ? <div className="text-center text-xs text-muted-foreground">در حال بارگذاری timeline…</div> : null}
      <div className="max-h-80 space-y-2 overflow-y-auto">
        {events.map((item) => (
          <article key={item.id} className="rounded-xl border p-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2"><strong>{item.title}</strong><time className="text-xs text-muted-foreground">{item.at ? new Date(item.at).toLocaleString("fa-IR") : ""}</time></div>
            {item.detail ? <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{item.detail}</p> : null}
            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">{item.status ? <span>وضعیت: {item.status}</span> : null}{item.assigned_to ? <span>مسئول: {item.assigned_to}</span> : null}{item.due ? <span>موعد: {new Date(item.due).toLocaleString("fa-IR")}</span> : null}{item.actor ? <span>ثبت‌کننده: {item.actor}</span> : null}</div>
          </article>
        ))}
        {!loading && !events.length ? <div className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">هنوز رویدادی ثبت نشده است.</div> : null}
      </div>
    </section>
  );
}

export function CaseManagementActions({ csrfToken, subject, subjectType, scopes, candidates, enabled, onChanged }: { csrfToken: string; subject: Row; subjectType: "property_case" | "inquiry"; scopes: Row[]; candidates: Row[]; enabled: boolean; onChanged: () => void }) {
  const [message, setMessage] = useState("");
  const [legacyNote, setLegacyNote] = useState("");
  if (!enabled) return null;

  const resource = subjectType === "property_case" ? "property-cases" : "inquiries";
  const availableScopes = scopes.filter((scope) => scope.is_active && String(scope.id) !== String(subject.scope ?? ""));
  const duplicateCandidates = candidates.filter((candidate) =>
    String(candidate.id) !== String(subject.id) && String(candidate.scope ?? "") === String(subject.scope ?? ""),
  );

  async function run(url: string, body: Row, successMessage: string) {
    try {
      await post(csrfToken, url, body);
      setMessage(successMessage);
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "عملیات پرونده ناموفق بود.");
    }
  }

  return (
    <section className="space-y-3 border-t pt-4">
      <div><h4 className="font-bold">مدیریت وضعیت و رنج</h4><p className="text-xs text-muted-foreground">انتقال پرونده مسئول فعلی را پاک می‌کند؛ تغییر وضعیت و انتقال، نسخه و تاریخچه را ثبت می‌کنند.</p></div>
      {message ? <div role="status" className="rounded-lg bg-surface-muted px-3 py-2 text-xs">{message}</div> : null}
      {subjectType === "property_case" && subject.is_legacy && subject.legacy_review_status === "NEEDS_REVIEW" ? (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
          <p className="text-xs text-amber-900 dark:text-amber-200">این پرونده از داده قدیمی منتقل شده است. مالک، رنج و مسئول را با سند اصلی مقایسه کنید؛ تا ثبت بازبینی، داده به‌عنوان تأییدشده استفاده نمی‌شود.</p>
          <Field label="یادداشت بازبینی"><input value={legacyNote} onChange={(event) => setLegacyNote(event.target.value)} className={inputCls} /></Field>
          <Btn type="button" onClick={() => void run(`/crm/api/property-cases/${subject.id}/review_legacy/`, { legacy_review_status: "REVIEWED", notes: legacyNote }, "بازبینی پرونده ثبت شد.")}>ثبت بازبینی پرونده</Btn>
        </div>
      ) : null}
      <form onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const scopeId = Number(form.get("scope"));
        if (!scopeId || !availableScopes.some((scope) => Number(scope.id) === scopeId)) {
          setMessage("رنج مقصد فعال و مجاز را انتخاب کنید.");
          return;
        }
        void run(`/crm/api/${resource}/${subject.id}/transfer_scope/`, {
          scope: scopeId,
          reason: String(form.get("reason") || "").trim(),
          version: subject.version,
        }, "پرونده به رنج انتخاب‌شده منتقل شد.");
      }} className="grid gap-2 rounded-xl border p-3 md:grid-cols-3">
        <Field label="انتقال به رنج"><select name="scope" required className={inputCls}><option value="">انتخاب رنج مقصد</option>{availableScopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.name}</option>)}</select></Field>
        <Field label="دلیل انتقال"><input name="reason" className={inputCls} /></Field>
        <div className="flex items-end"><Btn type="submit" color="light" disabled={!availableScopes.length}>انتقال رنج</Btn></div>
        {!availableScopes.length ? <p className="text-xs text-muted-foreground md:col-span-3">رنج فعال دیگری برای انتقال در دسترس نیست.</p> : null}
      </form>
      <form onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const status = String(form.get("status") || "");
        const reason = String(form.get("closure_reason") || "").trim();
        const duplicateId = String(form.get("duplicate_of") || "");
        if ((status === "CLOSED" || status === "DUPLICATE") && !reason) {
          setMessage("برای بستن پرونده یا ثبت تکراری، دلیل الزامی است.");
          return;
        }
        if (status === "DUPLICATE" && !duplicateCandidates.some((candidate) => String(candidate.id) === duplicateId)) {
          setMessage("پروندهٔ اصلی باید از همان نوع و همان رنج انتخاب شود.");
          return;
        }
        void run(`/crm/api/${resource}/${subject.id}/change_status/`, {
          status,
          closure_reason: reason,
          ...(status === "DUPLICATE" ? { duplicate_of: Number(duplicateId) } : {}),
          version: subject.version,
        }, "وضعیت پرونده تغییر کرد.");
      }} className="grid gap-2 rounded-xl border p-3 md:grid-cols-3">
        <Field label="وضعیت پرونده"><select name="status" defaultValue={subject.status || "ACTIVE"} className={inputCls}><option value="ACTIVE">فعال</option><option value="COMPLETED">تکمیل‌شده</option><option value="CLOSED">بسته</option><option value="DUPLICATE">تکراری</option></select></Field>
        <Field label="پروندهٔ اصلی در صورت تکراری بودن"><select name="duplicate_of" defaultValue={subject.duplicate_of || ""} className={inputCls}><option value="">انتخاب پروندهٔ اصلی</option>{duplicateCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.code} · {candidate.contact_name || candidate.property_title || ""}</option>)}</select></Field>
        <Field label="دلیل بستن/تکراری بودن"><input name="closure_reason" defaultValue={subject.closure_reason || ""} className={inputCls} /></Field>
        <div className="md:col-span-3"><Btn type="submit" color="light">ثبت تغییر وضعیت</Btn></div>
      </form>
    </section>
  );
}
