import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import type { Row } from "../types";

export function DealTypes({ csrfToken, embedded = false }: { csrfToken: string; embedded?: boolean }) {
  const [search, setSearch] = useState("");
  const url = useMemo(() => `/crm/api/deal-type-versions/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([url, "/basics/api/deal-types/"], csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const versions: Row[] = data[url] || [];
  const types: Row[] = data["/basics/api/deal-types/"] || [];
  return (
    <Shell title="انواع معامله" subtitle="نسخه منتشرشده تغییر نمی‌کند؛ نوع جدید فقط روی شش خانواده رفتاری موجود ساخته می‌شود." error={error} loading={loading && !Object.keys(data).length} onReload={reload} embedded={embedded}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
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
