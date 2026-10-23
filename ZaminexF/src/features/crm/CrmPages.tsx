import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiErrorMessage, apiFetch, readJson } from "../../shared/lib/apiClient";
import type { Page } from "../../shared/lib/types";
import { JalaliDateTimeInput } from "../../shared/components/ui/JalaliDateTimeInput";
import { usePermissions } from "../../shared/lib/permissions";

type Props = {
  csrfToken: string;
  page: Page;
  role: string;
  recordId?: string | null;
  embedded?: boolean;
  navigate: (page: Page, id?: string | number) => void;
};

type Row = Record<string, any>;

const faNum = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString("fa-IR") : String(value);
};

const stageLabels: Record<string, string> = {
  LEAD: "پذیرش سرنخ",
  ASSIGNMENT: "ارجاع",
  ACCEPTANCE: "پذیرش مسئول",
  APPRAISAL: "کارشناسی",
  REVIEW: "بررسی مدیر",
  PROPERTY_FILE: "فایل عرضه",
  NEEDS: "تکمیل نیاز",
  INTRODUCTION: "معرفی فایل",
  VIEWING: "بازدید",
  NEGOTIATION: "مذاکره",
  COMPLETED: "تکمیل‌شده",
  CLOSED: "بسته",
  DUPLICATE: "تکراری",
};

function useLoad(urls: string[], csrfToken: string, deps: unknown[] = []) {
  const [data, setData] = useState<Record<string, any>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    const requestId = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const out: Record<string, any> = {};
      for (const url of urls.filter(Boolean)) {
        const collected: any[] = [];
        const visited = new Set<string>();
        const initialUrl = new URL(url, window.location.origin);
        if (!initialUrl.searchParams.has("page_size")) initialUrl.searchParams.set("page_size", "100");
        let nextUrl: string | null = `${initialUrl.pathname}${initialUrl.search}`;
        while (nextUrl) {
          if (visited.has(nextUrl)) throw new Error("پاسخ صفحه‌بندی سرور معتبر نیست.");
          visited.add(nextUrl);
          const res = await apiFetch(nextUrl, { method: "GET", signal: controller.signal }, csrfToken);
          const body = await readJson(res);
          if (!res.ok) throw new Error(apiErrorMessage(body, "خطا در دریافت اطلاعات"));
          if (Array.isArray(body)) {
            out[url] = body;
            nextUrl = null;
          } else if (Array.isArray(body?.results)) {
            collected.push(...body.results);
            if (!body.next) {
              out[url] = collected;
              nextUrl = null;
            } else {
              const parsedNext = new URL(body.next, window.location.origin);
              if (!parsedNext.pathname.startsWith("/")) throw new Error("پیوند صفحه‌بندی سرور معتبر نیست.");
              nextUrl = `${parsedNext.pathname}${parsedNext.search}`;
            }
          } else {
            out[url] = body;
            nextUrl = null;
          }
        }
      }
      if (requestId === requestSequence.current) setData(out);
    } catch (e) {
      if (!controller.signal.aborted && requestId === requestSequence.current) {
        setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات");
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [csrfToken, urls.join("|")]);
  useEffect(() => {
    void load();
    return () => {
      activeController.current?.abort();
      requestSequence.current += 1;
    };
  }, [load, ...deps]);
  return { data, error, loading, reload: load };
}

async function patchRecord(csrfToken: string, url: string, body: Row = {}) {
  const res = await apiFetch(url, { method: "PATCH", body: JSON.stringify(body) }, csrfToken);
  const data = await readJson(res);
  if (!res.ok) throw new Error(apiErrorMessage(data, "عملیات ناموفق بود"));
  return data;
}

type PendingPost = { key: string; expiresAt: number };
const pendingPostKeys = new Map<string, PendingPost>();
const inFlightPosts = new Map<string, Promise<any>>();

function newIdempotencyKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function post(csrfToken: string, url: string, body: Row = {}) {
  const serializedBody = JSON.stringify(body);
  const signature = `${url}\n${serializedBody}`;
  const inFlight = inFlightPosts.get(signature);
  if (inFlight) return inFlight;

  const cached = pendingPostKeys.get(signature);
  const idempotencyKey = cached && cached.expiresAt > Date.now()
    ? cached.key
    : newIdempotencyKey();
  pendingPostKeys.set(signature, { key: idempotencyKey, expiresAt: Date.now() + 120_000 });

  const request = (async () => {
    const res = await apiFetch(url, {
      method: "POST",
      body: serializedBody,
      headers: { "Idempotency-Key": idempotencyKey },
    }, csrfToken);
    const data = await readJson(res);
    if (!res.ok) {
      if (res.status >= 400 && res.status < 500) pendingPostKeys.delete(signature);
      throw new Error(apiErrorMessage(data, "عملیات ناموفق بود"));
    }
    pendingPostKeys.delete(signature);
    return data;
  })();

  inFlightPosts.set(signature, request);
  try {
    return await request;
  } finally {
    if (inFlightPosts.get(signature) === request) inFlightPosts.delete(signature);
  }
}

async function patch(csrfToken: string, url: string, body: Row = {}) {
  const res = await apiFetch(url, {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "Idempotency-Key": newIdempotencyKey() },
  }, csrfToken);
  const data = await readJson(res);
  if (!res.ok) throw new Error(apiErrorMessage(data, "ذخیره تغییرات ناموفق بود"));
  return data;
}

const inFlightUploads = new Map<string, Promise<any>>();
const retryableUploadKeys = new Map<string, PendingPost>();

async function postForm(csrfToken: string, url: string, formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("فایل قرارداد را انتخاب کنید.");
  if (file.size > 10 * 1024 * 1024) throw new Error("حداکثر حجم پیوست قرارداد ۱۰ مگابایت است.");
  const fileDigest = typeof crypto !== "undefined" && crypto.subtle
    ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())))
        .map((byte) => byte.toString(16).padStart(2, "0")).join("")
    : `${file.name}:${file.size}:${file.lastModified}`;
  const signature = `${url}\n${String(formData.get("document_type") || "").trim()}\n${fileDigest}`;
  const inFlight = inFlightUploads.get(signature);
  if (inFlight) return inFlight;

  const cached = retryableUploadKeys.get(signature);
  const idempotencyKey = cached && cached.expiresAt > Date.now()
    ? cached.key
    : newIdempotencyKey();
  retryableUploadKeys.set(signature, { key: idempotencyKey, expiresAt: Date.now() + 120_000 });

  const request = (async () => {
    const res = await apiFetch(url, {
      method: "POST",
      body: formData,
      headers: { "Idempotency-Key": idempotencyKey },
    }, csrfToken);
    const data = await readJson(res);
    if (!res.ok) {
      if (res.status >= 400 && res.status < 500) retryableUploadKeys.delete(signature);
      throw new Error(apiErrorMessage(data, "بارگذاری پیوست ناموفق بود"));
    }
    retryableUploadKeys.delete(signature);
    return data;
  })();

  inFlightUploads.set(signature, request);
  try {
    return await request;
  } finally {
    if (inFlightUploads.get(signature) === request) inFlightUploads.delete(signature);
  }
}

function Shell({ title, subtitle, children, error, loading, onReload, embedded = false }: { title: string; subtitle?: string; children: React.ReactNode; error?: string; loading?: boolean; onReload?: () => void; embedded?: boolean }) {
  return (
    <div className={embedded ? "w-full space-y-4" : "mx-auto w-full max-w-7xl p-4 md:p-6"} dir="rtl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
          ) : (
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          )}
          {subtitle ? <p className="mt-1 text-xs md:text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {onReload ? <button type="button" onClick={onReload} className="rounded-xl border px-3.5 py-1.5 text-xs md:text-sm hover:bg-secondary transition-colors">تازه‌سازی</button> : null}
      </div>
      {error ? <div className="mb-4 rounded-xl bg-red-50 dark:bg-red-500/12 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</div> : null}
      {loading ? <div className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">در حال دریافت اطلاعات…</div> : children}
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border bg-card p-4 shadow-sm ${className}`}>{children}</div>;
}

function Btn({ children, onClick, color = "primary", type = "button", disabled = false }: { children: React.ReactNode; onClick?: () => void; color?: string; type?: "button" | "submit"; disabled?: boolean }) {
  const styles: Record<string, string> = {
    primary: "bg-emerald-700 text-white hover:bg-emerald-800",
    light: "border bg-card text-foreground hover:bg-secondary",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return <button type={type} onClick={onClick} disabled={disabled} className={`rounded-xl px-3 py-2 text-sm font-medium ${styles[color] || styles.primary} ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>{children}</button>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block text-muted-foreground">{label}</span>{children}</label>;
}

const inputCls = "w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-emerald-600 bg-background";

function SearchBar({ value, onChange, placeholder = "جست‌وجو در این فهرست…" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <div className="mb-4 max-w-xl">
      <label className="sr-only">جست‌وجو</label>
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={inputCls} />
    </div>
  );
}

function CaseActivityPanel({ csrfToken, subject, subjectType }: { csrfToken: string; subject: Row; subjectType: "property_case" | "inquiry" }) {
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
      {message ? <div className="rounded-lg bg-surface-muted px-3 py-2 text-xs">{message}</div> : null}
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

function CaseManagementActions({ csrfToken, subject, subjectType, scopes, candidates, enabled, onChanged }: { csrfToken: string; subject: Row; subjectType: "property_case" | "inquiry"; scopes: Row[]; candidates: Row[]; enabled: boolean; onChanged: () => void }) {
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

export default function CrmPages({ csrfToken, page, role, navigate, recordId, embedded = false }: Props) {
  const { can } = usePermissions();
  const canManageCases = role === "admin" || (role === "range_manager" && can("scope.manage"));
  if (page === "crm-contacts") return <Contacts csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} />;
  if (page === "crm-inbox") return <Inbox csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-property-register") return <PropertyRegister csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-property-cases") return <PropertyCases csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} canManageCases={canManageCases} />;
  if (page === "crm-inquiries") return <Inquiries csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} canManageCases={canManageCases} />;
  if (page === "crm-pipelines") return <Pipelines csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-deals") return <Deals csrfToken={csrfToken} />;
  if (page === "crm-contracts") return <Contracts csrfToken={csrfToken} role={role} />;
  if (page === "crm-finance") return <Finance csrfToken={csrfToken} />;
  if (page === "crm-scopes") return <Scopes csrfToken={csrfToken} />;
  if (page === "crm-deal-types") return <DealTypes csrfToken={csrfToken} embedded={embedded} />;
  if (page === "crm-reports") return <Reports csrfToken={csrfToken} />;
  if (page === "crm-settings") return <CrmSettings csrfToken={csrfToken} navigate={navigate} embedded={embedded} />;
  return <CrmDashboard csrfToken={csrfToken} navigate={navigate} />;
}

