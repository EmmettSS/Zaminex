import { Card, Btn } from "./CrmUIKit";
import { useLoad } from "../lib/useCrmLoad";
import { Badge } from "../../../shared/components/ui/Badge";
import { supplyStatusBadgeMeta } from "../lib/supplyDomain";
import type { Row, CrmNavigate } from "../types";

export function CaseListings({ propertyId, csrfToken, navigate }: {propertyId: number | string; csrfToken: string; navigate: CrmNavigate}) {
  const url = `/crm/api/properties/${propertyId}/listings/`;
  const { data, loading, error, reload } = useLoad([url], csrfToken);
  const items = (data[url] || []) as Row[];
  return <Card className="space-y-3">
    <h3 className="font-bold">فایل‌های عرضه این ملک</h3>
    <p className="text-xs text-muted-foreground">نوع معامله و وضعیت هر فایل مستقل است؛ برای شرایط و مبالغ، جزئیات همان فایل را باز کنید.</p>
    {loading ? <p role="status">در حال دریافت فایل‌های عرضه…</p> : error ? <div role="alert"><p>{error}</p><Btn onClick={reload}>تلاش دوباره</Btn></div> : !items.length ? <p className="text-sm text-muted-foreground">هنوز فایل عرضه‌ای برای این ملک ثبت نشده است.</p> : items.map(item => {
      const meta = supplyStatusBadgeMeta("listing", item.status);
      return <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 bg-card">
        <div><strong>{item.title || `فایل ${item.id}`}</strong><div className="mt-1 flex gap-2 text-xs"><span>نوع معامله: {item.dealTypeDisplay || item.deal_type_display || "نامشخص"}</span><Badge label={meta.label} variant={meta.variant} /></div></div>
        <Btn color="light" onClick={() => navigate("property-file-detail", item.id)}>جزئیات فایل</Btn>
      </div>;
    })}
  </Card>;
}
