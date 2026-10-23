import React, { useEffect, useState } from "react";
import { Building2, FileText, Handshake, Inbox } from "lucide-react";
import { KpiCard } from "../../shared/components/ui/KpiCard";
import { apiFetch } from "../../shared/lib/apiClient";
import type { Page } from "../../shared/lib/types";

type CrmOperationsSummaryData = {
  property_cases?: number;
  pending_leads?: number;
  pending_reviews?: number;
  open_deals?: number;
  commission_final?: number;
  received?: number;
};

const faNumber = (value: unknown): string =>
  typeof value === "number" ? value.toLocaleString("fa-IR") : "۰";

function CrmOperationsSummary({ navigate }: { navigate: (page: Page) => void }) {
  const [summary, setSummary] = useState<CrmOperationsSummaryData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch("/crm/api/crm-dashboard/summary/", { method: "GET" });
        if (!res.ok) return;
        const data = (await res.json()) as CrmOperationsSummaryData;
        if (!cancelled) setSummary(data);
      } catch {
        return;
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (!summary) return null;

  const cards: Array<{ label: string; value: string; sub?: string; icon: React.ReactNode; color: string; target: Page }> = [
    { label: "پرونده‌های ملک", value: faNumber(summary.property_cases), icon: <Building2 size={18} />, color: "bg-blue-50 dark:bg-blue-500/12 text-blue-600 dark:text-blue-300", target: "crm-property-cases" },
    { label: "سرنخ در انتظار پذیرش", value: faNumber(summary.pending_leads), icon: <Inbox size={18} />, color: "bg-amber-50 dark:bg-amber-500/12 text-amber-600 dark:text-amber-300", target: "crm-inbox" },
    { label: "ملک در انتظار بررسی", value: faNumber(summary.pending_reviews), icon: <FileText size={18} />, color: "bg-orange-50 dark:bg-orange-500/12 text-orange-600 dark:text-orange-300", target: "crm-property-cases" },
    { label: "مذاکره‌های باز", value: faNumber(summary.open_deals), icon: <Handshake size={18} />, color: "bg-purple-50 dark:bg-purple-500/12 text-purple-600 dark:text-purple-300", target: "crm-deals" },
  ];

  return (
    <section aria-label="پرونده‌های CRM" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">پرونده‌های CRM</h2>
        {summary.commission_final !== undefined && (
          <button type="button" onClick={() => navigate("crm-finance")} className="text-xs text-primary hover:underline">
            مطالبه کمیسیون {faNumber(summary.commission_final)} تومان · وصول {faNumber(summary.received)} تومان
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <button type="button" key={card.label} onClick={() => navigate(card.target)} className="text-right">
            <KpiCard label={card.label} value={card.value} sub={card.sub} icon={card.icon} color={card.color} />
          </button>
        ))}
      </div>
    </section>
  );
}

export { CrmOperationsSummary };
