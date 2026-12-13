import { toast } from '../../../shared/lib/utils';
import { useErrorState } from '../../../shared/lib/useErrorState';
import {useEffect, useRef, useState} from 'react';
import {apiFetch, readJson, apiErrorMessage} from '../../../shared/lib/apiClient';
import {usePermissions} from '../../../shared/lib/permissions';
import {Btn} from '../../../shared/components/ui/Btn';

export function NumberingSettings({csrfToken}:{csrfToken:string}) {
 const {can}=usePermissions();
 const allowed=can('numbering.manage');
 const [prefix,setPrefix]=useState('');
 const [saved,setSaved]=useState<{prefix:string;nextNumber:string}|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [, setError] = useErrorState('');
 const [retry,setRetry]=useState(0);
 const session=useRef<AbortController|null>(null);
 useEffect(()=>{
  const controller=new AbortController();session.current=controller;
  setSaved(null);setPrefix('');setError('');setSaving(false);
  if(!allowed){setLoading(false);return ()=>controller.abort();}
  setLoading(true);
  apiFetch('/common/api/numbering-settings/',{signal:controller.signal},csrfToken).then(async response=>{
   const data=await readJson(response);
   if(!response.ok)throw new Error(apiErrorMessage(data,'دریافت شماره‌گذاری انجام نشد.'));
   if(!controller.signal.aborted){setSaved(data);setPrefix(data.prefix);}
  }).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[allowed,csrfToken,retry]);
 const save=async()=>{
  const controller=session.current;
  if(!allowed||!saved||saving||!controller||controller.signal.aborted)return;
  setSaving(true);setError('');
  try{
   const response=await apiFetch('/common/api/numbering-settings/',{method:'PATCH',body:JSON.stringify({prefix}),signal:controller.signal},csrfToken);
   const data=await readJson(response);
   if(!response.ok)throw new Error(apiErrorMessage(data,'ذخیره پیشوند انجام نشد.'));
   if(!controller.signal.aborted){setSaved(data);setPrefix(data.prefix);toast({type: 'success', message: 'پیشوند ذخیره شد.'});}
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'ذخیره انجام نشد.');}
  finally{if(!controller.signal.aborted)setSaving(false);}
 };
 if(!allowed)return null;
 const valid=/^[A-Z][A-Z0-9]{0,11}$/.test(prefix);
 return <section className="rounded-xl border border-border bg-card p-6 space-y-4" aria-labelledby="numbering-title">
  <h2 id="numbering-title" className="text-sm font-semibold">شماره‌گذاری پرونده‌ها و اسناد</h2>
  <p className="text-sm leading-7 text-muted-foreground">این پیشوند بین ملک، پرونده ثبت ملک، متقاضی، قرارداد و تیکت مشترک است. تغییر آن فقط روی شماره‌های تازه اثر دارد؛ شماره‌های قبلی و ادامهٔ شمارنده حفظ می‌شوند.</p>
  {loading?<p role="status">در حال دریافت شماره‌گذاری…</p>:saved?<>
   <label htmlFor="numbering-prefix" className="block text-sm">پیشوند شماره‌ها</label>
   <input id="numbering-prefix" dir="ltr" value={prefix} disabled={saving} maxLength={12} aria-describedby="numbering-help" onChange={e=>{setPrefix(e.target.value);}} className="w-full max-w-xs rounded-xl border border-input bg-input-background px-3 py-3" autoComplete="off" spellCheck={false}/>
   <p id="numbering-help" className="text-xs text-muted-foreground">۱ تا ۱۲ حرف بزرگ انگلیسی یا عدد؛ شروع با حرف. برای نمونه: ZF</p>
   <p className="text-sm">نمونهٔ شمارهٔ بعدی: <bdi dir="ltr">{valid?prefix+saved.nextNumber.slice(saved.prefix.length):saved.nextNumber}</bdi></p>
   <p className="text-xs text-muted-foreground">این شماره نمونه است؛ شمارهٔ قطعی هنگام ثبت تعیین می‌شود.</p>
   <Btn variant="primary" disabled={saving||!valid||prefix===saved.prefix} onClick={save}>{saving?'در حال ذخیره…':'ذخیره پیشوند'}</Btn>
  </>:<Btn onClick={()=>setRetry(n=>n+1)}>تلاش دوباره</Btn>}
 </section>;
}
