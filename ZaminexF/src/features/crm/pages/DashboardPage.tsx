import { useLoad } from "../lib/useCrmLoad";
import { Shell, Card } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import type { CrmNavigate } from "../types";
import type { Page } from "../../../shared/lib/types";

export function CrmDashboard({ csrfToken, navigate }: { csrfToken: string; navigate: CrmNavigate }) {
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
    <Shell title="نمای کلی عملیات" subtitle="شاخص‌ها از همان پرونده‌ها و رکوردهای مجاز شما خوانده می‌شوند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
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
