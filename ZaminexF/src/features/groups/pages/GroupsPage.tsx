import React, { useState } from "react";
import { Shield } from "lucide-react";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { Btn } from "../../../shared/components/ui/Btn";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { DataTable, FilterBar, Modal, Pagination, ResourceError, SearchInput, Skeleton, Tabs, TextField } from "../../../shared/components/ui/Foundation";
import { useCommand, useResource } from "../../../shared/lib/resources";
import type { PageResult } from "../../../shared/lib/resources";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { usePermissions } from "../../../shared/lib/permissions";

type Permission = { id: number; code: string; name: string; group: string };
type Group = { id: number; name: string; permission_codes: string[]; version: number; member_count: number };

function GroupEditor({ group, csrfToken, onSaved }: { group: Group | null; csrfToken: string; onSaved: () => void }) {
  const catalog = useResource<PageResult<Permission>>("/crm/api/permissions/?page_size=100");
  const command = useCommand<Group>(csrfToken);
  const [name, setName] = useState(group?.name || "");
  const [codes, setCodes] = useState(group?.permission_codes || []);
  const [search, setSearch] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const saved = await command.execute(group ? `/crm/api/groups/${group.id}/` : "/crm/api/groups/", { name, permission_codes: codes, ...(group ? { version: group.version } : {}) }, group ? "PATCH" : "POST");
    if (saved) onSaved();
  };
  return <form onSubmit={(event) => { void submit(event); }} className="space-y-4"><TextField label="عنوان گروه" required value={name} error={command.errors.name} onChange={(event) => setName(event.target.value)} /><SearchInput label="جست‌وجوی مجوز" value={search} onChange={setSearch} />
    {catalog.pending ? <Skeleton /> : catalog.error ? <ResourceError error={catalog.error} forbidden={catalog.forbidden} retry={catalog.reload} /> : <fieldset className="max-h-72 overflow-y-auto rounded-xl border border-border p-3 space-y-3"><legend className="text-sm px-2">مجوزهای گروه</legend>{catalog.data?.results.filter((permission) => `${permission.name} ${permission.code} ${permission.group}`.includes(search)).map((permission) => <label key={permission.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={codes.includes(permission.code)} onChange={(event) => setCodes((previous) => event.target.checked ? [...previous, permission.code] : previous.filter((code) => code !== permission.code))} /><span>{permission.name}<span className="block text-xs text-muted-foreground">{permission.group}</span></span></label>)}</fieldset>}
    {Object.entries(command.errors).map(([key, value]) => <p key={key} role="alert" className="text-sm text-destructive">{value}</p>)}
    {command.conflict && <Btn variant="secondary" onClick={onSaved}>تازه‌سازی اطلاعات</Btn>}
    <Btn type="submit" disabled={command.pending || catalog.pending || Boolean(catalog.error)}>ذخیره گروه</Btn>
  </form>;
}

export default function GroupsPage({ csrfToken, legacy }: { csrfToken: string; legacy?: React.ReactNode }) {
  const { can } = usePermissions();
  const { query, update, page } = usePageQuery();
  const view = query.get("access_view") || (can("group.manage") ? "groups" : "roles");
  const search = query.get("search") || "";
  const resource = useResource<PageResult<Group>>(view === "groups" ? `/crm/api/groups/?${new URLSearchParams({ search, page: String(page), page_size: "25" })}` : null);
  const record = query.get("group");
  const detail = useResource<Group>(record && record !== "new" ? `/crm/api/groups/${encodeURIComponent(record)}/` : null);
  const close = () => update({ group: null });
  const saved = () => { close(); resource.reload(); detail.reload(); };
  return <section><PageHeader title="گروه‌ها و سطح دسترسی" subtitle="مجوزهای گروه در مسیرها و عملیات سرور اعمال می‌شوند" actions={can("group.manage") ? <Btn onClick={() => update({ group: "new" })}>افزودن گروه</Btn> : undefined} />
    {legacy && <Tabs value={view} tabs={[{ key: "groups", label: "گروه‌ها" }, { key: "roles", label: "دسترسی‌های نقش‌های پایه" }]} onChange={(value) => update({ access_view: value, group: null })} />}
    {view === "roles" ? legacy : <><FilterBar><SearchInput value={search} onChange={(value) => update({ search: value, page: "1" }, true)} /></FilterBar>{resource.pending ? <Skeleton /> : resource.error ? <ResourceError error={resource.error} forbidden={resource.forbidden} retry={resource.reload} /> : resource.data?.results.length ? <><DataTable rows={resource.data.results} caption="گروه‌های دسترسی" columns={[
      { key: "name", label: "گروه", render: (row) => row.name }, { key: "members", label: "اعضا", render: (row) => row.member_count.toLocaleString("fa-IR") }, { key: "permissions", label: "مجوزها", render: (row) => row.permission_codes.length.toLocaleString("fa-IR") }, { key: "version", label: "نسخه", render: (row) => row.version.toLocaleString("fa-IR") }, { key: "edit", label: "اقدام", render: (row) => <Btn variant="secondary" size="sm" onClick={() => update({ group: String(row.id) })}>ویرایش</Btn> },
    ]} /><Pagination page={page} total={resource.data.count} pageSize={25} onChange={(value) => update({ page: String(value) })} /></> : <EmptyState icon={<Shield />} title="گروهی یافت نشد" description="جست‌وجو را تغییر دهید یا گروه تازه ثبت کنید." action={can("group.manage") ? <Btn onClick={() => update({ group: "new" })}>افزودن گروه</Btn> : undefined} />}</>}
    <Modal open={Boolean(record)} onClose={close} title={record === "new" ? "افزودن گروه" : "ویرایش گروه"}>{record === "new" ? <GroupEditor group={null} csrfToken={csrfToken} onSaved={saved} /> : detail.pending ? <Skeleton /> : detail.error ? <ResourceError error={detail.error} forbidden={detail.forbidden} retry={detail.reload} /> : detail.data && <GroupEditor key={`${detail.data.id}:${detail.data.version}`} group={detail.data} csrfToken={csrfToken} onSaved={saved} />}</Modal>
  </section>;
}