function CrmDashboard({ csrfToken, navigate }: { csrfToken: string; navigate: Props["navigate"] }) {
  const { data, error, loading, reload } = useLoad(["/crm/api/crm-dashboard/summary/"], csrfToken);
  const s = data["/crm/api/crm-dashboard/summary/"] || {};
  const items: [string, unknown, Page][] = [
    ["پرونده‌های ملک", s.property_cases, "crm-property-cases"],
    ["سرنخ‌های در انتظار پذیرش", s.pending_leads, "crm-inbox"],
    ["ارجاع‌های در انتظار پذیرش من", s.pending_assignments, "crm-inbox"],
    ["ملک‌های در انتظار بررسی", s.pending_reviews, "crm-property-cases"],
    ["فایل‌های فعال", s.active_propertyFiles, "property-files-explore"],
    ["مذاکره‌های باز", s.open_deals, "crm-deals"],
    ["کارهای باز من", s.my_tasks, "my-tasks"],
  ];
  return (
    <Shell title="نمای کلی عملیات" subtitle="شاخص‌ها از همان پرونده‌ها و رکوردهای مجاز شما خوانده می‌شوند." error={error} loading={loading} onReload={reload}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value, target]) => (
          <button key={label} type="button" onClick={() => navigate(target)} className="text-right">
            <Card><div className="text-sm text-muted-foreground">{label}</div><div className="mt-2 text-3xl font-bold">{faNum(value)}</div></Card>
          </button>
        ))}
        {s.commission_final !== undefined ? <Card><div className="text-sm text-muted-foreground">مطالبه کمیسیون</div><div className="mt-2 text-2xl font-bold">{faNum(s.commission_final)} تومان</div><div className="mt-1 text-xs text-muted-foreground">وصول: {faNum(s.received)} تومان</div></Card> : null}
      </div>
    </Shell>
  );
}

