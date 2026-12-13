import { toast } from '../../../shared/lib/utils';
import { useErrorState } from '../../../shared/lib/useErrorState';
import React, { useEffect, useState, useRef } from 'react';
import { apiFetch, readJson, apiErrorMessage } from '../../../shared/lib/apiClient';
import { Card } from '../../../shared/components/ui/Card';
import { Btn } from '../../../shared/components/ui/Btn';
import { SettingSwitch } from '../../../shared/components/ui/SettingSwitch';
import { InquiryDraftGuard } from '../../crm/components/InquiryDraftGuard';
import { AutomationRulesEditor, type AutomationPreferences, type AutomationRow } from './AutomationRulesEditor';
import { SettingsSectionTabs } from './SettingsSectionTabs';

type CatalogItem = { key: string; label: string; description: string; channel: 'internal' | 'sms'; group?: string };
type Config = { automation_catalog?: AutomationRow[]; automation_preferences?: AutomationPreferences; listing_sms_title_template?: string; notification_preferences: Record<string, boolean>; automatic_followups_enabled: boolean; automatic_tasks_enabled: boolean; notification_catalog: CatalogItem[] };
const listingTags = [{tag:'deal_type',label:'نوع معامله',sample:'فروش'},{tag:'property_type',label:'نوع ملک',sample:'آپارتمان'},{tag:'area',label:'متراژ',sample:'۱۲۰'},{tag:'region',label:'محله',sample:'محله آزمایشی'}];
const endpoint = '/crm/api/workflow-settings/notifications/';
export function SystemNotificationsSettings({ csrfToken, canManageNotifications = false, canManageAutomation = false }: { csrfToken: string; canManageNotifications?: boolean; canManageAutomation?: boolean }) {
  const templateInput = useRef<HTMLTextAreaElement>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [baseline, setBaseline] = useState('');
  const [section, setSection] = useState(canManageNotifications ? 'notifications' : 'automation');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useErrorState('');
  const [attempt, setAttempt] = useState(0);
  const editable = (value: Config) => ({
    ...(canManageNotifications ? {listing_sms_title_template:value.listing_sms_title_template ?? '#deal_type#', notification_preferences:value.notification_preferences} : {}),
    ...(canManageAutomation ? {automation_preferences:value.automation_preferences ?? {},automatic_followups_enabled:value.automatic_followups_enabled,automatic_tasks_enabled:value.automatic_tasks_enabled} : {}),
  });
  useEffect(() => {
    let cancelled = false;
    setConfig(null); setBaseline('');
    setSection(canManageNotifications ? 'notifications' : 'automation');
    if (!canManageNotifications && !canManageAutomation) { setLoading(false); return; }
    setLoading(true); setError('');
    (async () => {
      try {
        const response = await apiFetch(endpoint, {method:'GET'}, csrfToken);
        const data = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(data, 'دریافت تنظیمات اعلانات ناموفق بود.'));
        if (canManageNotifications && !Array.isArray(data.notification_catalog)) throw new Error('فهرست اعلانات در دسترس نیست؛ نسخه سرور را بررسی کنید.');
        if (!cancelled) { setConfig(data); setBaseline(JSON.stringify(editable(data))); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'دریافت تنظیمات ناموفق بود.'); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [csrfToken, attempt, canManageNotifications, canManageAutomation]);
  const dirty = config !== null && JSON.stringify(editable(config)) !== baseline;
  async function save() {
    if (!config || saving || loading) return;
    setSaving(true); setError(''); 
    try {
      const response = await apiFetch(endpoint, {method:'PATCH', body: JSON.stringify(editable(config))}, csrfToken);
      const data = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(data, 'ذخیره تنظیمات اعلانات ناموفق بود.'));
      setConfig(data); setBaseline(JSON.stringify(editable(data))); toast({type: 'success', message: 'تنظیمات اعلانات ذخیره شد.'});
    } catch (e) { setError(e instanceof Error ? e.message : 'ذخیره تنظیمات ناموفق بود.'); }
    finally { setSaving(false); }
  }
  const template = config?.listing_sms_title_template ?? '#deal_type#';
  const preview = template.replace(/#(deal_type|property_type|area|region)#/g, (_match, tag) => listingTags.find(item=>item.tag===tag)?.sample ?? '').trim();
  function insertTag(tag: string) {
    const input = templateInput.current;
    const start = input?.selectionStart ?? template.length;
    const end = input?.selectionEnd ?? start;
    const token = `#${tag}#`;
    const next = template.slice(0,start) + token + template.slice(end);
    if (next.length > 500) return;
    
    setConfig(current=>current && ({...current,listing_sms_title_template:next}));
    requestAnimationFrame(()=>{input?.focus();input?.setSelectionRange(start+token.length,start+token.length);});
  }
  return <div className="space-y-5" dir="rtl">
    <InquiryDraftGuard dirty={dirty} busy={saving}/><div><h2 className="text-lg font-bold">اعلانات و خودکارسازی</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">تنظیمات هر بخش با مجوز همان بخش برای همه کاربران اعمال می‌شود. تغییرات پس از ذخیره روی موارد تازه اثر می‌گذارند؛ سوابق قبلی حفظ می‌شوند.</p></div>
    {loading && <p role="status" className="py-8 text-sm text-muted-foreground">در حال دریافت تنظیمات اعلانات…</p>}
    {error && !config && <Btn variant="secondary" onClick={()=>setAttempt(value=>value+1)}>تلاش دوباره</Btn>}
    {config && <>
      <SettingsSectionTabs id="system-notifications" label="بخش‌های اعلانات و خودکارسازی" tabs={[...(canManageNotifications ? [{id:'notifications',label:'اعلانات'}] : []),...(canManageAutomation ? [{id:'automation',label:'پیگیری‌ها و وظایف خودکار'}] : [])]} value={section} onChange={setSection}/>
      {canManageNotifications && <div role="tabpanel" id="system-notifications-notifications-panel" aria-labelledby="system-notifications-notifications-tab" hidden={section !== 'notifications'} className="space-y-5">
        {(['internal','sms'] as const).map(channel=><Card key={channel} className="p-5">
          <h2 className="text-base font-bold">{channel === 'internal' ? 'اعلان‌های داخل سامانه' : 'پیامک‌های اطلاع‌رسانی'}</h2>
          {channel === 'sms' && <p className="mt-2 text-sm leading-7 text-muted-foreground">ارسال پیامک به فعال‌بودن سرویس و تنظیم قالب در بخش «ورود و پیامک» نیز وابسته است. کد ورود پیامکی از این فهرست مستقل است.</p>}
          {Array.from(new Set(config.notification_catalog.filter(item=>item.channel===channel).map(item=>item.group || 'سایر اعلانات'))).map(group=><section key={group} aria-label={group} className="mt-5 border-t border-border pt-4">
            <h3 className="text-sm font-bold text-primary">{group}</h3>
            {config.notification_catalog.filter(item=>item.channel===channel && (item.group || 'سایر اعلانات')===group).map(item=><React.Fragment key={item.key}><SettingSwitch label={item.label} description={item.description} checked={config.notification_preferences[item.key] !== false} disabled={saving}
              onChange={checked=>{setConfig(current=>current && ({...current,notification_preferences:{...current.notification_preferences,[item.key]:checked}}));}}/>
              {item.key === 'sms.listing' && <div className="mb-5 space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                <label htmlFor="listing-sms-title-template" className="block text-sm font-semibold">قالب عنوان پیامک مالکین عرضه</label>
                <textarea id="listing-sms-title-template" ref={templateInput} rows={3} maxLength={500} disabled={saving} value={template} onChange={event=>{setConfig({...config,listing_sms_title_template:event.target.value});}} className="w-full rounded-xl border border-border bg-background p-3 text-sm leading-7" aria-describedby="listing-sms-template-help"/>
                <div className="flex flex-wrap gap-2" aria-label="تگ‌های قالب پیامک">{listingTags.map(item=><Btn key={item.tag} variant="secondary" disabled={saving} onClick={()=>insertTag(item.tag)}>{item.label}</Btn>)}</div>
                <p id="listing-sms-template-help" className="text-xs leading-6 text-muted-foreground">روی هر گزینه بزنید تا در محل نشانگر وارد متن شود. این متن جایگزین عنوان در پترن پیامکی می‌شود؛ برای ارسال فقط نوع معامله، تنها تگ نوع معامله را بگذارید.</p>
                <div className="rounded-lg bg-background p-3 text-sm leading-7"><span className="text-muted-foreground">پیش‌نمایش نمونه: </span><span>{preview || '—'}</span><p className="text-xs text-muted-foreground">تعداد نویسهٔ نمونه: {Array.from(preview).length.toLocaleString('fa-IR')}؛ طول واقعی با اطلاعات هر ملک متفاوت است. محدودیت پارامتر سرویس پیامک همچنان برقرار است.</p></div>
              </div>}
            </React.Fragment>)}
          </section>)}
        </Card>)}
      </div>}
      {canManageAutomation && <div role="tabpanel" id="system-notifications-automation-panel" aria-labelledby="system-notifications-automation-tab" hidden={section !== 'automation'}>
        <Card className="p-5"><h2 className="text-base font-bold">ساخت خودکار کارهای مرتبط</h2>
          <SettingSwitch label="ساخت پیگیری خودکار" description="برای مراحل زیر پیگیری ساخته می‌شود. متن و وضعیت هر مورد را جداگانه تنظیم کنید؛ ثبت دستی پیگیری همچنان در دسترس است." checked={config.automatic_followups_enabled} disabled={saving} onChange={checked=>{setConfig({...config,automatic_followups_enabled:checked});}}/>
          {config.automatic_followups_enabled && <AutomationRulesEditor channel="followup" rows={config.automation_catalog ?? []} preferences={config.automation_preferences ?? {}} disabled={saving} onChange={value=>{setConfig({...config,automation_preferences:value});}}/>}
          <SettingSwitch label="ساخت وظیفه خودکار" description="برای مراحل زیر وظیفه ساخته می‌شود. اگر پیگیری همان مرحله هم فعال باشد، وظیفه به آن وصل می‌شود. خاموش‌کردن این گزینه کارهای قبلی را حذف نمی‌کند." checked={config.automatic_tasks_enabled} disabled={saving} onChange={checked=>{setConfig({...config,automatic_tasks_enabled:checked});}}/>
          {config.automatic_tasks_enabled && <AutomationRulesEditor channel="task" rows={config.automation_catalog ?? []} preferences={config.automation_preferences ?? {}} disabled={saving} onChange={value=>{setConfig({...config,automation_preferences:value});}}/>}
        </Card>
      </div>}
      <div className="flex items-center justify-between gap-4 border-t border-border pt-4"><p className="text-sm text-muted-foreground">{dirty ? 'تغییرات ذخیره‌نشده دارید.' : 'تغییر ذخیره‌نشده‌ای ندارید.'}</p><Btn variant="primary" disabled={saving || !dirty} onClick={save}>{saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات اعلانات'}</Btn></div>
    </>}
  </div>;
}
