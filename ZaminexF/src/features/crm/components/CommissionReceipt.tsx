import { useMemo, useRef, useState } from "react";
import { WorkspaceDialog } from "../../../shared/components/WorkspaceDialog";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { formatJalaliDateTime } from "../../../shared/lib/jdate";
import { formatPriceToPersianWords } from "../../../shared/lib/utils";
import { Btn, Card } from "./CrmUIKit";
import { useLoad } from "../lib/useCrmLoad";
import { printCrmContent } from "../lib/printCrmContent";
import { moneyOrUnknown, numberOrUnknown } from "../lib/financeDomain";

type Receipt = {
  commission: number; receipt_number: string; contract_number: string; payer_name: string;
  amount: string; issued_at: string;
  payments: { id: number; amount: string; paid_at: string; method: string; reference_number: string }[];
};
export function CommissionReceipt({ claimId, csrfToken, onClose }: { claimId: number; csrfToken: string; onClose: () => void }) {
  const url = `/crm/api/commissions/${claimId}/receipt/`;
  const urls = useMemo(() => [url], [url]);
  const { data, loading, error, reload } = useLoad(urls, csrfToken);
  const receipt = data[url] as Receipt | undefined;
  const content = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useErrorState("");
  return <WorkspaceDialog title="چاپ رسید دریافت کمیسیون" onClose={() => { if (!printing) onClose(); }} className="max-w-2xl rounded-2xl bg-card">
    <Card variant="layout">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">چاپ رسید دریافت کمیسیون</h2><Btn color="light" disabled={printing} onClick={onClose}>بستن</Btn></div>
      <p className="mb-3 text-sm text-muted-foreground">چاپ روی کاغذ A5، بر اساس دریافت‌های ثبت‌شده و برگشت‌نخورده.</p>
      {loading ? <p role="status">در حال دریافت اطلاعات رسید…</p> : error ? <div><p role="alert" className="text-sm text-destructive">{error}</p><Btn color="light" onClick={reload}>تلاش دوباره</Btn></div> : receipt ? <>
        <div ref={content} dir="rtl" className="rounded-xl border bg-card p-5 text-foreground" style={{ fontSize: '12px', lineHeight: 2, overflowWrap: 'anywhere' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid #aaa', paddingBottom: '8px' }}><span>شماره رسید: <bdi>{receipt.receipt_number}</bdi></span><span>تاریخ صدور: {formatJalaliDateTime(receipt.issued_at).date}</span></div>
          <h2 data-print-hidden style={{ textAlign: 'center', margin: '16px 0' }}>رسید دریافت کمیسیون</h2>
          <p>مبلغ <strong><bdi>{moneyOrUnknown(receipt.amount)}</bdi></strong> از <strong><bdi>{receipt.payer_name}</bdi></strong> بابت کمیسیون قرارداد شمارهٔ <strong><bdi>{receipt.contract_number}</bdi></strong> دریافت گردید.</p>
          <p>مبلغ به حروف: {formatPriceToPersianWords(receipt.amount)}</p>
          <h3 style={{ marginTop: '16px', fontSize: '12px' }}>ریز دریافت‌های ثبت‌شده</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}><thead><tr><th>شماره / تاریخ دریافت</th><th>مبلغ (تومان)</th><th>روش / مرجع</th></tr></thead><tbody>{receipt.payments.map((payment) => <tr key={payment.id}><td>#{numberOrUnknown(String(payment.id))}<br />{formatJalaliDateTime(payment.paid_at).date}</td><td>{Number(payment.amount).toLocaleString('fa-IR')}</td><td>{payment.method || 'ثبت نشده'}{payment.reference_number ? <><br /><bdi>{payment.reference_number}</bdi></> : null}</td></tr>)}</tbody></table>
          <div style={{ marginTop: '24px', minHeight: '60px', textAlign: 'left', breakInside: 'avoid' }}>مهر و امضای دریافت‌کننده</div>
        </div>
        {printError ? <p role="alert" className="mt-3 text-sm text-destructive">{printError}</p> : null}
        <div className="sticky bottom-0 mt-4 flex gap-2 border-t bg-card py-3"><Btn disabled={printing} onClick={async () => {
          if (!content.current || printing) return;
          setPrinting(true); setPrintError("");
          try { await printCrmContent(content.current, "رسید دریافت کمیسیون", false, "A5"); }
          catch (reason) { setPrintError(reason instanceof Error ? reason.message : "چاپ رسید انجام نشد."); }
          finally { setPrinting(false); }
        }}>{printing ? 'در حال آماده‌سازی…' : 'چاپ A5'}</Btn></div>
      </> : null}
    </Card>
  </WorkspaceDialog>;
}
