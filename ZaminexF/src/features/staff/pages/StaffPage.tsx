import React, { useState } from "react";
import { Users } from "lucide-react";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { Btn } from "../../../shared/components/ui/Btn";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { DataTable, FieldRow, FilterBar, Modal, Pagination, ResourceError, SearchInput, Skeleton, StatusPill, Tabs, TextField } from "../../../shared/components/ui/Foundation";
import { useCommand, useResource } from "../../../shared/lib/resources";
import type { PageResult } from "../../../shared/lib/resources";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { usePermissions } from "../../../shared/lib/permissions";

type Group = { id: number; name: string };
type LegacyReview = { decision: string; fields: string[]; notes: string; reviewed_by: string; reviewed_at: string };
type LegacyMetadata = { review_required?: boolean; conflicting_fields?: string[]; admin_profile?: Record<string, string | null>; review?: LegacyReview };
type Staff = { id: number; full_name: string; mobile: string | null; branch: string; staff_code: string | null; hired_at: string; is_active: boolean; version: number; groups: Group[]; user: { id: number; username: string; email: string }; legacy_metadata?: LegacyMetadata };

const LEGACY_FIELD_LABELS: Record<string, string> = { full_name: "نام کامل", mobile: "موبایل", branch: "شعبه", hired_at: "تاریخ استخدام", notes: "یادداشت" };

function LegacyReviewPanel({ row, csrfToken, onSaved }: { row: Staff; csrfToken: string; onSaved: () => void }) {
  const metadata = row.legacy_metadata || {};
  const conflicts = (metadata.conflicting_fields || []).filter((field) => field in LEGACY_FIELD_LABELS);
  const archive = metadata.admin_profile || {};
  const [selected, setSelected] = useState<string[]>(conflicts);
  const [notes, setNotes] = useState("");
  const command = useCommand<Staff>(csrfToken);
  const decide = async (decision: "KEEP_CURRENT" | "APPLY_ARCHIVE") => {
    const saved = await command.execute(`/crm/api/staff/${row.id}/review_legacy/`, decision === "APPLY_ARCHIVE" ? { decision, fields: selected, notes } : { decision, notes });
    if (saved) onSaved();
  };
  return <section className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
    <p className="text-xs text-amber-900 dark:text-amber-200">این پروفایل از داده مدیریت پیشین ساخته شده و تعارض دارد. مقدار فعلی و آرشیو را با سند اصلی مقایسه کنید؛ تا ثبت تصمیم، تعارض باز می‌ماند.</p>
    <ul className="space-y-1 text-xs">
      {conflicts.map((field) => <li key={field} className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1"><input type="checkbox" checked={selected.includes(field)} onChange={(event) => setSelected((previous) => event.target.checked ? [...previous, field] : previous.filter((item) => item !== field))} />{LEGACY_FIELD_LABELS[field]}</label>
        <span className="text-muted-foreground">فعلی: {String((row as unknown as Record<string, unknown>)[field] ?? "—")}</span>
        <span className="text-muted-foreground">آرشیو: {String(archive[field] ?? "—")}</span>
      </li>)}
    </ul>
    <TextField label="یادداشت تصمیم" value={notes} onChange={(event) => setNotes(event.target.value)} />
    {Object.keys(command.errors).length > 0 && <div role="alert" className="space-y-1 text-xs text-destructive">{Object.entries(command.errors).map(([key, value]) => <p key={key}>{value}</p>)}</div>}
    <div className="flex flex-wrap gap-2">
      <Btn variant="secondary" size="sm" disabled={command.pending} onClick={() => { void decide("KEEP_CURRENT"); }}>نگه‌داشتن مقدار فعلی</Btn>
      <Btn size="sm" disabled={command.pending || !selected.length} onClick={() => { void decide("APPLY_ARCHIVE"); }}>اعمال مقدار آرشیو</Btn>
    </div>
  </section>;
}

