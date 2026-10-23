import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { Shell, Card, SearchBar } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import type { Row } from "../types";

export function Explore({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const url = useMemo(() => `/crm/api/property-files/explore/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([url], csrfToken);
  const rows: Row[] = data[url] || [];
  return (
    <Shell title="اکسپلور فایل‌های عرضه" subtitle="فقط اطلاعات قابل عرضه نمایش داده می‌شود؛ نشانی خصوصی و شماره مالک در این نما نیست." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس عنوان، منطقه، نوع معامله یا کد ملک…" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => <Card key={r.id}><strong>{r.title}</strong><div className="mt-2 text-sm text-muted-foreground">{r.deal_type_name} · {r.property?.district || ""} · {faNum(r.property?.area)} متر · {faNum(r.property?.rooms)} خواب</div><div className="mt-2 font-bold text-emerald-800 dark:text-emerald-300">{r.sale_price ? `${faNum(r.sale_price)} تومان` : r.monthly_rent ? `ودیعه ${faNum(r.deposit)} · اجاره ${faNum(r.monthly_rent)} تومان` : "—"}</div></Card>)}
        {!rows.length ? <Card>فایل فعالی برای عرضه وجود ندارد.</Card> : null}
      </div>
    </Shell>
  );
}