function Contacts({ csrfToken, navigate, initialRecordId }: { csrfToken: string; navigate: Props["navigate"]; initialRecordId?: string | null }) {
  const [search, setSearch] = useState("");
  const contactsUrl = useMemo(() => `/crm/api/contacts/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([contactsUrl], csrfToken);
  const [msg, setMsg] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [legacyNotes, setLegacyNotes] = useState("");
  const rows: Row[] = data[contactsUrl] || [];
  const relatedUrl = selected ? `/crm/api/contacts/${selected.id}/related/` : "";
  const relatedLoad = useLoad([relatedUrl], csrfToken);
  const related = relatedLoad.data[relatedUrl] || {};

  useEffect(() => {
    if (!initialRecordId || !rows.length) return;
    const match = rows.find((row) => String(row.id) === String(initialRecordId));
    if (match) setSelected((current) => String(current?.id) === String(match.id) ? current : match);
  }, [rows, initialRecordId]);
  useEffect(() => {
    if (!initialRecordId) setSelected(null);
  }, [initialRecordId]);

  async function saveContact(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    const fd = new FormData(e.currentTarget);
    try {
      await patchRecord(csrfToken, `/crm/api/contacts/${selected.id}/`, {
        version: selected.version,
        full_name: fd.get("full_name"),
        national_code: fd.get("national_code") || "",
        email: fd.get("email") || "",
        notes: fd.get("notes") || "",
        phones: fd.get("phone") ? [{ phone: fd.get("phone"), label: "موبایل", is_primary: true }] : [],
      });
      setMsg("تغییرات شخص ذخیره شد.");
      setEditing(false);
      setSelected(null);
      reload();
    } catch (err) { setMsg(err instanceof Error ? err.message : "خطا"); }
  }

  async function reviewLegacy() {
    if (!selected) return;
    try {
      await post(csrfToken, `/crm/api/contacts/${selected.id}/review_legacy/`, { legacy_review_status: "REVIEWED", notes: legacyNotes });
      setMsg("بازبینی هویت ثبت شد.");
      setLegacyNotes("");
      setSelected(null);
      reload();
    } catch (err) { setMsg(err instanceof Error ? err.message : "خطا"); }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await post(csrfToken, "/crm/api/contacts/", { full_name: fd.get("full_name"), national_code: fd.get("national_code") || "", email: fd.get("email") || "", notes: fd.get("notes") || "", phones: [{ phone: fd.get("phone"), label: "موبایل", is_primary: true }] });
      setMsg("شخص ثبت شد."); e.currentTarget.reset(); reload();
    } catch (err) { setMsg(err instanceof Error ? err.message : "خطا"); }
  }
  return (
    <Shell title="اشخاص" subtitle="یک شخص می‌تواند مالک، متقاضی و طرف قرارداد باشد؛ شماره مشابه فقط هشدار تکراری است و ادغام خودکار انجام نمی‌شود." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-500/12 dark:text-emerald-300">{msg}</div> : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <form onSubmit={submit} className="space-y-3">
            <Field label="نام و نام خانوادگی"><input name="full_name" required className={inputCls} /></Field>
            <Field label="شماره تماس"><input name="phone" required className={inputCls} /></Field>
            <Field label="کد ملی"><input name="national_code" className={inputCls} /></Field>
            <Field label="ایمیل"><input name="email" type="email" className={inputCls} /></Field>
            <Field label="یادداشت"><textarea name="notes" className={inputCls} /></Field>
            <Btn type="submit">ثبت شخص</Btn>
          </form>
        </Card>
        <div className="space-y-3 lg:col-span-2">
          <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس نام، کد ملی، تلفن یا پرونده…" />
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="space-y-3">
              {rows.map((r) => (
                <button key={r.id} type="button" onClick={() => { setSelected(r); navigate("crm-contacts", r.id); }} className={`w-full rounded-2xl border bg-card p-4 text-right shadow-sm transition ${String(selected?.id) === String(r.id) ? "border-emerald-600" : "hover:border-emerald-400"}`}>
                  <div className="flex flex-wrap justify-between gap-2"><strong>{r.full_name}</strong><span className="text-xs text-muted-foreground">{(r.phones || []).map((p: Row) => p.phone).join("، ")}</span></div>
                  {r.duplicate_phone_ids?.length ? <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/12 dark:text-amber-300">شماره تماس مشابه با شخص دیگری وجود دارد؛ پیش از ثبت پرونده بررسی کنید.</div> : null}
                </button>
              ))}
              {!rows.length ? <Card>شخصی مطابق جست‌وجو یافت نشد.</Card> : null}
            </div>
            <Card>
              {selected ? (
                <div className="space-y-3">
                  <div><div className="text-xs text-muted-foreground">جزئیات شخص</div><h2 className="text-lg font-bold">{selected.full_name}</h2></div>
                  <div className="text-sm">کد ملی: {selected.national_code || "—"}</div>
                  <div className="text-sm">ایمیل: {selected.email || "—"}</div>
                  <div className="text-sm">تلفن‌ها: {(selected.phones || []).map((phone: Row) => `${phone.phone}${phone.label ? ` (${phone.label})` : ""}`).join("، ") || "—"}</div>
                  {selected.notes ? <p className="whitespace-pre-wrap text-sm text-muted-foreground">{selected.notes}</p> : null}
                  {editing ? (
                    <form onSubmit={saveContact} className="space-y-2 rounded-xl border p-3">
                      <Field label="نام و نام خانوادگی"><input name="full_name" defaultValue={selected.full_name} required className={inputCls} /></Field>
                      <Field label="شماره تماس"><input name="phone" defaultValue={(selected.phones || [])[0]?.phone || ""} className={inputCls} /></Field>
                      <Field label="کد ملی"><input name="national_code" defaultValue={selected.national_code} className={inputCls} /></Field>
                      <Field label="ایمیل"><input name="email" defaultValue={selected.email} className={inputCls} /></Field>
                      <Field label="یادداشت"><textarea name="notes" defaultValue={selected.notes} className={inputCls} /></Field>
                      <div className="flex gap-2"><Btn type="submit">ذخیره</Btn><Btn type="button" color="light" onClick={() => setEditing(false)}>انصراف</Btn></div>
                    </form>
                  ) : <Btn type="button" color="light" onClick={() => setEditing(true)}>ویرایش شخص</Btn>}
                  {selected.is_legacy_placeholder || selected.legacy_review_status === "NEEDS_REVIEW" ? (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                      <p className="text-xs text-amber-900 dark:text-amber-200">این شخص از داده‌های قدیمی منتقل شده و هنوز بازبینی نشده است. پیش از استفاده در پرونده، هویت و شماره تماس را بررسی کنید.</p>
                      <Field label="یادداشت بازبینی"><input value={legacyNotes} onChange={(event) => setLegacyNotes(event.target.value)} className={inputCls} /></Field>
                      <Btn type="button" onClick={reviewLegacy}>ثبت بازبینی هویت</Btn>
                    </div>
                  ) : null}
                  <div className="border-t pt-3"><h3 className="mb-2 font-semibold">املاک مرتبط</h3>
                    {(related.properties || []).map((item: Row) => (
                      <div key={`property-${item.id}`} className="mb-2 flex items-center justify-between rounded-xl border p-3 text-sm"><span>{item.title} · {item.internal_code}</span><span className="text-xs text-muted-foreground">{item.role === "OWNER" ? "مالک" : "طرف ملک"}{item.ended_at ? " · پایان‌یافته" : ""}</span></div>
                    ))}
                    {!(related.properties || []).length ? <p className="text-xs text-muted-foreground">ملکی به این شخص متصل نیست.</p> : null}
                  </div>
                  <div className="border-t pt-3"><h3 className="mb-2 font-semibold">پرونده‌های مرتبط</h3>
                    {relatedLoad.loading ? <p className="text-xs text-muted-foreground">در حال دریافت…</p> : null}
                    {[...(related.property_cases || []).map((item: Row) => ({ ...item, page: "crm-property-cases" as Page, label: "پروندهٔ ملک" })), ...(related.inquiries || []).map((item: Row) => ({ ...item, page: "crm-inquiries" as Page, label: "درخواست متقاضی" }))].map((item: Row) => (
                      <button key={`${item.type}-${item.id}`} type="button" onClick={() => navigate(item.page, item.id)} className="mb-2 flex w-full items-center justify-between rounded-xl border p-3 text-right text-sm hover:border-emerald-500"><span>{item.label} · {item.code}</span><span className="text-xs text-muted-foreground">{item.status}</span></button>
                    ))}
                    {!relatedLoad.loading && !(related.property_cases || []).length && !(related.inquiries || []).length ? <p className="text-xs text-muted-foreground">پروندهٔ مرتبطی ثبت نشده است.</p> : null}
                  </div>
                </div>
              ) : <div className="text-sm text-muted-foreground">برای مشاهده جزئیات، یک شخص را انتخاب کنید.</div>}
            </Card>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Inbox({ csrfToken, navigate }: { csrfToken: string; navigate: Props["navigate"] }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/property-cases/inbox/?search=${query}`, `/crm/api/inquiries/inbox/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  async function act(url: string, body: Row = {}) {
    try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  const groups: [string, Row[], string][] = [["پرونده‌های ملک", data[urls[0]] || [], "/crm/api/property-cases/"], ["درخواست‌های متقاضی", data[urls[1]] || [], "/crm/api/inquiries/"]];
  return (
    <Shell title="کارتابل پذیرش" subtitle="پذیرش مدیر، پذیرش مسئول، انصراف و تمدید از هم جدا هستند." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو در کارتابل بر اساس کد، شخص یا مسئول…" />
      <div className="space-y-6">
        {groups.map(([title, rows, base]) => (
          <section key={title}>
            <h2 className="mb-3 font-bold">{title}</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((r) => (
                <Card key={r.id}>
                  <div className="flex justify-between gap-2"><strong>{r.code}</strong><span className="rounded-full bg-emerald-50 dark:bg-emerald-500/12 px-2 py-1 text-xs text-emerald-800 dark:text-emerald-300">{r.inbox_kind}</span></div>
                  <div className="mt-2 text-sm text-muted-foreground">{r.contact_name} {r.property_title ? `· ${r.property_title}` : ""}</div>
                  <div className="mt-1 text-xs text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · موعد: {r.due_at ? new Date(r.due_at).toLocaleString("fa-IR") : "—"}</div>
                  {r.inbox_kind === "WITHDRAWAL_REVIEW" || r.inbox_kind === "EXTENSION_REVIEW" ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-500/30 dark:bg-amber-500/5">
                      <p className="text-xs text-muted-foreground">درخواست مسئول: {r.request_reason || "بدون توضیح"}{r.requested_due_at ? ` · موعد پیشنهادی: ${new Date(r.requested_due_at).toLocaleString("fa-IR")}` : ""}</p>
                      <Field label="دلیل تصمیم"><input value={decisionReasons[String(r.workflow_request_id)] || ""} onChange={(event) => setDecisionReasons((current) => ({ ...current, [String(r.workflow_request_id)]: event.target.value }))} className={inputCls} /></Field>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {r.inbox_kind === "LEAD_ACCEPTANCE" ? <Btn onClick={() => act(`${base}${r.id}/accept_lead/`)}>پذیرش سرنخ</Btn> : null}
                    {r.inbox_kind === "ASSIGNMENT_ACCEPTANCE" ? <Btn onClick={() => act(`${base}${r.id}/accept_assignment/`)}>پذیرش ارجاع</Btn> : null}
                    {r.inbox_kind === "WITHDRAWAL_REVIEW" ? <>
                      <Btn onClick={() => act(`/crm/api/withdrawals/${r.workflow_request_id}/decide/`, { approve: true, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>تأیید انصراف</Btn>
                      <Btn color="light" onClick={() => act(`/crm/api/withdrawals/${r.workflow_request_id}/decide/`, { approve: false, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>رد انصراف</Btn>
                    </> : null}
                    {r.inbox_kind === "EXTENSION_REVIEW" ? <>
                      <Btn onClick={() => act(`/crm/api/reschedules/${r.workflow_request_id}/decide/`, { approve: true, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>تأیید تمدید</Btn>
                      <Btn color="light" onClick={() => act(`/crm/api/reschedules/${r.workflow_request_id}/decide/`, { approve: false, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>رد تمدید</Btn>
                    </> : null}
                    <Btn color="light" onClick={() => navigate(base.includes("inquiries") ? "crm-inquiries" : "crm-property-cases", r.id)}>باز کردن پرونده</Btn>
                  </div>
                </Card>
              ))}
              {!rows.length ? <Card>موردی در این بخش نیست.</Card> : null}
            </div>
          </section>
        ))}
      </div>
    </Shell>
  );
}

function PropertyRegister({ csrfToken, navigate }: { csrfToken: string; navigate: Props["navigate"] }) {
  const { data } = useLoad(["/crm/api/contacts/", "/crm/api/scopes/", "/basics/api/deal-types/"], csrfToken);
  const [msg, setMsg] = useState("");
  const contacts: Row[] = data["/crm/api/contacts/"] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const created = await post(csrfToken, "/crm/api/property-cases/", { contact: Number(fd.get("contact")), scope: fd.get("scope") ? Number(fd.get("scope")) : undefined, description: fd.get("description") || "", desired_deal_type_ids: fd.getAll("deal_types").map(Number) });
      setMsg(`پرونده ${created.code} ساخته شد.`); navigate("crm-property-cases");
    } catch (err) { setMsg(err instanceof Error ? err.message : "خطا"); }
  }
  return (
    <Shell title="ثبت ملک" subtitle="ثبت اولیه فقط پرونده و شخص می‌سازد؛ ملک و فایل تأییدشده در مراحل بعد ساخته می‌شوند.">
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <Card>
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          <Field label="شخص مرتبط"><select name="contact" required className={inputCls}>{contacts.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></Field>
          <Field label="رنج مسئول"><select name="scope" className={inputCls}><option value="">از روی عضویت من</option>{scopes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="شرح اولیه"><textarea name="description" className={`${inputCls} md:col-span-2`} /></Field>
          <Field label="انواع عرضه مطلوب"><select name="deal_types" multiple className={`${inputCls} md:col-span-2`}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
          <div><Btn type="submit">ثبت پرونده</Btn></div>
        </form>
      </Card>
    </Shell>
  );
}

function PropertyCases({ csrfToken, navigate, initialRecordId, canManageCases }: { csrfToken: string; navigate: Props["navigate"]; initialRecordId?: string | null; canManageCases: boolean }) {
  const [search, setSearch] = useState("");
  const casesUrl = useMemo(() => `/crm/api/property-cases/?search=${encodeURIComponent(search.trim())}`, [search]);
  const urls = useMemo(() => [casesUrl, "/crm/api/scopes/", "/crm/api/scope-memberships/", "/basics/api/deal-types/", "/basics/api/districts/", "/basics/api/property-types/", "/basics/api/property-usages/"], [casesUrl]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const rows: Row[] = data[casesUrl] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const members: Row[] = data["/crm/api/scope-memberships/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  const districts: Row[] = data["/basics/api/districts/"] || [];
  const propertyTypes: Row[] = data["/basics/api/property-types/"] || [];
  const propertyUsages: Row[] = data["/basics/api/property-usages/"] || [];
  const [selected, setSelected] = useState<Row | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!initialRecordId || !rows.length) return;
    const match = rows.find((row) => String(row.id) === String(initialRecordId));
    if (match) setSelected((current) => String(current?.id) === String(match.id) ? current : match);
  }, [rows, initialRecordId]);
  useEffect(() => {
    if (!initialRecordId) setSelected(null);
  }, [initialRecordId]);
  useEffect(() => {
    if (!selected) return;
    const refreshed = rows.find((row) => row.id === selected.id);
    if (refreshed && refreshed !== selected) setSelected(refreshed);
  }, [rows, selected]);
  async function run(url: string, body: Row = {}) {
    try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  return (
    <Shell title="پرونده‌های ثبت ملک" subtitle="مرحله از داده واقعی پرونده خوانده می‌شود و ثبت، ارسال و تصمیم مدیر مسیر موازی ندارند." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد پرونده، شخص، تلفن یا مسئول…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="text-xs text-muted-foreground">{r.code}</div><strong>{r.property_title || r.contact_name}</strong><div className="mt-1 text-sm text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · رنج: {r.scope_name || "—"} · پذیرش: {r.acceptance_status} · وضعیت: {r.status}</div></div>
                <Btn color="light" onClick={() => { setSelected(r); navigate("crm-property-cases", r.id); }}>ادامه پرونده</Btn>
              </div>
            </Card>
          ))}
          {!rows.length ? <Card>پرونده‌ای وجود ندارد.</Card> : null}
        </div>
        <Card>
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-muted-foreground">{selected.code}</div><h3 className="font-bold">{selected.property_title || selected.contact_name}</h3></div><Btn color="light" onClick={() => navigate("crm-contacts", selected.contact)}>مشاهده شخص</Btn></div>
              <div className="flex flex-wrap gap-2">
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/accept_lead/`)}>پذیرش مدیر</Btn>
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/accept_assignment/`)}>پذیرش مسئول</Btn>
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/submit_review/`)}>ارسال برای بررسی</Btn>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const dueAt = String(fd.get("due_at") || ""); if (!dueAt) { setMsg("انتخاب تاریخ و ساعت موعد الزامی است."); return; } run(`/crm/api/property-cases/${selected.id}/assign/`, { assigned_to: Number(fd.get("assigned_to")), due_at: new Date(dueAt).toISOString(), version: selected.version }); }} className="space-y-3 border-t pt-3">
                <Field label="ارجاع به"><select name="assigned_to" className={inputCls}>{members.filter((m) => !m.ended_at).map((m) => <option key={m.id} value={m.user}>{m.user_name} · {m.scope_name}</option>)}</select></Field>
                <JalaliDateTimeInput name="due_at" label="موعد انجام" value="" onChange={() => {}} required />
                <Btn type="submit" color="light">ثبت ارجاع</Btn>
              </form>
              {(() => {
                const prop = selected.resulting_property_detail || {};
                const appraisal = selected.appraisal || {};
                return (
                  <form key={`appraisal-${selected.id}-${selected.version}`} onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const reportText = String(fd.get("report_text") || "").trim();
                    const findingsText = String(fd.get("findings") || "").trim();
                    if (!reportText) { setMsg("ثبت گزارش کارشناسی متنی الزامی است."); return; }
                    const numberOrNull = (value: FormDataEntryValue | null) => value === null || value === "" ? null : Number(value);
                    const payload: Row = {
                      title: fd.get("title") || selected.property_title || selected.code,
                      property_type: fd.get("property_type") || "APARTMENT",
                      deal_type: fd.get("deal_type") || "SALE",
                      property_type_ref: numberOrNull(fd.get("property_type_ref")),
                      property_usage: numberOrNull(fd.get("property_usage")),
                      address: fd.get("address"),
                      neighborhood: fd.get("neighborhood") || "",
                      district: numberOrNull(fd.get("district")),
                      area: numberOrNull(fd.get("area")) || 0,
                      rooms: numberOrNull(fd.get("rooms")) ?? 0,
                      floor: numberOrNull(fd.get("floor")),
                      built_year: numberOrNull(fd.get("built_year")),
                      owner_first_name: fd.get("owner_first_name") || "",
                      owner_last_name: fd.get("owner_last_name") || "",
                      owner_phone: fd.get("owner_phone") || "",
                      report_text: reportText,
                      visit_notes: fd.get("visit_notes") || "",
                      is_complete: fd.get("is_complete") === "on",
                      version: selected.version,
                    };
                    if (!payload.is_complete) { setMsg("برای ارسال کارشناسی، تأیید تکمیل را علامت بزنید."); return; }
                    if (findingsText) {
                      try {
                        const findings = JSON.parse(findingsText);
                        if (!findings || typeof findings !== "object" || Array.isArray(findings)) throw new Error();
                        payload.findings = findings;
                      } catch {
                        setMsg("یافته‌های ساخت‌یافته باید یک شیء JSON معتبر باشند.");
                        return;
                      }
                    }
                    run(`/crm/api/property-cases/${selected.id}/save_workspace/`, payload);
                  }} className="space-y-3 border-t pt-3">
                    <h4 className="font-semibold">مشخصات کامل ملک و کارشناسی</h4>
                    <Field label="عنوان ملک"><input name="title" defaultValue={prop.title || selected.property_title || ""} required className={inputCls} /></Field>
                    <Field label="نشانی"><input name="address" defaultValue={prop.address || ""} required className={inputCls} /></Field>
                    <Field label="محله"><input name="neighborhood" defaultValue={prop.neighborhood || ""} className={inputCls} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="منطقه"><select name="district" defaultValue={prop.district || ""} required className={inputCls}><option value="">انتخاب کنید</option>{districts.map((d) => <option key={d.id} value={d.id}>{d.display_name || d.displayName}</option>)}</select></Field>
                      <Field label="نوع ملک"><select name="property_type_ref" defaultValue={prop.property_type_ref || ""} className={inputCls}><option value="">انتخاب کنید</option>{propertyTypes.map((t) => <option key={t.id} value={t.id}>{t.displayName || t.display_name || t.name}</option>)}</select></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="کاربری"><select name="property_usage" defaultValue={prop.property_usage || ""} className={inputCls}><option value="">انتخاب کنید</option>{propertyUsages.map((u) => <option key={u.id} value={u.id}>{u.displayName || u.display_name || u.name}</option>)}</select></Field>
                      <Field label="نوع معامله"><select name="deal_type" defaultValue={prop.deal_type || "SALE"} className={inputCls}><option value="SALE">فروش</option><option value="RENT">اجاره</option></select></Field>
                    </div>
                    <Field label="نوع ملک (طبقه‌بندی قدیمی)"><select name="property_type" defaultValue={prop.property_type || "APARTMENT"} className={inputCls}>{[["APARTMENT", "آپارتمان"], ["VILLA", "ویلا"], ["TOWNHOUSE", "خانه ویلایی"], ["STUDIO", "استودیو"], ["PENTHOUSE", "پنت‌هاوس"], ["COMMERCIAL", "تجاری/اداری"], ["OFFICE", "دفتر کار"], ["SHOP", "مغازه"], ["LAND", "زمین"], ["OTHER", "سایر"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="متراژ"><input name="area" type="number" min="1" defaultValue={prop.area || ""} required className={inputCls} /></Field>
                      <Field label="تعداد اتاق"><input name="rooms" type="number" min="0" defaultValue={prop.rooms ?? 0} className={inputCls} /></Field>
                      <Field label="طبقه"><input name="floor" type="number" defaultValue={prop.floor ?? ""} className={inputCls} /></Field>
                      <Field label="سال ساخت"><input name="built_year" type="number" min="0" max="3000" defaultValue={prop.built_year ?? ""} className={inputCls} /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="نام مالک"><input name="owner_first_name" defaultValue={prop.owner_first_name || ""} className={inputCls} /></Field>
                      <Field label="نام خانوادگی مالک"><input name="owner_last_name" defaultValue={prop.owner_last_name || ""} className={inputCls} /></Field>
                    </div>
                    <Field label="تلفن مالک"><input name="owner_phone" defaultValue={prop.owner_phone || ""} className={inputCls} /></Field>
                    <Field label="گزارش کارشناسی"><textarea name="report_text" required defaultValue={appraisal.report_text || ""} className={inputCls} rows={4} /></Field>
                    <Field label="یادداشت بازدید"><textarea name="visit_notes" defaultValue={appraisal.visit_notes || ""} className={inputCls} rows={3} /></Field>
                    <Field label="یافته‌های ساخت‌یافته (JSON اختیاری)"><textarea name="findings" defaultValue={JSON.stringify(appraisal.findings || {}, null, 2)} className={`${inputCls} font-mono`} rows={4} /></Field>
                    <label className="flex items-center gap-2 text-sm"><input name="is_complete" type="checkbox" required defaultChecked={Boolean(appraisal.is_complete)} />اطلاعات و گزارش کارشناسی کامل و بررسی شده است</label>
                    <Btn type="submit" color="light">ذخیره کارشناسی</Btn>
                  </form>
                );
              })()}
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/review/`, { decision: fd.get("decision"), reason: fd.get("reason") || "", property_title: fd.get("property_title") || selected.property_title || "", version: selected.submitted_review_version }); }} className="space-y-3 border-t pt-3">
                <Field label="عنوان مدیریتی ملک"><input name="property_title" defaultValue={selected.property_title || ""} className={inputCls} /></Field>
                <Field label="تصمیم مدیر"><select name="decision" className={inputCls}><option value="APPROVED">تأیید ملک</option><option value="CHANGES_REQUIRED">برگشت برای اصلاح</option></select></Field>
                <Field label="دلیل برگشت"><input name="reason" className={inputCls} /></Field>
                <Btn type="submit">ثبت تصمیم</Btn>
              </form>
              {selected.resulting_property ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/property-files/save_property_file/", { property: selected.resulting_property, deal_type: Number(fd.get("deal_type")), sale_price: fd.get("sale_price") || null, deposit: fd.get("deposit") || null, monthly_rent: fd.get("monthly_rent") || null, status: fd.get("status") }); }} className="space-y-3 border-t pt-3">
                  <Field label="نوع معامله"><select name="deal_type" className={inputCls}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="قیمت فروش"><input name="sale_price" type="number" className={inputCls} /></Field>
                    <Field label="ودیعه"><input name="deposit" type="number" className={inputCls} /></Field>
                    <Field label="اجاره"><input name="monthly_rent" type="number" className={inputCls} /></Field>
                  </div>
                  <Field label="وضعیت عرضه"><select name="status" className={inputCls}><option value="ACTIVE">فعال</option><option value="PAUSED">متوقف</option></select></Field>
                  <Btn type="submit" color="light">ثبت یا ویرایش فایل عرضه</Btn>
                </form>
              ) : null}
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const requestedDueAt = String(fd.get("requested_due_at") || ""); if (!requestedDueAt) { setMsg("موعد پیشنهادی تمدید را انتخاب کنید."); return; } run(`/crm/api/property-cases/${selected.id}/request_extension/`, { requested_due_at: requestedDueAt, reason: fd.get("extension_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <JalaliDateTimeInput name="requested_due_at" label="موعد پیشنهادی تمدید" value="" onChange={() => {}} required />
                <Field label="دلیل درخواست"><input name="extension_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست تمدید</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/request_withdrawal/`, { reason: fd.get("withdrawal_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل درخواست انصراف"><input name="withdrawal_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست انصراف</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/reopen_appraisal/`, { reason: fd.get("reopen_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل کارشناسی مجدد"><input name="reopen_reason" required className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست کارشناسی مجدد</Btn>
              </form>
              <CaseManagementActions key={`${selected.id}-${selected.version}`} csrfToken={csrfToken} subject={selected} subjectType="property_case" scopes={scopes} candidates={rows} enabled={canManageCases} onChanged={reload} />
              <CaseActivityPanel csrfToken={csrfToken} subject={selected} subjectType="property_case" />
            </div>
          ) : <div className="text-sm text-muted-foreground">یک پرونده را برای ادامه انتخاب کنید.</div>}
        </Card>
      </div>
    </Shell>
  );
}

