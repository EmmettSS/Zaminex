import React, { useRef } from 'react';
import { SettingSwitch } from '../../../shared/components/ui/SettingSwitch';
import { Btn } from '../../../shared/components/ui/Btn';

export type AutomationRow = {key:string; event:string; channel:'followup'|'task'; group:string; label:string; enabled:boolean; title:string; description:string; tags:{key:string;label:string;sample:string}[]};
export type AutomationOverride = Partial<Pick<AutomationRow,'enabled'|'title'|'description'>>;
export type AutomationPreferences = Record<string,AutomationOverride>;

function RuleEditor({row,value,disabled,onChange}:{row:AutomationRow;value:AutomationOverride;disabled:boolean;onChange:(value:AutomationOverride)=>void}) {
  const titleInput = useRef<HTMLInputElement>(null);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);
  const activeField = useRef<'title'|'description'>('title');
  const effective={...row,...value};
  const channelLabel=row.channel==='followup'?'پیگیری':'وظیفه';
  const id=`automation-${row.key.replaceAll('.','-')}`;
  function preview(text:string) {return text.replace(/#([^#]+)#/g,(_match,key)=>row.tags.find(tag=>tag.key===key)?.sample ?? '');}
  function insert(key:string) {
    const field=activeField.current;
    const input=field==='title'?titleInput.current:descriptionInput.current;
    const text=effective[field]; const start=input?.selectionStart ?? text.length; const end=input?.selectionEnd ?? start;
    const token=`#${key}#`; const next=text.slice(0,start)+token+text.slice(end);
    if(next.length>(field==='title'?255:5000))return;
    onChange({...value,[field]:next});
    requestAnimationFrame(()=>{input?.focus();input?.setSelectionRange(start+token.length,start+token.length);});
  }
  return <div className="mt-4 rounded-xl border border-border p-4">
    <SettingSwitch label={`${channelLabel}: ${row.label}`} description="ساخت این مورد برای رویدادهای بعدی" checked={effective.enabled} disabled={disabled} onChange={enabled=>onChange({...value,enabled})}/>
    <div className="space-y-3">
      <label className="block text-sm font-medium" htmlFor={`${id}-title`}>عنوان {channelLabel}: {row.label}</label>
      <input id={`${id}-title`} ref={titleInput} value={effective.title} maxLength={255} disabled={disabled} onFocus={()=>{activeField.current='title';}} onChange={event=>onChange({...value,title:event.target.value})} className="w-full rounded-lg border border-border bg-background p-3 text-sm"/>
      <label className="block text-sm font-medium" htmlFor={`${id}-description`}>توضیح {channelLabel}: {row.label}</label>
      <textarea id={`${id}-description`} ref={descriptionInput} value={effective.description} rows={2} maxLength={5000} disabled={disabled} onFocus={()=>{activeField.current='description';}} onChange={event=>onChange({...value,description:event.target.value})} className="w-full rounded-lg border border-border bg-background p-3 text-sm leading-7"/>
      <div className="flex flex-wrap gap-2" aria-label={`متغیرهای ${channelLabel}: ${row.label}`}>{row.tags.map(tag=><Btn key={tag.key} variant="secondary" disabled={disabled} onClick={()=>insert(tag.key)}>{tag.label}</Btn>)}</div>
      <p className="text-xs leading-6 text-muted-foreground">متغیر را انتخاب کنید تا در محل نشانگر وارد عنوان یا توضیح شود.</p>
      <div className="rounded-lg bg-muted/30 p-3 text-sm leading-7" aria-label={`پیش‌نمایش ${channelLabel}: ${row.label}`}><p className="font-medium">{preview(effective.title) || 'عنوان خالی است'}</p><p className="text-muted-foreground">{preview(effective.description) || 'توضیح خالی است'}</p></div>
      <Btn variant="secondary" disabled={disabled || Object.keys(value).length===0} onClick={()=>onChange({})}>بازگشت به پیش‌فرض</Btn>
    </div>
  </div>;
}

export function AutomationRulesEditor({channel,rows,preferences,disabled,onChange}:{channel:'followup'|'task';rows:AutomationRow[];preferences:AutomationPreferences;disabled:boolean;onChange:(value:AutomationPreferences)=>void}) {
  const items=rows.filter(row=>row.channel===channel);
  if(!items.length)return <p role="status" className="py-3 text-sm text-muted-foreground">فهرست کارهای خودکار در دسترس نیست؛ صفحه را پس از به‌روزرسانی سرور تازه کنید.</p>;
  return <div className="mb-5 space-y-5">{Array.from(new Set(items.map(item=>item.group))).map(group=><section key={group} aria-label={`${channel==='followup'?'پیگیری‌های':'وظیفه‌های'} ${group}`} className="border-t border-border pt-4">
    <h3 className="text-sm font-bold text-primary">{group}</h3>
    {items.filter(item=>item.group===group).map(row=><RuleEditor key={row.key} row={row} value={preferences[row.key] ?? {}} disabled={disabled} onChange={value=>{const next={...preferences};if(Object.keys(value).length)next[row.key]=value;else delete next[row.key];onChange(next);}}/>)}
  </section>)}</div>;
}
