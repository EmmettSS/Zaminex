import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { Shell, Card, SearchBar } from "../components/CrmUIKit";
import { stageLabels } from "../lib/crmFormat";
import type { Row, CrmNavigate } from "../types";

export function Pipelines({ csrfToken, navigate }: { csrfToken: string; navigate: CrmNavigate }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/property-cases/pipeline/?search=${query}`, `/crm/api/inquiries/pipeline/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const stages = ["LEAD", "ASSIGNMENT", "ACCEPTANCE", "APPRAISAL", "REVIEW", "PROPERTY_FILE", "NEEDS", "INTRODUCTION", "VIEWING", "NEGOTIATION", "COMPLETED"];
  const propertyCases: Row[] = (data[urls[0]] || []).map((item: Row) => ({ ...item, _crmKind: "property_case" }));
  const inquiries: Row[] = (data[urls[1]] || []).map((item: Row) => ({ ...item, _crmKind: "inquiry" }));
  const all: Row[] = [...propertyCases, ...inquiries];
  return (
    <Shell title="کاریز عملیات" subtitle="کارت‌ها رکورد واقعی‌اند و جابه‌جایی کارت مرحله را مستقیم تغییر نمی‌دهد؛ برای جزئیات پرونده روی کارت بزنید." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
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