function Inquiries({ csrfToken, navigate, initialRecordId, canManageCases }: { csrfToken: string; navigate: Props["navigate"]; initialRecordId?: string | null; canManageCases: boolean }) {
  const [search, setSearch] = useState("");
  const inquiriesUrl = useMemo(() => `/crm/api/inquiries/?search=${encodeURIComponent(search.trim())}`, [search]);
  const urls = useMemo(() => [inquiriesUrl, "/crm/api/contacts/", "/crm/api/scopes/", "/crm/api/scope-memberships/", "/basics/api/deal-types/", "/basics/api/districts/", "/basics/api/property-types/"], [inquiriesUrl]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const rows: Row[] = data[inquiriesUrl] || [];
  const contacts: Row[] = data["/crm/api/contacts/"] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const members: Row[] = data["/crm/api/scope-memberships/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  const districts: Row[] = data["/basics/api/districts/"] || [];
  const propertyTypes: Row[] = data["/basics/api/property-types/"] || [];
  const [selected, setSelected] = useState<Row | null>(null);
  const [matches, setMatches] = useState<Row[]>([]);
  const [preferenceRows, setPreferenceRows] = useState<Row[]>([{ deal_type: "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }]);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!initialRecordId || !rows.length) return;
    const match = rows.find((row) => String(row.id) === String(initialRecordId));
    if (match) setSelected((current) => String(current?.id) === String(match.id) ? current : match);
  }, [rows, initialRecordId]);
  useEffect(() => {
    if (!initialRecordId) setSelected(null);
  }, [initialRecordId]);
  useEffect(() => {
    if (!selected) return;
    const refreshed = rows.find((row) => row.id === selected.id);
    if (refreshed && refreshed !== selected) setSelected(refreshed);
  }, [rows, selected]);
  useEffect(() => {
    if (!selected) return;
    const existing = Array.isArray(selected.preferences) ? selected.preferences : [];
    setPreferenceRows(existing.length ? existing.map((item: Row) => ({
      ...item,
      deal_type: String(item.deal_type || ""),
      min_amount: item.min_amount ?? "",
      max_amount: item.max_amount ?? "",
      max_deposit: item.max_deposit ?? "",
      max_monthly_rent: item.max_monthly_rent ?? "",
      min_area: item.min_area ?? "",
      max_area: item.max_area ?? "",
      districts: (item.districts || []).map(String),
      property_types: (item.property_types || []).map(String),
    })) : [{ deal_type: dealTypes[0]?.id ? String(dealTypes[0].id) : "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }]);
  }, [selected?.id, selected?.preferences, dealTypes]);
  function updatePreference(index: number, field: string, value: any) {
    setPreferenceRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }
  async function run(url: string, body: Row = {}) {
    try { const out = await post(csrfToken, url, body); setMsg("انجام شد."); reload(); return out; } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  async function showMatches(id: number) {
    setSelected(rows.find((row) => row.id === id) || null);
    try { const res = await apiFetch(`/crm/api/inquiries/${id}/matches/`, { method: "GET" }, csrfToken); const body = await readJson(res); if (!res.ok) throw new Error(apiErrorMessage(body)); setMatches(body); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  return (
    <Shell title="درخواست‌های متقاضی" subtitle="نیاز و بودجه برای هر نوع معامله جداست و مشاهده تطبیق، معرفی ثبت نمی‌کند." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد درخواست، متقاضی، تلفن یا مسئول…" />
      <form onSubmit={async (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); await run("/crm/api/inquiries/", { contact: Number(fd.get("contact")), description: fd.get("description") || "" }); }} className="mb-4">
        <Card><div className="grid gap-3 md:grid-cols-3"><Field label="متقاضی"><select name="contact" className={inputCls}>{contacts.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></Field><Field label="شرح اولیه"><input name="description" className={inputCls} /></Field><div className="flex items-end"><Btn type="submit">ثبت درخواست</Btn></div></div></Card>
      </form>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap justify-between gap-3"><div><div className="text-xs text-muted-foreground">{r.code}</div><strong>{r.contact_name}</strong><div className="mt-1 text-sm text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · وضعیت: {r.status} · پذیرش: {r.acceptance_status}</div></div><div className="flex gap-2"><Btn color="light" onClick={() => { setSelected(r); navigate("crm-inquiries", r.id); }}>ادامه</Btn><Btn color="light" onClick={() => showMatches(r.id)}>تطبیق</Btn></div></div>
            </Card>
          ))}
          {matches.length ? <Card><h3 className="mb-3 font-bold">نتیجه تطبیق</h3><div className="space-y-2">{matches.map((m) => <div key={m.property_file_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"><span>{m.title} {m.matched ? "· منطبق" : `· ${m.blockers.join("، ")}`}</span>{m.matched && selected ? <Btn onClick={() => run(`/crm/api/inquiries/${selected.id}/introduce/`, { property_file_id: m.property_file_id })}>معرفی این فایل</Btn> : null}</div>)}</div></Card> : null}
        </div>
        <Card>
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-muted-foreground">{selected.code}</div><h3 className="font-bold">{selected.contact_name}</h3></div><Btn color="light" onClick={() => navigate("crm-contacts", selected.contact)}>مشاهده شخص</Btn></div>
              <div className="flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/inquiries/${selected.id}/accept_lead/`)}>پذیرش مدیر</Btn><Btn color="light" onClick={() => run(`/crm/api/inquiries/${selected.id}/accept_assignment/`)}>پذیرش مسئول</Btn></div>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const dueAt = String(fd.get("due_at") || ""); if (!dueAt) { setMsg("انتخاب تاریخ و ساعت موعد الزامی است."); return; } run(`/crm/api/inquiries/${selected.id}/assign/`, { assigned_to: Number(fd.get("assigned_to")), due_at: new Date(dueAt).toISOString(), version: selected.version }); }} className="space-y-3 border-t pt-3">
                <Field label="ارجاع به"><select name="assigned_to" className={inputCls}>{members.filter((m) => !m.ended_at).map((m) => <option key={m.id} value={m.user}>{m.user_name} · {m.scope_name}</option>)}</select></Field>
                <JalaliDateTimeInput name="due_at" label="موعد" value="" onChange={() => {}} required />
                <Btn type="submit" color="light">ثبت ارجاع</Btn>
              </form>
              <form onSubmit={(e) => {
                e.preventDefault();
                const preferences = preferenceRows.filter((item) => item.deal_type).map((item) => ({
                  deal_type: Number(item.deal_type),
                  min_amount: item.min_amount === "" ? null : Number(item.min_amount),
                  max_amount: item.max_amount === "" ? null : Number(item.max_amount),
                  max_deposit: item.max_deposit === "" ? null : Number(item.max_deposit),
                  max_monthly_rent: item.max_monthly_rent === "" ? null : Number(item.max_monthly_rent),
                  min_area: item.min_area === "" ? null : Number(item.min_area),
                  max_area: item.max_area === "" ? null : Number(item.max_area),
                  districts: (item.districts || []).map(Number),
                  property_types: (item.property_types || []).map(Number),
                  criteria: {},
                }));
                if (!preferences.length) { setMsg("حداقل یک نیاز با نوع معامله انتخاب کنید."); return; }
                run(`/crm/api/inquiries/${selected.id}/save_needs/`, { preferences, version: selected.version });
              }} className="space-y-3 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong>نیازها و بودجه</strong><Btn color="light" onClick={() => setPreferenceRows((current) => [...current, { deal_type: "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }])}>افزودن نوع معامله</Btn></div>
                {preferenceRows.map((item, index) => (
                  <div key={index} className="space-y-2 rounded-xl border p-3">
                    <div className="flex items-center justify-between gap-2"><strong className="text-sm">نیاز {faNum(index + 1)}</strong>{preferenceRows.length > 1 ? <button type="button" onClick={() => setPreferenceRows((current) => current.filter((_, i) => i !== index))} className="text-xs text-red-600 dark:text-red-300">حذف</button> : null}</div>
                    <Field label="نوع معامله"><select value={item.deal_type} onChange={(event) => updatePreference(index, "deal_type", event.target.value)} className={inputCls}><option value="">انتخاب کنید</option>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="حداقل مبلغ"><input value={item.min_amount} onChange={(event) => updatePreference(index, "min_amount", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر مبلغ"><input value={item.max_amount} onChange={(event) => updatePreference(index, "max_amount", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر ودیعه"><input value={item.max_deposit} onChange={(event) => updatePreference(index, "max_deposit", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر اجاره ماهانه"><input value={item.max_monthly_rent} onChange={(event) => updatePreference(index, "max_monthly_rent", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداقل متراژ"><input value={item.min_area} onChange={(event) => updatePreference(index, "min_area", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر متراژ"><input value={item.max_area} onChange={(event) => updatePreference(index, "max_area", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="مناطق مطلوب"><select multiple value={item.districts || []} onChange={(event) => updatePreference(index, "districts", Array.from(event.target.selectedOptions, (option) => option.value))} className={`${inputCls} min-h-24`}>{districts.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                      <Field label="انواع ملک"><select multiple value={item.property_types || []} onChange={(event) => updatePreference(index, "property_types", Array.from(event.target.selectedOptions, (option) => option.value))} className={`${inputCls} min-h-24`}>{propertyTypes.map((t) => <option key={t.id} value={t.id}>{t.display_name || t.name}</option>)}</select></Field>
                    </div>
                  </div>
                ))}
                <Btn type="submit">ذخیره همهٔ نیازها</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const requestedDueAt = String(fd.get("requested_due_at") || ""); if (!requestedDueAt) { setMsg("موعد پیشنهادی تمدید را انتخاب کنید."); return; } run(`/crm/api/inquiries/${selected.id}/request_extension/`, { requested_due_at: requestedDueAt, reason: fd.get("extension_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <JalaliDateTimeInput name="requested_due_at" label="موعد پیشنهادی تمدید" value="" onChange={() => {}} required />
                <Field label="دلیل درخواست"><input name="extension_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست تمدید</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/inquiries/${selected.id}/request_withdrawal/`, { reason: fd.get("withdrawal_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل درخواست انصراف"><input name="withdrawal_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست انصراف</Btn>
              </form>
              <CaseManagementActions key={`${selected.id}-${selected.version}`} csrfToken={csrfToken} subject={selected} subjectType="inquiry" scopes={scopes} candidates={rows} enabled={canManageCases} onChanged={reload} />
              <CaseActivityPanel csrfToken={csrfToken} subject={selected} subjectType="inquiry" />
            </div>
          ) : <div className="text-sm text-muted-foreground">یک درخواست را انتخاب کنید.</div>}
        </Card>
      </div>
    </Shell>
  );
}

function Pipelines({ csrfToken, navigate }: { csrfToken: string; navigate: Props["navigate"] }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/property-cases/pipeline/?search=${query}`, `/crm/api/inquiries/pipeline/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const stages = ["LEAD", "ASSIGNMENT", "ACCEPTANCE", "APPRAISAL", "REVIEW", "PROPERTY_FILE", "NEEDS", "INTRODUCTION", "VIEWING", "NEGOTIATION", "COMPLETED"];
  const propertyCases: Row[] = (data[urls[0]] || []).map((item: Row) => ({ ...item, _crmKind: "property_case" }));
  const inquiries: Row[] = (data[urls[1]] || []).map((item: Row) => ({ ...item, _crmKind: "inquiry" }));
  const all: Row[] = [...propertyCases, ...inquiries];
  return (
    <Shell title="کاریز عملیات" subtitle="کارت‌ها رکورد واقعی‌اند و جابه‌جایی کارت مرحله را مستقیم تغییر نمی‌دهد؛ برای جزئیات پرونده روی کارت بزنید." error={error} loading={loading} onReload={reload}>
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو در کاریز بر اساس کد، شخص یا مسئول…" />
      <div className="flex gap-3 overflow-x-auto pb-3">
        {stages.map((stage) => (
          <div key={stage} className="w-64 shrink-0 rounded-2xl bg-surface-muted p-3">
            <div className="mb-3 flex justify-between font-bold"><span>{stageLabels[stage] || stage}</span><span>{all.filter((r) => r.pipeline_stage === stage).length}</span></div>
            <div className="space-y-2">{all.filter((r) => r.pipeline_stage === stage).map((r) => (
              <button type="button" key={`${r.code}-${r.id}`} onClick={() => navigate(r._crmKind === "inquiry" ? "crm-inquiries" : "crm-property-cases", r.id)} className="w-full text-right">
                <Card><strong className="text-sm">{r.property_title || r.contact_name}</strong><div className="mt-1 text-xs text-muted-foreground">{r.code} · مسئول: {r.assigned_to_name || "—"}</div>{r.due_at ? <div className="mt-1 text-xs text-amber-700 dark:text-amber-300">موعد: {new Date(r.due_at).toLocaleString("fa-IR")}</div> : null}</Card>
              </button>
            ))}</div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function Explore({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const url = useMemo(() => `/crm/api/property-files/explore/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([url], csrfToken);
  const rows: Row[] = data[url] || [];
  return (
    <Shell title="اکسپلور فایل‌های عرضه" subtitle="فقط اطلاعات قابل عرضه نمایش داده می‌شود؛ نشانی خصوصی و شماره مالک در این نما نیست." error={error} loading={loading} onReload={reload}>
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس عنوان، منطقه، نوع معامله یا کد ملک…" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => <Card key={r.id}><strong>{r.title}</strong><div className="mt-2 text-sm text-muted-foreground">{r.deal_type_name} · {r.property?.district || ""} · {faNum(r.property?.area)} متر · {faNum(r.property?.rooms)} خواب</div><div className="mt-2 font-bold text-emerald-800 dark:text-emerald-300">{r.sale_price ? `${faNum(r.sale_price)} تومان` : r.monthly_rent ? `ودیعه ${faNum(r.deposit)} · اجاره ${faNum(r.monthly_rent)} تومان` : "—"}</div></Card>)}
        {!rows.length ? <Card>فایل فعالی برای عرضه وجود ندارد.</Card> : null}
      </div>
    </Shell>
  );
}

function Deals({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/introductions/?search=${query}`, `/crm/api/viewings/?search=${query}`, `/crm/api/deals/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const intros: Row[] = data[urls[0]] || [];
  const viewings: Row[] = data[urls[1]] || [];
  const deals: Row[] = data[urls[2]] || [];
  return (
    <Shell title="معرفی، بازدید و مذاکره" subtitle="مذاکره فقط از بازدید با نتیجه مثبت و با انتخاب صریح همان بازدید شروع می‌شود." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد متقاضی، فایل، نتیجه یا مرحله…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <section><h2 className="mb-3 font-bold">معرفی‌ها</h2><div className="space-y-3">{intros.map((r) => <Card key={r.id}><strong>{r.property_file_title}</strong><div className="text-sm text-muted-foreground">{r.inquiry_code} · {r.status}</div><form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const scheduledAt = String(fd.get("scheduled_at") || ""); if (!scheduledAt) { setMsg("انتخاب تاریخ و ساعت بازدید الزامی است."); return; } run("/crm/api/viewings/", { introduction: r.id, scheduled_at: scheduledAt }); }} className="mt-3 flex flex-wrap items-end gap-2"><div className="min-w-[15rem] flex-1"><JalaliDateTimeInput name="scheduled_at" label="زمان بازدید" value="" onChange={() => {}} required /></div><Btn type="submit" color="light">ثبت بازدید</Btn></form></Card>)}</div></section>
        <section><h2 className="mb-3 font-bold">بازدیدها</h2><div className="space-y-3">{viewings.map((r) => <Card key={r.id}><div className="text-sm">بازدید {r.id} · {new Date(r.scheduled_at).toLocaleString("fa-IR")}</div><div className="mt-1 text-sm font-medium">{r.result}</div><div className="mt-3 flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/viewings/${r.id}/complete/`, { result: "INTERESTED" })}>نتیجه مثبت</Btn><Btn color="light" onClick={() => run(`/crm/api/viewings/${r.id}/complete/`, { result: "NOT_INTERESTED" })}>عدم تمایل</Btn><Btn onClick={() => run(`/crm/api/viewings/${r.id}/start_deal/`, {})}>شروع مذاکره</Btn></div></Card>)}</div></section>
        <section><h2 className="mb-3 font-bold">مذاکره‌ها</h2><div className="space-y-3">{deals.map((r) => <Card key={r.id}><div className="text-sm">مذاکره {r.id} · فایل {r.propertyFile}</div><div className="mt-1 font-medium">{r.stage}</div><div className="mt-3 flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/deals/${r.id}/succeed/`, { result_notes: "توافق ثبت شد" })}>نتیجه موفق</Btn><Btn color="light" onClick={() => run(`/crm/api/deals/${r.id}/close/`, { closure_reason: "عدم توافق" })}>ناموفق</Btn></div></Card>)}</div></section>
      </div>
    </Shell>
  );
}

function Contracts({ csrfToken, role }: { csrfToken: string; role: string }) {
  const isGm = role === "admin";
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const contractsUrl = `/crm/api/contracts/?search=${query}`;
  const dealsUrl = `/crm/api/deals/?search=${query}`;
  const { data, error, loading, reload } = useLoad(isGm ? [contractsUrl, dealsUrl] : [], csrfToken);
  const [msg, setMsg] = useState("");
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  async function uploadAttachment(contractId: number, form: HTMLFormElement) {
    setUploadingId(contractId);
    try {
      await postForm(csrfToken, `/crm/api/contracts/${contractId}/add_attachment/`, new FormData(form));
      form.reset();
      setMsg("پیوست قرارداد بارگذاری شد.");
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "بارگذاری پیوست ناموفق بود");
    } finally {
      setUploadingId(null);
    }
  }
  if (!isGm) return <Shell title="قراردادها"><Card>دسترسی قرارداد، امضا و اصلاحیه فقط برای مدیر کل است.</Card></Shell>;
  const contracts: Row[] = data[contractsUrl] || [];
  const deals: Row[] = (data[dealsUrl] || []).filter((d: Row) => d.stage === "AGREED");
  return (
    <Shell title="قراردادها" subtitle="نسخه واقعی قرارداد را به‌صورت فایل بارگذاری کنید؛ ثبت امضا در این فاز فقط ثبت دستی/حضوری است و امضای الکترونیکی انجام نمی‌شود." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس شماره قرارداد، متقاضی یا وضعیت…" />
      <div className="mb-4 flex flex-wrap gap-2">{deals.map((d) => <Btn key={d.id} color="light" onClick={() => run("/crm/api/contracts/", { deal: d.id })}>ساخت قرارداد برای مذاکره {d.id}</Btn>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        {contracts.map((c) => (
          <Card key={c.id}>
            <div className="flex justify-between"><strong>{c.contract_number}</strong><span>{c.status}</span></div>
            <div className="mt-2 text-sm text-muted-foreground">مبلغ: {faNum(c.sale_price || c.deposit)} تومان · نسخه {c.version}</div>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/contracts/${c.id}/save_terms/`, { sale_price: fd.get("sale_price") || null, deposit: fd.get("deposit") || null, monthly_rent: fd.get("monthly_rent") || null, terms_snapshot: { note: fd.get("note") || "" } }); }} className="mt-3 grid grid-cols-3 gap-2">
              <input name="sale_price" type="number" placeholder="مبلغ فروش" defaultValue={c.sale_price || ""} className={inputCls} />
              <input name="deposit" type="number" placeholder="ودیعه" defaultValue={c.deposit || ""} className={inputCls} />
              <input name="monthly_rent" type="number" placeholder="اجاره" defaultValue={c.monthly_rent || ""} className={inputCls} />
              <input name="note" placeholder="شرایط" className={`${inputCls} col-span-3`} />
              <div className="col-span-3"><Btn type="submit" color="light">ذخیره شرایط</Btn></div>
            </form>
            <div className="mt-3 space-y-2">{(c.parties || []).map((p: Row) => <div key={p.id} className="flex items-center justify-between rounded-xl border p-2 text-sm"><span>{p.contact_name} · {p.party_role} · {p.signature_status}</span><Btn color="light" onClick={() => run(`/crm/api/contracts/${c.id}/sign/`, { contract_party: p.id })}>ثبت امضای دستی</Btn></div>)}</div>
            <div className="mt-3 rounded-xl border p-3">
              <h3 className="mb-2 font-semibold">پیوست‌های واقعی قرارداد</h3>
              <div className="mb-3 space-y-1">{(c.attachments || []).map((attachment: Row) => <a key={attachment.id} href={attachment.file} className="block text-sm text-primary underline" rel="noreferrer">{attachment.filename || attachment.document_type || "دریافت فایل قرارداد"} · دانلود امن</a>)}{!(c.attachments || []).length ? <p className="text-sm text-muted-foreground">هنوز فایلی بارگذاری نشده است.</p> : null}</div>
              <form onSubmit={(e) => { e.preventDefault(); uploadAttachment(c.id, e.currentTarget); }} className="grid gap-2 sm:grid-cols-3">
                <input name="document_type" placeholder="نوع مدرک (اختیاری)" className={inputCls} />
                <input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className={`${inputCls} sm:col-span-2`} />
                <div className="sm:col-span-3"><Btn type="submit" color="light" disabled={uploadingId === c.id}>{uploadingId === c.id ? "در حال بارگذاری…" : "بارگذاری فایل واقعی (حداکثر ۱۰ مگابایت)"}</Btn></div>
              </form>
            </div>
            <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => run(`/crm/api/contracts/${c.id}/finalize/`)}>قطعی‌سازی</Btn><Btn color="light" onClick={() => run(`/crm/api/contracts/${c.id}/add_amendment/`, { reason: "اصلاحیه از صفحه قرارداد", new_terms_snapshot: c.terms_snapshot || {} })}>ثبت اصلاحیه</Btn></div>
          </Card>
        ))}
        {!contracts.length ? <Card>قراردادی وجود ندارد.</Card> : null}
      </div>
    </Shell>
  );
}


function CrmSettings({ csrfToken, navigate, embedded = false }: { csrfToken: string; navigate: Props["navigate"]; embedded?: boolean }) {
  const { data, error, loading, reload } = useLoad(["/crm/api/workflow-settings/current/"], csrfToken);
  const [msg, setMsg] = useState("");
  const settings: Row = data["/crm/api/workflow-settings/current/"] || {};
  async function save(body: Row) {
    try {
      await patch(csrfToken, "/crm/api/workflow-settings/current/", body);
      setMsg("تنظیمات ذخیره شد.");
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "خطا در ذخیره تنظیمات");
    }
  }
  return (
    <Shell title={embedded ? "تنظیمات گردش کار" : "تنظیمات CRM"} subtitle="این تنظیمات فقط برای مدیر کل قابل مشاهده و تغییر است و هم‌زمان از پنل ادمین جنگو نیز قابل مدیریت است." error={error} loading={loading} onReload={reload} embedded={embedded}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <h3 className="mb-3 font-bold">جریان ارجاع و پذیرش</h3>
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); save({ assignment_waiting_hours: Number(fd.get("assignment_waiting_hours")), default_assignment_due_days: Number(fd.get("default_assignment_due_days")), withdrawal_decision_note_required: fd.get("withdrawal_decision_note_required") === "on", extension_decision_note_required: fd.get("extension_decision_note_required") === "on" }); }} className="space-y-3">
            <Field label="مهلت پاسخ ارجاع بدون پاسخ (ساعت)"><input name="assignment_waiting_hours" type="number" min={0} required defaultValue={settings.assignment_waiting_hours ?? 48} className={inputCls} /></Field>
            <Field label="مهلت پیش‌فرض انجام ارجاع (روز)"><input name="default_assignment_due_days" type="number" min={1} required defaultValue={settings.default_assignment_due_days ?? 5} className={inputCls} /></Field>
            <label className="flex items-center gap-2 text-sm"><input name="withdrawal_decision_note_required" type="checkbox" defaultChecked={!!settings.withdrawal_decision_note_required} />الزام دلیل تصمیم انصراف</label>
            <label className="flex items-center gap-2 text-sm"><input name="extension_decision_note_required" type="checkbox" defaultChecked={!!settings.extension_decision_note_required} />الزام دلیل تصمیم تمدید</label>
            <Btn type="submit">ذخیره تنظیمات</Btn>
          </form>
          {settings.updated_at ? <p className="mt-3 text-xs text-muted-foreground">آخرین ویرایش: {String(settings.updated_at)} · {settings.updated_by_name || ""}</p> : null}
        </Card>
        <Card>
          <h3 className="mb-3 font-bold">سیاست‌های مالی و انواع معامله</h3>
          <p className="mb-3 text-sm text-muted-foreground">نرخ‌ها و درصدهای کمیسیون فقط وقتی معتبرند که مدیر کل آن‌ها را در قالب نسخه سیاست منتشر کند؛ هیچ عدد نمونه‌ای در سیستم ثبت نشده است.</p>
          <div className="flex flex-wrap gap-2">
            <Btn color="light" onClick={() => navigate("crm-finance")}>سیاست‌های کمیسیون و وجوه</Btn>
            <Btn color="light" onClick={() => navigate("crm-deal-types")}>نسخه‌های انواع معامله</Btn>
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-bold">ساختار سازمانی و داده‌های پایه</h3>
          <p className="mb-3 text-sm text-muted-foreground">رنج‌ها، عضویت تاریخ‌دار مدیر و مشاور در رنج و انتقال پرونده بین رنج‌ها از این بخش مدیریت می‌شود. داده‌های پایه نیز از صفحات مدیریت مناطق و ویژگی‌ها و پنل ادمین جنگو قابل تغییر است.</p>
          <div className="flex flex-wrap gap-2">
            <Btn color="light" onClick={() => navigate("crm-scopes")}>رنج‌ها و عضویت</Btn>
            <Btn color="light" onClick={() => navigate("crm-reports")}>گزارش‌های عملیات</Btn>
          </div>
        </Card>
      </div>
    </Shell>
  );
}

function Finance({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/commissions/?search=${query}`, `/crm/api/payments/?search=${query}`, `/crm/api/commission-policies/?search=${query}`, `/crm/api/contracts/?search=${query}`, "/basics/api/deal-types/"], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const commissions: Row[] = data[urls[0]] || [];
  const payments: Row[] = data[urls[1]] || [];
  const policies: Row[] = data[urls[2]] || [];
  const contracts: Row[] = data[urls[3]] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  return (
    <Shell title="کمیسیون و وجوه" subtitle="سیاست کمیسیون عدد پیش‌فرض ندارد؛ فقط سیاست منتشرشده‌ای که مدیر وارد کند مبنای محاسبه است. همه مبالغ تومان‌اند." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس شماره قرارداد، بدهکار، کاربر یا وضعیت…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <h3 className="mb-3 font-bold">سیاست کمیسیون</h3>
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/commission-policies/", { name: fd.get("name"), deal_type: Number(fd.get("deal_type")), version_number: Number(fd.get("version_number") || 1), calculation_method: fd.get("calculation_method"), parameters: fd.get("calculation_method") === "PERCENT" ? { percent: fd.get("value") } : { flat_amount: fd.get("value") } }); }} className="space-y-3">
            <Field label="نام"><input name="name" required className={inputCls} /></Field>
            <Field label="نوع معامله"><select name="deal_type" required className={inputCls}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
            <Field label="نسخه"><input name="version_number" type="number" min="1" defaultValue={1} required className={inputCls} /></Field>
            <Field label="روش"><select name="calculation_method" className={inputCls}><option value="PERCENT">درصدی</option><option value="FLAT">مبلغ ثابت</option></select></Field>
            <Field label="درصد یا مبلغ"><input name="value" type="number" min="0.01" step="0.01" required className={inputCls} /></Field>
            <Btn type="submit" color="light">ساخت نسخه سیاست</Btn>
          </form>
          <div className="mt-3 space-y-2">{policies.map((p) => <div key={p.id} className="flex justify-between rounded-xl border p-2 text-sm"><span>{p.name} · نسخه {p.version_number} · {p.status}</span><Btn color="light" onClick={() => run(`/crm/api/commission-policies/${p.id}/publish/`)}>انتشار</Btn></div>)}</div>
        </Card>
        <div className="space-y-3 xl:col-span-2">
          <Card>
            <h3 className="mb-3 font-bold">ساخت مطالبه از قرارداد قطعی</h3>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const sharePercent = String(fd.get("share_percent") || "").trim(); const beneficiaryType = String(fd.get("beneficiary_type") || "USER"); const beneficiaryUser = String(fd.get("beneficiary_user") || "").trim(); if (sharePercent && beneficiaryType === "USER" && !beneficiaryUser) { setMsg("برای سهم کارشناس، شناسه ذی‌نفع را وارد کنید."); return; } const shares = sharePercent ? [{ beneficiary_type: beneficiaryType, share_percent: sharePercent, ...(beneficiaryType === "USER" ? { beneficiary_user: Number(beneficiaryUser) } : {}) }] : []; run("/crm/api/commissions/create_from_contract/", { contract: Number(fd.get("contract")), debtor_contact: Number(fd.get("debtor_contact")), policy_version: fd.get("policy_version") ? Number(fd.get("policy_version")) : undefined, base_amount: fd.get("base_amount") || undefined, final_amount: fd.get("final_amount") || undefined, shares }); }} className="grid gap-3 md:grid-cols-4">
              <Field label="قرارداد"><select name="contract" required className={inputCls}>{contracts.filter((c) => c.status === "FINALIZED").map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}</select></Field>
              <Field label="شناسه بدهکار"><input name="debtor_contact" type="number" min="1" required className={inputCls} /></Field>
              <Field label="سیاست منتشرشده"><select name="policy_version" className={inputCls}><option value="">بدون سیاست</option>{policies.filter((p) => p.status === "PUBLISHED").map((p) => <option key={p.id} value={p.id}>{p.name} · {p.deal_type}</option>)}</select></Field>
              <Field label="مبلغ مبنا"><input name="base_amount" type="number" min="1" className={inputCls} /></Field>
              <Field label="مبلغ نهایی دستی (بدون سیاست)"><input name="final_amount" type="number" min="1" className={inputCls} /></Field>
              <Field label="نوع ذی‌نفع سهم"><select name="beneficiary_type" className={inputCls}><option value="USER">کارشناس</option><option value="COMPANY">مجموعه</option></select></Field>
              <Field label="درصد سهم (اختیاری)"><input name="share_percent" type="number" min="0.01" max="100" step="0.01" className={inputCls} /></Field>
              <Field label="شناسه کاربر ذی‌نفع"><input name="beneficiary_user" type="number" min="1" className={inputCls} /></Field>
              <div><Btn type="submit">ساخت مطالبه</Btn></div>
            </form>
          </Card>
          {commissions.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap justify-between gap-2"><strong>مطالبه {c.id} · قرارداد {c.contract}</strong><span>{c.status}</span></div>
              <div className="mt-2 text-sm text-muted-foreground">نهایی: {faNum(c.final_amount)} تومان · وصول: {faNum(c.received_amount)} · مانده: {faNum(c.remaining_amount)}</div>
              {c.status === "PENDING" ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/commissions/${c.id}/approve/`, { adjustment_amount: fd.get("adjustment_amount") || "0", adjustment_reason: fd.get("adjustment_reason") || "" }); }} className="mt-3 grid gap-2 rounded-xl border p-3 md:grid-cols-3">
                  <Field label="تعدیل مبلغ (اختیاری)"><input name="adjustment_amount" type="number" step="1" defaultValue="0" className={inputCls} /></Field>
                  <Field label="دلیل تعدیل"><input name="adjustment_reason" className={inputCls} /></Field>
                  <div className="flex items-end"><Btn type="submit" color="light">تأیید مطالبه و سهم‌ها</Btn></div>
                </form>
              ) : null}
              {(c.status === "APPROVED" || c.status === "PARTIALLY_PAID") && Number(c.remaining_amount) > 0 ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const amount = String(fd.get("amount") || ""); run("/crm/api/payments/", { direction: "IN", contact: c.debtor_contact, amount, paid_at: new Date().toISOString(), allocations: [{ commission: c.id, amount }] }); }} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border p-3">
                  <Field label="مبلغ وصول"><input name="amount" type="number" min="1" max={Number(c.remaining_amount)} defaultValue={Number(c.remaining_amount)} required className={inputCls} /></Field>
                  <Btn type="submit" color="light">ثبت وصول کامل یا جزئی</Btn>
                </form>
              ) : null}
              <div className="mt-3 space-y-2">
                {(c.shares || []).map((s: Row) => (
                  <div key={s.id} className="rounded-xl border p-3">
                    <div className="mb-2 text-xs text-muted-foreground">سهم {s.id} · {s.beneficiary_type === "COMPANY" ? "مجموعه" : `کاربر ${s.beneficiary_user}`} · مبلغ {faNum(s.amount)} تومان · مانده {faNum(s.remaining_amount)} · {s.status}</div>
                    {(s.status === "APPROVED" || s.status === "PARTIALLY_PAID") && Number(s.remaining_amount) > 0 ? (
                      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const amount = String(fd.get("amount") || ""); run("/crm/api/payments/", { direction: "OUT", ...(s.beneficiary_type === "USER" ? { user: s.beneficiary_user } : {}), amount, paid_at: new Date().toISOString(), allocations: [{ commission_share: s.id, amount }] }); }} className="flex flex-wrap items-end gap-2">
                        <Field label="مبلغ پرداخت"><input name="amount" type="number" min="1" max={Number(s.remaining_amount)} defaultValue={Number(s.remaining_amount)} required className={inputCls} /></Field>
                        <Btn type="submit" color="light">ثبت پرداخت سهم (کامل/جزئی)</Btn>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ))}
          <Card><h3 className="mb-3 font-bold">وجوه</h3><div className="space-y-2">{payments.map((p) => <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-xl border p-2 text-sm"><span>{p.direction} · {faNum(p.amount)} تومان · {p.status}</span>{p.status === "CONFIRMED" && !p.reversal_of ? <Btn color="light" onClick={() => run(`/crm/api/payments/${p.id}/reverse/`)}>برگشت وجه</Btn> : null}</div>)}</div></Card>
        </div>
      </div>
    </Shell>
  );
}

function Scopes({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/scopes/?search=${query}`, `/crm/api/scope-memberships/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const scopes: Row[] = data[urls[0]] || [];
  const members: Row[] = data[urls[1]] || [];
  return (
    <Shell title="رنج‌ها و عضویت" subtitle="گروه مجوز عمل را می‌دهد و عضویت فعال رنج، دامنه داده را مشخص می‌کند." error={error} loading={loading} onReload={reload}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس نام رنج یا عضو…" />
      <div className="grid gap-4 md:grid-cols-2">
        {scopes.map((s) => (
          <Card key={s.id}>
            <strong>{s.name}</strong>
            <div className="mt-3 space-y-2">{members.filter((m) => m.scope === s.id).map((m) => <div key={m.id} className="flex justify-between rounded-xl border p-2 text-sm"><span>{m.user_name} · {m.membership_role} {m.ended_at ? "· پایان‌یافته" : "· فعال"}</span>{!m.ended_at ? <Btn color="light" onClick={() => run(`/crm/api/scopes/${s.id}/change_membership/`, { user: m.user, membership_role: m.membership_role, end: true, version: s.version })}>پایان عضویت</Btn> : null}</div>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/scopes/${s.id}/change_membership/`, { user: Number(fd.get("user")), membership_role: fd.get("membership_role"), version: s.version }); }} className="mt-3 grid grid-cols-3 gap-2">
              <input name="user" type="number" placeholder="شناسه کاربر" required className={inputCls} />
              <select name="membership_role" className={inputCls}><option value="MEMBER">عضو</option><option value="MANAGER">مدیر رنج</option></select>
              <Btn type="submit" color="light">افزودن عضویت</Btn>
            </form>
          </Card>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/scopes/", { name: fd.get("name") }); }} className="mt-4"><Card><div className="flex gap-2"><input name="name" placeholder="نام رنج جدید" required className={inputCls} /><Btn type="submit">ساخت رنج</Btn></div></Card></form>
    </Shell>
  );
}

function DealTypes({ csrfToken, embedded = false }: { csrfToken: string; embedded?: boolean }) {
  const [search, setSearch] = useState("");
  const url = useMemo(() => `/crm/api/deal-type-versions/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([url, "/basics/api/deal-types/"], csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const versions: Row[] = data[url] || [];
  const types: Row[] = data["/basics/api/deal-types/"] || [];
  return (
    <Shell title="انواع معامله" subtitle="نسخه منتشرشده تغییر نمی‌کند؛ نوع جدید فقط روی شش خانواده رفتاری موجود ساخته می‌شود." error={error} loading={loading} onReload={reload} embedded={embedded}>
      {msg ? <div className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس نوع معامله، وضعیت یا خانواده…" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/deal-type-versions/create_deal_type/", { name: fd.get("name"), display_name: fd.get("display_name"), family: fd.get("family") }); }} className="space-y-3">
            <Field label="نام سیستمی"><input name="name" required className={inputCls} /></Field>
            <Field label="نام نمایشی"><input name="display_name" required className={inputCls} /></Field>
            <Field label="خانواده"><select name="family" className={inputCls}><option value="SALE">فروش</option><option value="RENT">اجاره</option><option value="FULL_MORTGAGE">رهن کامل</option><option value="PRE_SALE">پیش‌فروش</option><option value="PARTNERSHIP">مشارکت در ساخت</option><option value="EXCHANGE">معاوضه</option></select></Field>
            <Btn type="submit">ساخت نوع و نسخه اول</Btn>
          </form>
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const base = versions.filter((v) => v.deal_type === Number(fd.get("deal_type"))).sort((a, b) => b.version_number - a.version_number)[0]; run("/crm/api/deal-type-versions/", { deal_type: Number(fd.get("deal_type")), version_number: (base?.version_number || 0) + 1, family: fd.get("family"), financial_fields: base?.financial_fields || [], required_roles: base?.required_roles || [], rules: {} }); }} className="mt-4 space-y-3 border-t pt-3">
            <Field label="نوع موجود"><select name="deal_type" className={inputCls}>{types.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
            <Field label="خانواده نسخه جدید"><select name="family" className={inputCls}><option value="SALE">فروش</option><option value="RENT">اجاره</option><option value="FULL_MORTGAGE">رهن کامل</option><option value="PRE_SALE">پیش‌فروش</option><option value="PARTNERSHIP">مشارکت در ساخت</option><option value="EXCHANGE">معاوضه</option></select></Field>
            <Btn type="submit" color="light">ساخت نسخه پیش‌نویس</Btn>
          </form>
        </Card>
        <div className="space-y-3 lg:col-span-2">{versions.map((v) => <Card key={v.id}><div className="flex justify-between gap-2"><strong>{v.deal_type_name} · نسخه {v.version_number}</strong><span>{v.status} · {v.family}</span></div>{v.status !== "PUBLISHED" ? <div className="mt-3"><Btn color="light" onClick={() => run(`/crm/api/deal-type-versions/${v.id}/publish/`)}>انتشار نسخه</Btn></div> : null}</Card>)}</div>
      </div>
    </Shell>
  );
}

function Reports({ csrfToken }: { csrfToken: string }) {
  const { data, error, loading, reload } = useLoad(["/crm/api/crm-dashboard/reports/", "/crm/api/crm-dashboard/summary/"], csrfToken);
  const report = data["/crm/api/crm-dashboard/reports/"] || {};
  const summary = data["/crm/api/crm-dashboard/summary/"] || {};
  return (
    <Shell title="گزارش‌ها" subtitle="ارزش معامله، مطالبه کمیسیون، وصول و سهم پرداختی جدا گزارش می‌شوند." error={error} loading={loading} onReload={reload}>
      <div className="grid gap-4 md:grid-cols-3">
        <Card><div className="text-sm text-muted-foreground">مطالبه کمیسیون</div><div className="mt-2 text-2xl font-bold">{faNum(report.commissions?.final)} تومان</div></Card>
        <Card><div className="text-sm text-muted-foreground">وصول</div><div className="mt-2 text-2xl font-bold">{faNum(summary.received)} تومان</div></Card>
        <Card><div className="text-sm text-muted-foreground">سهم پرداختی</div><div className="mt-2 text-2xl font-bold">{faNum(summary.shares_paid)} تومان</div></Card>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card><h3 className="mb-3 font-bold">پرونده‌ها بر اساس وضعیت</h3>{(report.cases_by_stage || []).map((r: Row) => <div key={r.status} className="flex justify-between border-b py-2 text-sm"><span>{r.status}</span><strong>{faNum(r.count)}</strong></div>)}</Card>
        <Card><h3 className="mb-3 font-bold">مذاکره‌ها بر اساس مرحله</h3>{(report.deals_by_stage || []).map((r: Row) => <div key={r.stage} className="flex justify-between border-b py-2 text-sm"><span>{r.stage}</span><strong>{faNum(r.count)}</strong></div>)}</Card>
      </div>
    </Shell>
  );
}