function StaffEditor({ row, csrfToken, onSaved, onClose }: { row: Staff | null; csrfToken: string; onSaved: () => void; onClose: () => void }) {
  const { can } = usePermissions();
  const groups = useResource<PageResult<Group>>(can("group.manage") ? "/crm/api/groups/?page_size=100" : null);
  const [form, setForm] = useState({ full_name: row?.full_name || "", mobile: row?.mobile || "", staff_code: row?.staff_code || "", branch: row?.branch || "", username: row?.user.username || "", password: "", is_active: row?.is_active ?? true });
  const [selectedGroups, setSelectedGroups] = useState<number[]>(row?.groups.map((group) => group.id) || []);
  const command = useCommand<Staff>(csrfToken);
  const change = (key: keyof typeof form, value: string | boolean) => setForm((previous) => ({ ...previous, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const { password, ...values } = form;
    const payload = { ...values, mobile: form.mobile || null, staff_code: form.staff_code || null, ...(row ? { version: row.version } : { password }), ...(can("group.manage") ? { groups: selectedGroups } : {}) };
    const saved = await command.execute(row ? `/crm/api/staff/${row.id}/` : "/crm/api/staff/", payload, row ? "PATCH" : "POST");
    if (saved) onSaved();
  };
  return <form onSubmit={(event) => { void submit(event); }} className="space-y-4">
    {row?.legacy_metadata?.review_required && <LegacyReviewPanel row={row} csrfToken={csrfToken} onSaved={onSaved} />}
    <FieldRow><TextField label="نام کامل" required value={form.full_name} error={command.errors.full_name} onChange={(event) => change("full_name", event.target.value)} /><TextField label="نام کاربری" required value={form.username} error={command.errors.username} onChange={(event) => change("username", event.target.value)} /></FieldRow>
    <FieldRow><TextField label="موبایل" dir="ltr" value={form.mobile} error={command.errors.mobile} onChange={(event) => change("mobile", event.target.value)} /><TextField label="کد پرسنلی" value={form.staff_code} error={command.errors.staff_code} onChange={(event) => change("staff_code", event.target.value)} /></FieldRow>
    <TextField label="شعبه" required value={form.branch} onChange={(event) => change("branch", event.target.value)} />
    {!row && <TextField label="رمز ورود" required type="password" autoComplete="new-password" value={form.password} error={command.errors.password} onChange={(event) => change("password", event.target.value)} />}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={(event) => change("is_active", event.target.checked)} />حساب فعال</label>
    {can("group.manage") && <fieldset className="border border-border rounded-xl p-3 space-y-2"><legend className="px-2 text-sm">گروه‌ها (حداقل یک گروه)</legend>{groups.pending ? <Skeleton /> : groups.error ? <ResourceError error={groups.error} retry={groups.reload} /> : groups.data?.results.map((group) => <label key={group.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedGroups.includes(group.id)} onChange={(event) => setSelectedGroups((previous) => event.target.checked ? [...previous, group.id] : previous.filter((id) => id !== group.id))} />{group.name}</label>)}</fieldset>}
    {Object.keys(command.errors).length > 0 && <div role="alert" className="text-sm text-destructive space-y-1">{Object.entries(command.errors).map(([key, value]) => <p key={key}>{value}</p>)}{command.conflict && <Btn variant="secondary" onClick={onSaved}>تازه‌سازی اطلاعات</Btn>}</div>}
    <div className="flex gap-2"><Btn type="submit" disabled={command.pending || groups.pending}>ذخیره</Btn><Btn variant="secondary" onClick={onClose} disabled={command.pending}>انصراف</Btn></div>
  </form>;
}

export default function StaffPage({ csrfToken, legacy }: { csrfToken: string; legacy?: React.ReactNode }) {
  const { can } = usePermissions();
  const { query, update, page } = usePageQuery();
  const tab = query.get("staff_view") || (can("staff.manage") ? "manage" : "reports");
  const search = query.get("search") || "";
  const active = query.get("active") || "";
  const resource = useResource<PageResult<Staff>>(tab === "manage" ? `/crm/api/staff/?${new URLSearchParams({ search, page: String(page), page_size: "25", ...(active ? { active } : {}) })}` : null);
  const record = query.get("staff");
  const detail = useResource<Staff>(record && record !== "new" ? `/crm/api/staff/${encodeURIComponent(record)}/` : null);
  const close = () => update({ staff: null });
  const saved = () => { resource.reload(); detail.reload(); close(); };
  return <section><PageHeader title="کارکنان" subtitle="هویت کاری، گروه‌ها و وضعیت حساب کارکنان" actions={can("staff.manage") ? <Btn onClick={() => update({ staff: "new" })}>افزودن کارمند</Btn> : undefined} />
    {legacy && <Tabs value={tab} tabs={[{ key: "manage", label: "مدیریت کارکنان" }, { key: "reports", label: "گزارش و تحلیل کارشناسان" }]} onChange={(value) => update({ staff_view: value, staff: null })} />}
    {tab === "reports" ? legacy : <><FilterBar><SearchInput value={search} onChange={(value) => update({ search: value, page: "1" }, true)} /><label className="text-sm text-muted-foreground">وضعیت <select aria-label="وضعیت حساب" value={active} onChange={(event) => update({ active: event.target.value, page: "1" })} className="rounded-xl border border-border bg-card text-foreground p-2"><option value="">همه</option><option value="true">فعال</option><option value="false">غیرفعال</option></select></label></FilterBar>
      {resource.pending ? <Skeleton /> : resource.error ? <ResourceError error={resource.error} forbidden={resource.forbidden} retry={resource.reload} /> : resource.data?.results.length ? <><DataTable caption="کارکنان" rows={resource.data.results} columns={[
        { key: "name", label: "نام", render: (row) => row.full_name }, { key: "code", label: "کد پرسنلی", render: (row) => row.staff_code || "نامشخص" }, { key: "mobile", label: "موبایل", render: (row) => row.mobile || "نامشخص" }, { key: "groups", label: "گروه‌ها", render: (row) => row.groups.map((group) => group.name).join("، ") }, { key: "status", label: "وضعیت", render: (row) => <StatusPill active={row.is_active} label={row.is_active ? "فعال" : "غیرفعال"} /> }, { key: "edit", label: "اقدام", render: (row) => <Btn variant="secondary" size="sm" onClick={() => update({ staff: String(row.id) })}>ویرایش</Btn> },
      ]} /><Pagination page={page} total={resource.data.count} pageSize={25} onChange={(value) => update({ page: String(value) })} /></> : <EmptyState icon={<Users />} title="کارمندی یافت نشد" description="جست‌وجو را تغییر دهید یا کارمند تازه ثبت کنید." action={can("staff.manage") ? <Btn onClick={() => update({ staff: "new" })}>افزودن کارمند</Btn> : undefined} />}
    </>}
    <Modal open={Boolean(record)} onClose={close} title={record === "new" ? "افزودن کارمند" : "ویرایش کارمند"}>{record === "new" ? <StaffEditor csrfToken={csrfToken} row={null} onSaved={saved} onClose={close} /> : detail.pending ? <Skeleton /> : detail.error ? <ResourceError error={detail.error} forbidden={detail.forbidden} retry={detail.reload} /> : detail.data && <StaffEditor key={`${detail.data.id}:${detail.data.version}`} csrfToken={csrfToken} row={detail.data} onSaved={saved} onClose={close} />}</Modal>
  </section>;
}
