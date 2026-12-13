import { useEffect, useMemo, useState } from "react";
import { Archive, Building, CheckCircle2, Layers, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { cx, toast } from "../../../shared/lib/utils";
import { fuzzyFilter } from "../../../shared/lib/fuzzySearch";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Card } from "../../../shared/components/ui/Card";
import { Input } from "../../../shared/components/ui/Input";
import { SelectField } from "../../../shared/components/ui/SelectField";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { EmptyState } from "../../../shared/components/ui/EmptyState";

type Level = "usage" | "type";
type Row = { id: number; displayName: string; isActive: boolean; propertyUsage?: number; propertyUsageName?: string; propertyTypeCount?: number; propertyCount?: number };
const endpoints = { usage: "/basics/api/property-usages/", type: "/basics/api/property-types/" };
const labels = { usage: { tab: "کاربری‌ها", one: "کاربری", list: "لیست کاربری‌ها" }, type: { tab: "انواع ملک", one: "نوع ملک", list: "لیست انواع ملک" } };

export function PropertyTypesPage({ csrfToken }: { csrfToken: string }) {
  const [level, setLevel] = useState<Level>("usage");
  const [usages, setUsages] = useState<Row[]>([]);
  const [types, setTypes] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    const load = async (url: string): Promise<Row[]> => {
      const response = await apiFetch(`${url}?all=1`, { cache: "no-store" }, csrfToken);
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "دریافت اطلاعات ناموفق بود."));
      if (!Array.isArray(data)) throw new Error("پاسخ فهرست اطلاعات معتبر نیست.");
      return data;
    };
    Promise.all([load(endpoints.usage), load(endpoints.type)])
      .then(([u, t]) => { if (!cancelled) { setUsages(u); setTypes(t); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "خطا در ارتباط با سرور"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [csrfToken, revision]);
  const rows = level === "usage" ? usages : types;
  const filtered = useMemo(() => fuzzyFilter(rows, search, r => `${r.displayName} ${r.propertyUsageName ?? ""}`), [rows, search]);
  const activeUsages = usages.filter(r => r.isActive);
  const canAdd = name.trim() && (level === "usage" || activeUsages.some(r => String(r.id) === parent));
  const mutate = async (method: string, id?: number, body?: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await apiFetch(`${endpoints[level]}${id ? `${id}/` : ""}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }, csrfToken);
      const data = response.status === 204 ? null : await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, "ذخیره تغییرات ناموفق بود."));
      if (method === "POST") setName("");
      toast({ type: "success", message: "تغییرات با موفقیت ثبت شد." });
      setRevision(v => v + 1);
    } catch (e) {
      toast({ type: "error", message: e instanceof Error ? e.message : "خطا در ارتباط با سرور" });
    } finally { setBusy(false); }
  };
  return <div className="p-6 max-w-4xl mx-auto space-y-5">
    <PageHeader title="مدیریت کاربری و نوع ملک" subtitle="تعریف کاربری‌ها و انواع ملک قابل استفاده در املاک" />
    <div className="flex items-center gap-1 p-1 bg-secondary rounded-xl w-fit" role="tablist" aria-label="کاربری و نوع ملک">
      {(Object.keys(labels) as Level[]).map(key => <button key={key} type="button" role="tab" aria-selected={level === key} disabled={busy} onClick={() => { setLevel(key); setName(""); setParent(""); setSearch(""); }} className={cx("px-4 py-2 text-xs font-medium rounded-lg transition-colors", level === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{labels[key].tab}</button>)}
    </div>
    <Card className="p-5">
      <h3 className="text-sm font-semibold mb-3">افزودن {labels[level].one} جدید</h3>
      <form className="flex flex-wrap gap-3 items-end" onSubmit={e => { e.preventDefault(); if (canAdd && !loading && !error) void mutate("POST", undefined, { name: `${level}_${crypto.randomUUID()}`, displayName: name.trim(), ...(level === "type" ? { propertyUsage: Number(parent) } : {}) }); }}>
        {level === "type" && <div className="w-56"><SelectField label="کاربری" value={parent} onChange={setParent} options={activeUsages.map(u => ({ value: String(u.id), label: u.displayName }))} placeholder="انتخاب کاربری" /></div>}
        <div className="flex-1 min-w-48"><Input label={`نام ${labels[level].one}`} value={name} onChange={setName} placeholder={`نام ${labels[level].one} را وارد کنید...`} /></div>
        <Btn type="submit" variant="primary" disabled={!canAdd || busy || loading || !!error}>{busy ? <Loader2 size="1rem" className="animate-spin" /> : <Plus size="1rem" />}افزودن</Btn>
      </form>
      {level === "type" && !loading && !error && !activeUsages.length && <p className="text-xs text-muted-foreground mt-2.5">ابتدا یک کاربری فعال تعریف کنید.</p>}
    </Card>
    <Card className="overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-secondary/30 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{labels[level].list} ({filtered.length.toLocaleString("fa-IR")})</h3>
        <div className="relative max-w-xs"><Input icon={<Search size="1rem" />} value={search} onChange={setSearch} placeholder="جست‌وجو..." /></div>
      </div>
      {loading ? <div role="status" className="p-10 flex justify-center"><Loader2 className="animate-spin" /><span className="sr-only">در حال دریافت اطلاعات</span></div> : error ? <div role="alert" className="p-6 space-y-3"><p>{error}</p><Btn onClick={() => setRevision(v => v + 1)}>تلاش دوباره</Btn></div> : !filtered.length ? <EmptyState icon={<Building />} title={search ? "نتیجه‌ای پیدا نشد" : `هنوز ${labels[level].one} ثبت نشده است`} /> : <div className="divide-y divide-border">{filtered.map(row => <div key={row.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-secondary/30 transition-colors">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={cx("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", row.isActive ? "bg-primary/10 text-primary" : "bg-surface-muted text-muted-foreground")}>{level === "usage" ? <Layers size="1rem" /> : <Building size="1rem" />}</div>
          <div className="min-w-0"><p className={cx("text-sm font-semibold truncate", !row.isActive && "text-muted-foreground")}>{row.displayName}</p><p className="text-xs text-muted-foreground mt-0.5">{level === "usage" ? `${(row.propertyTypeCount ?? 0).toLocaleString("fa-IR")} نوع ملک` : `${row.propertyUsageName ?? "—"} · ${(row.propertyCount ?? 0).toLocaleString("fa-IR")} ملک`}</p></div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Badge label={row.isActive ? "فعال" : "غیرفعال"} variant={row.isActive ? "success" : "muted"} dot />
          <Btn variant="ghost" size="xs" disabled={busy} title={row.isActive ? "غیرفعال کردن" : "فعال کردن"} onClick={() => void mutate("PATCH", row.id, { isActive: !row.isActive })}><span className="sr-only">{`${row.isActive ? "غیرفعال کردن" : "فعال کردن"} ${row.displayName}`}</span>{row.isActive ? <Archive size="1rem" /> : <CheckCircle2 size="1rem" />}</Btn>
          <Btn variant="ghost" size="xs" disabled={busy} title="حذف" className="!text-destructive" onClick={() => { if (confirm(`آیا از حذف ${labels[level].one} «${row.displayName}» مطمئن هستید؟`)) void mutate("DELETE", row.id); }}><span className="sr-only">حذف {row.displayName}</span><Trash2 size="1rem" /></Btn>
        </div>
      </div>)}</div>}
    </Card>
  </div>;
}
