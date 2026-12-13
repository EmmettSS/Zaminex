import { toast } from '../../../shared/lib/utils';
import { useErrorState } from '../../../shared/lib/useErrorState';
import {useEffect, useRef, useState} from 'react';
import {apiFetch, readJson, apiErrorMessage} from '../../../shared/lib/apiClient';
import {usePermissions} from '../../../shared/lib/permissions';
import {Btn} from '../../../shared/components/ui/Btn';

type Settings = {
  ai_property_enabled: boolean;
  ai_staff_enabled: boolean;
  staff_ai_refresh_hours: number;
  service_enabled: boolean;
  service_configured: boolean;
};

export function AISettings({csrfToken}: {csrfToken: string}) {
  const {can} = usePermissions();
  const allowed = can('ai.manage');
  const [saved, setSaved] = useState<Settings | null>(null);
  const [property, setProperty] = useState(false);
  const [staff, setStaff] = useState(false);
  const [hours, setHours] = useState('1');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [, setError] = useErrorState('');
  const [retry, setRetry] = useState(0);
  const session = useRef<AbortController | null>(null);
  const apply = (data: Settings) => {
    setSaved(data);
    setProperty(data.ai_property_enabled);
    setStaff(data.ai_staff_enabled);
    setHours(String(data.staff_ai_refresh_hours));
  };
  useEffect(() => {
    const controller = new AbortController();
    session.current = controller;
    setSaved(null); setError('');  setSaving(false);
    if (!allowed) {setLoading(false); return () => controller.abort();}
    setLoading(true);
    apiFetch('/common/api/ai-settings/', {signal: controller.signal, notifyErrors: false}, csrfToken).then(async response => {
      const data = await readJson(response, {notifyErrors: false});
      if (!response.ok) throw new Error(apiErrorMessage(data, 'دریافت تنظیمات هوش مصنوعی انجام نشد.'));
      if (!controller.signal.aborted) apply(data);
    }).catch(e => {if (!controller.signal.aborted) setError(e.message);})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [allowed, csrfToken, retry]);

  const valid = /^\d+$/.test(hours) && Number(hours) >= 1 && Number(hours) <= 720;
  const changes = saved ? {
    ...(property !== saved.ai_property_enabled ? {ai_property_enabled: property} : {}),
    ...(staff !== saved.ai_staff_enabled ? {ai_staff_enabled: staff} : {}),
    ...(Number(hours) !== saved.staff_ai_refresh_hours ? {staff_ai_refresh_hours: Number(hours)} : {}),
  } : {};
  const save = async () => {
    const controller = session.current;
    if (!allowed || !saved || !valid || saving || !Object.keys(changes).length || !controller || controller.signal.aborted) return;
    setSaving(true); setError(''); 
    try {
      const response = await apiFetch('/common/api/ai-settings/', {method: 'PATCH', body: JSON.stringify(changes), signal: controller.signal, notifyErrors: false}, csrfToken);
      const data = await readJson(response, {notifyErrors: false});
      if (!response.ok) throw new Error(apiErrorMessage(data, 'ذخیره تنظیمات هوش مصنوعی انجام نشد.'));
      if (!controller.signal.aborted) {
        apply(data); toast({type: 'success', message: 'تنظیمات هوش مصنوعی ذخیره شد.'});
        window.dispatchEvent(new Event('zaminex:ai-settings-changed'));
      }
    } catch (e) {if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'ذخیره تنظیمات انجام نشد.');}
    finally {if (!controller.signal.aborted) setSaving(false);}
  };

  if (!allowed) return null;
  return <section className="mx-auto w-full max-w-4xl space-y-4" aria-labelledby="ai-settings-title">
    <div>
      <h2 id="ai-settings-title" className="font-bold">هوش مصنوعی</h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">انتخاب کنید تحلیل هوش مصنوعی در کدام بخش‌ها نمایش داده شود. تغییرها پس از ذخیره برای همه کاربران اعمال می‌شوند.</p>
    </div>
    {loading ? <p role="status">در حال دریافت تنظیمات هوش مصنوعی…</p> : saved ? <form noValidate onSubmit={e => {e.preventDefault(); void save();}} className="overflow-hidden rounded-xl border border-border bg-card" aria-busy={saving}>
      <div className="border-b border-border bg-surface-muted p-5 space-y-1">
        <p className="text-sm font-semibold">وضعیت سرویس: {saved.service_enabled && saved.service_configured ? 'فعال و پیکربندی‌شده' : saved.service_enabled ? 'پیکربندی ناقص' : 'غیرفعال'}</p>
        {(!saved.service_enabled || !saved.service_configured) && <p className="text-sm leading-7 text-muted-foreground">تا فعال‌شدن و تکمیل اتصال سرویس، تحلیلی انجام نمی‌شود. مدیر سیستم می‌تواند اتصال را از پنل مدیریت تنظیم کند.</p>}
      </div>
      <fieldset disabled={saving} className="divide-y divide-border">
        <legend className="sr-only">محل‌های تحلیل هوش مصنوعی</legend>
        <div className="p-5 space-y-2">
          <label className="flex items-center gap-3 text-sm font-semibold cursor-pointer"><input type="checkbox" checked={property} onChange={e => {setProperty(e.target.checked); }} aria-describedby="ai-property-help" className="size-4 accent-primary"/>تحلیل ملک</label>
          <p id="ai-property-help" className="text-sm leading-7 text-muted-foreground">تحلیل ویژگی‌ها و نکات مثبت و منفی در جزئیات ملک نمایش داده شود.</p>
        </div>
        <div className="p-5 space-y-2">
          <label className="flex items-center gap-3 text-sm font-semibold cursor-pointer"><input type="checkbox" checked={staff} onChange={e => {setStaff(e.target.checked); }} aria-describedby="ai-staff-help" className="size-4 accent-primary"/>تحلیل کارمندان</label>
          <p id="ai-staff-help" className="text-sm leading-7 text-muted-foreground">تحلیل عملکرد در جزئیات کارمند برای کاربران دارای مجوز و محدوده مجاز نمایش داده شود.</p>
          <label htmlFor="ai-staff-hours" className="block pt-3 text-sm">فاصله تحلیل مجدد کارمندان (ساعت)</label>
          <input id="ai-staff-hours" type="number" dir="ltr" min={1} max={720} step={1} required value={hours} onChange={e => {setHours(e.target.value); }} aria-describedby="ai-hours-help" aria-invalid={!valid} className="w-full max-w-xs rounded-xl border border-input bg-input-background px-3 py-3"/>
          <p id="ai-hours-help" className="text-sm leading-7 text-muted-foreground">از ۱ تا ۷۲۰ ساعت. تا پایان این فاصله همان تحلیل ذخیره‌شده نمایش داده می‌شود؛ پس از آن، اولین مراجعه تحلیل را تازه می‌کند.</p>
          {!valid && <p role="alert" className="text-sm text-destructive">فاصله تحلیل باید عدد صحیح بین ۱ و ۷۲۰ ساعت باشد.</p>}
        </div>
      </fieldset>
      <div className="border-t border-border bg-surface-muted p-5 space-y-3">
        <p className="text-sm leading-7 text-muted-foreground">با خاموش‌کردن هر بخش، تحلیل تازه و نمایش تحلیل قبلی آن متوقف می‌شود. سوابق حذف نمی‌شوند.</p>
        <Btn type="submit" variant="primary" disabled={saving || !valid || !Object.keys(changes).length}>{saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات هوش مصنوعی'}</Btn>
      </div>
    </form> : <Btn onClick={() => setRetry(n => n + 1)}>تلاش دوباره</Btn>}
  </section>;
}
