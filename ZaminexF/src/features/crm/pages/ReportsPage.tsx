import { useLoad } from "../lib/useCrmLoad";
import { Shell, Card } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import type { Row } from "../types";

export function Reports({ csrfToken }: { csrfToken: string }) {
  const { data, error, loading, reload } = useLoad(["/crm/api/crm-dashboard/reports/", "/crm/api/crm-dashboard/summary/"], csrfToken);
  const report = data["/crm/api/crm-dashboard/reports/"] || {};
  const summary = data["/crm/api/crm-dashboard/summary/"] || {};
  return (
    <Shell title="گزارش‌ها" subtitle="ارزش معامله، مطالبه کمیسیون، وصول و سهم پرداختی جدا گزارش می‌شوند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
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
