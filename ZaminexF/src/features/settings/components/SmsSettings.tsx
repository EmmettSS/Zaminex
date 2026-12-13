import React, { useEffect, useRef, useState } from 'react';
import { apiErrorMessage, apiFetch, readJson } from '../../../shared/lib/apiClient';
import { formatJalaliDT } from '../../../shared/lib/jdate';
import { Card } from '../../../shared/components/ui/Card';
import { Btn } from '../../../shared/components/ui/Btn';
import { UnifiedSelect } from '../../../shared/components/ui/UnifiedSelect';
import { toast } from '../../../shared/lib/utils';
import { useErrorState } from '../../../shared/lib/useErrorState';
import { SettingsSectionTabs } from './SettingsSectionTabs';
import { Pagination } from '../../../shared/components/Pagination';

const kinds = [
  ['assignment', 'تعیین یا تغییر کارشناس برای مشتری'],
  ['expert', 'ارجاع برای کارشناس'],
  ['reception', 'سرنخ جدید برای کارتابل پذیرش'],
  ['share', 'لینک فایل‌های معرفی‌شده'],
  ['listing', 'ثبت فایل عرضه برای مالک'],
  ['negotiation', 'زمان مذاکره مدیر کل'],
] as const;
const loginFields = [
  ['smsir_template_id', 'کد قالب SMS.ir — کد ورود'],
  ['smsir_line_number', 'شماره خط SMS.ir (اختیاری)'],
  ['kavenegar_template_name', 'نام قالب کاوه‌نگار — کد ورود'],
  ['kavenegar_sender', 'شماره فرستنده کاوه‌نگار'],
  ['kavenegar_message', 'متن کد ورود کاوه‌نگار در نبود قالب'],
] as const;
const statusOptions = [
  ['pending','در صف'], ['processing','در حال ارسال'], ['sent','پذیرفته‌شده توسط سرویس'],
  ['failed','ناموفق'], ['unknown','نتیجه نامشخص'], ['skipped','ارسال نشد'],
];
type Config = { notification_enabled: boolean; notification_public_base_url: string; [key: string]: string | boolean };
type ArchiveRow = { id: number; kind_label: string; recipient: string; text: string; status_label: string; provider: string; error: string; created_at: string };
const initial: Config = { notification_enabled: false, notification_public_base_url: '' };
const inputClass = 'w-full min-h-11 rounded-xl border border-input bg-input-background px-3 py-2 text-sm focus:ring-2 focus:ring-ring';

