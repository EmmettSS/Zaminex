import React, { useEffect, useState } from 'react';
import { Card } from '../../../shared/components/ui/Card';
import { Btn } from '../../../shared/components/ui/Btn';
import { SelectField } from '../../../shared/components/ui/SelectField';
import { apiFetch, readJson } from '../../../shared/lib/apiClient';
import { useErrorState } from '../../../shared/lib/useErrorState';

type ActivityRow = {
  id: number; createdAt: string; actor: string; actionLabel: string;
  targetLabel: string; description: string;
  changes: { label: string; old: unknown; new: unknown }[];
};
const PAGE_SIZE = 25;
const valueText = (value: unknown) => value == null || value === '' ? '—' : typeof value === 'boolean' ? (value ? 'بله' : 'خیر') : String(value);
const options = [
  { value: '', label: 'همه فعالیت‌ها' }, { value: 'login', label: 'ورود به سیستم' },
  { value: 'logout', label: 'خروج از سیستم' }, { value: 'profile_updated', label: 'تغییر پروفایل' },
  { value: 'password_changed', label: 'تغییر رمز عبور' }, { value: 'create', label: 'ثبت' },
  { value: 'update', label: 'ویرایش' }, { value: 'delete', label: 'حذف' },
  { value: 'archive', label: 'بایگانی' }, { value: 'complete', label: 'تکمیل' },
  { value: 'status_change', label: 'تغییر وضعیت' }, { value: 'approve', label: 'تأیید' },
  { value: 'reject', label: 'رد' }, { value: 'export', label: 'دریافت خروجی' },
];

export function StaffActivitySection({ consultantId, csrfToken }: { consultantId: string | number; csrfToken?: string }) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ staff: string; rows: ActivityRow[]; count: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useErrorState('');
  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
    if (action) params.set('action', action);
    void (async () => {
      try {
        const response = await apiFetch(`/accounts/staff/${consultantId}/activity/?${params}`, { method: 'GET', signal: controller.signal }, csrfToken);
        const data = await readJson(response);
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error('دریافت سوابق فعالیت کارمند انجام نشد.');
        setState({ staff: String(consultantId), rows: data.results || [], count: data.count || 0 });
      } catch {
        if (!controller.signal.aborted) setError('دریافت سوابق فعالیت کارمند انجام نشد؛ دوباره تلاش کنید.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [consultantId, csrfToken, page, action, revision, setError]);
  const current = state?.staff === String(consultantId) ? state : null;
  return <Card className="overflow-hidden p-0">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b p-5">
      <div><h3 className="font-bold">سوابق فعالیت کارمند</h3>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">فعالیت‌های ثبت‌شده و تغییرات مربوط به پروفایل؛ از جدید به قدیم، به وقت تهران.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-44"><SelectField label="نوع فعالیت" value={action} options={options} onChange={(value) => { setAction(value); setPage(1); }} /></div>
        <Btn variant="secondary" size="sm" disabled={loading} onClick={() => setRevision(v => v + 1)}>به‌روزرسانی سوابق</Btn>
      </div>
    </div>
    <p className="px-5 pt-4 text-xs leading-6 text-muted-foreground">ورود و خروج از زمان فعال‌شدن ثبت این رویدادها نمایش داده می‌شود. بستن مرورگر یا پایان اعتبار نشست، خروج ثبت‌شده نیست.</p>
    {loading ? <p role="status" className="p-5 text-sm">در حال دریافت سوابق…</p> : error ?
      <div role="alert" className="space-y-3 p-5 text-sm"><p>{error}</p><Btn variant="secondary" size="sm" onClick={() => setRevision(v => v + 1)}>تلاش دوباره</Btn></div> : current ? <>
      {current.rows.length ? <div className="overflow-x-auto p-5">
        <table aria-label="سوابق فعالیت کارمند" className="w-full text-right text-sm">
          <thead className="bg-secondary text-xs text-muted-foreground"><tr>
            {['تاریخ و ساعت', 'عملیات', 'موضوع', 'انجام‌دهنده', 'شرح و جزئیات'].map(label => <th key={label} scope="col" className="whitespace-nowrap px-3 py-3 font-medium">{label}</th>)}
          </tr></thead>
          <tbody className="divide-y">{current.rows.map(item => <tr key={item.id}>
            <td className="whitespace-nowrap px-3 py-3 align-top"><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' })}</time></td>
            <td className="px-3 py-3 align-top">{item.actionLabel}</td><td className="px-3 py-3 align-top">{item.targetLabel}</td>
            <td className="px-3 py-3 align-top">{item.actor}</td>
            <td className="min-w-64 break-words px-3 py-3 align-top"><p>{item.description}</p>
              {item.changes?.length ? <details className="mt-2 text-xs"><summary className="cursor-pointer text-primary">مقادیر قبل و بعد</summary>
                <ul className="mt-2 space-y-2">{item.changes.map((change, i) => <li key={i}><strong>{change.label}: </strong><span>{valueText(change.old)}</span><span className="mx-2">←</span><span>{valueText(change.new)}</span></li>)}</ul>
              </details> : null}
            </td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="p-5 text-sm">{action ? 'سابقه‌ای با این نوع فعالیت ثبت نشده است' : 'سابقه‌ای ثبت نشده است'}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-xs">
        <p>{current.count.toLocaleString('fa-IR')} سابقه · صفحه {page.toLocaleString('fa-IR')} از {Math.max(1, Math.ceil(current.count / PAGE_SIZE)).toLocaleString('fa-IR')}</p>
        <div className="flex gap-2"><Btn variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(v => v - 1)}>صفحه قبل سوابق</Btn>
          <Btn variant="secondary" size="sm" disabled={page * PAGE_SIZE >= current.count} onClick={() => setPage(v => v + 1)}>صفحه بعد سوابق</Btn></div>
      </div>
    </> : null}
  </Card>;
}