export function SmsSettings({ csrfToken, archiveOnly = false, canViewArchive = true }: { csrfToken: string; archiveOnly?: boolean; canViewArchive?: boolean }) {
  const [tab, setTab] = useState(archiveOnly ? 'archive' : 'general');
  const provider = tab === 'smsir' ? 'smsir' : 'kavenegar';
  const providerName = provider === 'smsir' ? 'SMS.ir' : 'کاوه‌نگار';
  const [config, setConfig] = useState<Config>(initial);
  const [keys, setKeys] = useState({ smsir_api_key: '', kavenegar_api_key: '' });
  const [savedKeys, setSavedKeys] = useState({ smsir_api_key: '', kavenegar_api_key: '' });
  const [visibleKeys, setVisibleKeys] = useState({ smsir: false, kavenegar: false });
  const [revealing, setRevealing] = useState(false);
  async function toggleKey() {
    if (visibleKeys[provider]) { setVisibleKeys(current => ({ ...current, [provider]: false })); return; }
    const key = `${provider}_api_key` as const;
    if (keys[key] || savedKeys[key]) { setVisibleKeys(current => ({ ...current, [provider]: true })); return; }
    setRevealing(true);
    try {
      const res = await apiFetch(`/crm/api/sms-settings/reveal-key/?provider=${provider}`, {}, csrfToken);
      const body = await readJson(res);
      if (!res.ok) throw new Error(apiErrorMessage(body, 'نمایش کلید انجام نشد.'));
      setSavedKeys(current => ({ ...current, [key]: body.key || '' }));
      setVisibleKeys(current => ({ ...current, [provider]: true }));
    } catch (error) { toast({ type: 'error', message: error instanceof Error ? error.message : 'نمایش کلید انجام نشد.' }); }
    finally { setRevealing(false); }
  }
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useErrorState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [revision, setRevision] = useState(0);
  const [archiveRevision, setArchiveRevision] = useState(0);
  const [rows, setRows] = useState<ArchiveRow[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useErrorState('');
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (archiveOnly) return;
    const controller = new AbortController();
    setLoading(true); setLoadError('');
    (async () => {
      try {
        const res = await apiFetch('/crm/api/sms-settings/current/', { signal: controller.signal }, csrfToken);
        const body = await readJson(res);
        if (!res.ok) throw new Error(apiErrorMessage(body, 'دریافت تنظیمات پیامک ناموفق بود.'));
        if (!controller.signal.aborted) setConfig({ ...initial, ...body });
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : 'دریافت تنظیمات پیامک ناموفق بود.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [csrfToken, revision, setLoadError, archiveOnly]);

  useEffect(() => {
    if (tab !== 'archive') return;
    const controller = new AbortController();
    setArchiveLoading(true); setArchiveError(''); setRows([]);
    const query = new URLSearchParams({ page: String(page), page_size:'20', status, kind, q:phone });
    (async () => {
      try {
        const res = await apiFetch(`/crm/api/sms-archive/?${query}`, { signal:controller.signal }, csrfToken);
        const body = await readJson(res);
        if (!res.ok) throw new Error(apiErrorMessage(body, 'دریافت آرشیو پیامک‌ها ناموفق بود.'));
        if (!controller.signal.aborted) { setRows(body.results || []); setTotal(body.count || 0); }
      } catch (error) {
        if (!controller.signal.aborted) setArchiveError(error instanceof Error ? error.message : 'دریافت آرشیو پیامک‌ها ناموفق بود.');
      } finally { if (!controller.signal.aborted) setArchiveLoading(false); }
    })();
    return () => controller.abort();
  }, [tab, page, status, kind, phone, csrfToken, archiveRevision, setArchiveError]);

  function update(key: string, value: string | boolean) { setConfig(current => ({ ...current, [key]:value })); }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true);
    const body: Record<string, string | boolean> = { notification_enabled:config.notification_enabled, notification_public_base_url:config.notification_public_base_url };
    Object.entries(keys).forEach(([key, value]) => { if (value.trim()) body[key] = value.trim(); });
    loginFields.forEach(([key]) => { body[key] = config[key] || ''; });
    kinds.forEach(([key]) => { body[`smsir_${key}_template_id`] = config[`smsir_${key}_template_id`] || ''; body[`kavenegar_${key}_template_name`] = config[`kavenegar_${key}_template_name`] || ''; });
    try {
      const res = await apiFetch('/crm/api/sms-settings/current/', { method:'PATCH', body:JSON.stringify(body) }, csrfToken);
      const result = await readJson(res);
      if (!res.ok) throw new Error(apiErrorMessage(result, 'ذخیره تنظیمات پیامک ناموفق بود.'));
      setConfig({ ...initial, ...result }); setKeys({ smsir_api_key: '', kavenegar_api_key: '' }); setSavedKeys({ smsir_api_key: '', kavenegar_api_key: '' }); setVisibleKeys({ smsir: false, kavenegar: false }); toast({ type: 'success', message: 'تنظیمات پیامک ذخیره شد.' });
    } catch (error) { toast({ type: 'error', message: error instanceof Error ? error.message : 'ذخیره تنظیمات پیامک ناموفق بود.' }); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <Card className="p-6 space-y-5">
    <div><h2 className="text-sm font-semibold">{archiveOnly ? "آرشیو پیامک‌ها" : "تنظیمات سرویس پیامک"}</h2><p className="mt-2 text-sm text-muted-foreground">{archiveOnly ? "پیامک‌های حوزه مجاز شما؛ مشاهده آرشیو دسترسی به تنظیمات سرویس نمی‌دهد." : "قالب کد ورود و پیامک‌های اطلاع‌رسانی را در همین بخش مدیریت کنید."}</p></div>
    {!archiveOnly && <SettingsSectionTabs id="sms" label="بخش‌های پیامک" tabs={[{id:'general',label:'عمومی'}, {id:'smsir',label:'SMS.ir'}, {id:'kavenegar',label:'کاوه‌نگار'}, ...(canViewArchive ? [{id:'archive',label:'آرشیو پیامک‌ها'}] : [])]} value={tab} onChange={setTab} />}
    {tab !== 'archive' ? <section role="tabpanel" id={`sms-${tab}-panel`} aria-labelledby={`sms-${tab}-tab`} className="space-y-5">
      {loading && <p role="status">در حال دریافت تنظیمات…</p>}
      {loadError && <div role="alert" className="space-y-2"><p>{loadError}</p><Btn variant="secondary" onClick={() => setRevision(n => n + 1)}>تلاش دوباره</Btn></div>}
      <form noValidate onSubmit={save} className="space-y-5">
        <fieldset disabled={loading || !!loadError || saving} className="space-y-5 disabled:opacity-60">
          {tab === 'general' ? <div className="space-y-5">
            <div><h3 className="text-sm font-semibold">تنظیمات عمومی پیامک</h3><p className="mt-2 text-sm text-muted-foreground">SMS.ir سرویس اصلی است و کاوه‌نگار پشتیبان آن. قالب‌ها و اتصال هر سرویس در تب خودش تنظیم می‌شوند.</p></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={config.notification_enabled} onChange={e => update('notification_enabled', e.target.checked)} />فعال‌سازی پیامک اطلاع‌رسانی</label>
            <p className="text-xs text-muted-foreground">برای اطلاع تعیین کارشناس، ارجاع کار و ارسال لینک فایل‌ها؛ این گزینه روش ورود کاربران را تغییر نمی‌دهد.</p>
            <label className="block text-sm">نشانی پایه سایت و لینک معرفی مشتری<input type="url" dir="ltr" className={`${inputClass} mt-2`} value={config.notification_public_base_url} placeholder="https://example.com" onChange={e => update('notification_public_base_url', e.target.value)} /></label><p className="text-xs text-muted-foreground">دامنه کامل مانند https://example.com را بدون مسیر وارد کنید. لینک قابل کپی معرفی مشتری از این نشانی ساخته می‌شود؛ کد کوتاه ارسالی پیامک تغییری نمی‌کند. اگر خالی باشد، لینک معرفی از نشانی فعلی پنل استفاده می‌کند.</p>
          </div> : <div className="space-y-5">
            <div><h3 className="text-sm font-semibold">اتصال به {providerName}</h3><p className="mt-2 text-sm text-muted-foreground">وضعیت کلید: {config[`${provider}_configured`] ? 'تنظیم شده' : 'تنظیم نشده'}. کلید ثبت‌شده پوشیده است؛ برای دیدن آن «نمایش کلید» را بزنید. برای تغییر، کلید جدید را وارد کنید.</p></div>
            <label className="block text-sm">کلید API {providerName}<input type={visibleKeys[provider] ? "text" : "password"} placeholder={config[`${provider}_configured`] ? "••••••••••••" : "کلیدی ثبت نشده است"} autoComplete="new-password" dir="ltr" className={`${inputClass} mt-2`} value={keys[`${provider}_api_key`] || savedKeys[`${provider}_api_key`]} onChange={e => { setKeys(current => ({ ...current, [`${provider}_api_key`]: e.target.value })); }} /></label>
            <Btn variant="secondary" disabled={revealing || (!config[`${provider}_configured`] && !keys[`${provider}_api_key`])} onClick={toggleKey}>{revealing ? 'در حال دریافت کلید…' : `${visibleKeys[provider] ? 'پنهان‌کردن' : 'نمایش'} کلید ${providerName}`}</Btn>
            <fieldset className="space-y-3 border-t border-border pt-4">
              <legend className="text-sm font-semibold">کد ورود یک‌بارمصرف</legend>
              <p className="text-xs text-muted-foreground">{provider === 'smsir' ? 'قالب ورود را با متغیر CODE در پنل SMS.ir ثبت کنید.' : 'اگر قالب ورود ندارید، متن پیام با جایگزینی {code} ارسال می‌شود.'}</p>
              {provider === 'smsir' && <label className="block text-sm">شماره خط SMS.ir (اختیاری)<input dir="ltr" className={`${inputClass} mt-2`} value={String(config.smsir_line_number || '')} onChange={e => update('smsir_line_number', e.target.value)} /></label>}
              <div className={`grid gap-4 ${provider === 'smsir' ? 'grid-cols-1' : 'lg:grid-cols-2'}`}>{loginFields.filter(([key]) => key.startsWith(provider) && key !== 'smsir_line_number').map(([key, label]) => <label key={key} className="block text-sm">{label}<input dir={key === 'kavenegar_message' ? 'rtl' : 'ltr'} className={`${inputClass} mt-2`} value={String(config[key] || '')} onChange={e => update(key, e.target.value)} /></label>)}</div>
            </fieldset>
            <fieldset className="space-y-4 border-t border-border pt-4">
              <legend className="text-sm font-semibold">قالب‌های اطلاع‌رسانی</legend>
              {kinds.map(([kind, label]) => {
                const key = `${provider}_${kind}_template_${provider === 'smsir' ? 'id' : 'name'}`;
                return <label key={kind} className="block text-sm">{provider === 'smsir' ? 'کد قالب SMS.ir' : 'نام قالب کاوه‌نگار'} — {label}<input aria-label={`${provider === 'smsir' ? 'کد قالب SMS.ir' : 'نام قالب کاوه‌نگار'} — ${label}`} dir="ltr" inputMode={provider === 'smsir' ? 'numeric' : 'text'} className={`${inputClass} mt-2`} value={String(config[key] || '')} onChange={e => update(key, e.target.value)} /><span className="mt-1 block text-xs text-muted-foreground">متغیرها: {provider === 'smsir' ? (kind === 'listing' ? 'TITLE؛ عنوان کامل عرضه' : kind === 'negotiation' ? 'CODE، DATE، TIME؛ کد پرونده، تاریخ شمسی و ساعت جلسه' : kind === 'assignment' ? 'CODE، EXPERT، PHONE' : kind === 'share' ? 'CODE، URL' : 'TYPE، CODE') : (kind === 'listing' ? 'token: شناسه عرضه؛ token20: عنوان (حداکثر ۱۰۰ نویسه)' : kind === 'negotiation' ? 'token: کد پرونده، token2: تاریخ شمسی، token3: ساعت جلسه' : kind === 'assignment' ? 'token، token20، token2' : kind === 'share' ? 'token، token2' : 'token، token20')}</span></label>;
              })}
            </fieldset>
          </div>}
          <p className="text-xs text-muted-foreground">دکمه ذخیره، تغییرات هر سه تب تنظیمات پیامک را ثبت می‌کند.</p>
          <div className="flex justify-end border-t border-border pt-4">
            <Btn type="submit" disabled={saving || loading || !!loadError}>{saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات پیامک'}</Btn>
          </div>
        </fieldset>
      </form>
    </section> : <section role="tabpanel" id="sms-archive-panel" aria-labelledby="sms-archive-tab" aria-label="آرشیو پیامک‌های اطلاع‌رسانی" className="space-y-4">
      <p className="text-sm text-muted-foreground">«پذیرفته‌شده توسط سرویس» به معنی تأیید رسیدن پیام به گوشی نیست. نتیجه نامشخص پیش از ارسال مجدد باید در پنل سرویس بررسی شود. این آرشیو مخصوص اطلاع‌رسانی است و پیامک‌های ورود را شامل نمی‌شود.</p>
      <form noValidate className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); setPage(1); setPhone(phoneInput); setArchiveRevision(n => n + 1); }}>
        <label className="text-sm">وضعیت<UnifiedSelect className={`${inputClass} mt-2`} value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">همه وضعیت‌ها</option>{statusOptions.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</UnifiedSelect></label>
        <label className="text-sm">نوع پیام<UnifiedSelect className={`${inputClass} mt-2`} value={kind} onChange={e => { setKind(e.target.value); setPage(1); }}><option value="">همه پیام‌ها</option>{kinds.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</UnifiedSelect></label>
        <label className="text-sm">شماره گیرنده<input type="tel" dir="ltr" className={`${inputClass} mt-2`} value={phoneInput} onChange={e => setPhoneInput(e.target.value)} /></label>
        <Btn type="submit" variant="secondary">جست‌وجو و تازه‌سازی</Btn>
      </form>
      {archiveLoading ? <p role="status">در حال دریافت آرشیو…</p> : archiveError ? <div role="alert"><p>{archiveError}</p><Btn variant="secondary" onClick={() => setArchiveRevision(n => n + 1)}>تلاش دوباره</Btn></div> : <>
        {!rows.length ? <p className="py-6 text-sm text-muted-foreground">پیامکی با این فیلترها ثبت نشده است.</p> : <div className="overflow-x-auto"><table className="w-full text-start text-sm"><caption className="sr-only">آرشیو پیامک‌های اطلاع‌رسانی</caption><thead><tr className="border-b border-border">{['زمان ثبت','نوع و گیرنده','متن پیام','وضعیت ارسال'].map(label => <th key={label} scope="col" className="p-3 text-start">{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-b border-border align-top">
          <td className="p-3 whitespace-nowrap">{formatJalaliDT(row.created_at)}</td><td className="p-3"><p>{row.kind_label}</p><p dir="ltr" className="mt-2 text-start">{row.recipient || 'شماره ثبت نشده'}</p></td><td className="p-3 min-w-64 max-w-md whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{row.text}</td><td className="p-3 min-w-48"><p>{row.status_label}</p>{row.provider && <p className="mt-1 text-muted-foreground">{row.provider === 'smsir' ? 'SMS.ir' : 'کاوه‌نگار'}</p>}{row.error && <p className="mt-2 text-muted-foreground">{row.error}</p>}</td>
        </tr>)}</tbody></table></div>}
        <Pagination page={page} total={total} pageSize={20} onPageChange={setPage} />
      </>}
    </section>}
  </Card>;
}
