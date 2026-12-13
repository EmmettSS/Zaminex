import { toast } from '../../../shared/lib/utils';
import { useErrorState } from "../../../shared/lib/useErrorState";
import {ActionError} from "./ActionError";
import {useState, type ReactNode} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';
import {JalaliDateTimeInput} from '../../../shared/components/ui/JalaliDateTimeInput';
import {usePermissions} from '../../../shared/lib/permissions';
import {post} from '../lib/crmApi';
import type {Row} from '../types';
export function DealMeetingActions({deal,csrfToken,onChanged,children}:{deal:Row;csrfToken:string;onChanged:()=>Promise<unknown>;children?:ReactNode}){
 const {can}=usePermissions();const [open,setOpen]=useState(false);const [start,setStart]=useState('');const [end,setEnd]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useErrorState('');
 const [savedDeal,setSavedDeal]=useState<Row|null>(null);
 const current=savedDeal?.id===deal.id && Number(savedDeal.version)>Number(deal.version) ? savedDeal : deal;
 const active=['NEGOTIATION','AGREED'].includes(current.stage);
 const validTimes=Number.isFinite(Date.parse(start)) && Number.isFinite(Date.parse(end));
 const timeError=start && end && (!validTimes || Date.parse(end)<=Date.parse(start)) ? 'پایان جلسه باید بعد از شروع آن باشد.' : '';
 function changeStart(value:string){setStart(value);const instant=Date.parse(value);if(Number.isFinite(instant) && (!end || !Number.isFinite(Date.parse(end)) || Date.parse(end)<=instant))setEnd(new Date(instant+3600000).toISOString());}
 async function save(cancel=false){if(busy || !cancel && (!validTimes || timeError))return;setBusy(true);setError('');try{const saved=await post(csrfToken,`/crm/api/deals/${current.id}/schedule_meeting/`,{version:current.version,...(cancel?{cancel:true}:{meeting_at:start,meeting_ends_at:end})});if(saved?.id===current.id && typeof saved.version==='number')setSavedDeal(saved);toast({type: 'success', message: cancel?'زمان جلسه لغو شد.':'زمان جلسه مذاکره ثبت شد.'});setOpen(false);try{await onChanged();}catch{toast({type: 'error', message: 'زمان جلسه ثبت شد؛ دریافت دوباره اطلاعات پرونده انجام نشد. صفحه را تازه کنید.'});}}catch(e){setError(e instanceof Error?e.message:'ثبت جلسه انجام نشد.');}finally{setBusy(false);}}
 return <div className="mt-3 space-y-3">
 
 {current.meeting_at?<p className="text-sm">جلسه: {new Date(current.meeting_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})} تا {new Date(current.meeting_ends_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</p>:<p className="text-sm text-muted-foreground">زمان جلسه مذاکره تعیین نشده است.</p>}
 <div className="flex flex-nowrap items-center gap-3 whitespace-nowrap">
 {active && can('deal.manage')?<Btn color="info" size="comfortable" onClick={()=>{setStart(current.meeting_at||'');setEnd(current.meeting_ends_at||'');setError('');setOpen(true);}}>{current.meeting_at?'تغییر یا لغو جلسه':'تعیین زمان جلسه مذاکره'}</Btn>:null}
 {children}
 </div>
 <AccessibleModal open={open} title="زمان جلسه مذاکره" subtitle={deal.property_file_title} closeOnBackdrop={false} onClose={()=>{if(!busy)setOpen(false);}} maxWidthClass="max-w-xl">
 <div className="space-y-4"><p>هم‌پوشانی جلسه‌های همین مسئول مجاز نیست. بازدیدها و تعداد پرونده‌های مذاکره محدود نمی‌شوند.</p>
 <JalaliDateTimeInput name={`meeting_${deal.id}`} label="شروع جلسه" value={start} onChange={changeStart} required/>
 <JalaliDateTimeInput name={`meeting_end_${deal.id}`} label="پایان جلسه" value={end} onChange={setEnd} required/>
 {timeError?<p role="alert" className="text-sm text-destructive">{timeError}</p>:null}<ActionError message={error}/><div className="flex flex-wrap gap-2"><Btn size="comfortable" disabled={busy || !validTimes || Boolean(timeError)} onClick={()=>void save()}>ثبت زمان جلسه</Btn>{current.meeting_at?<Btn size="comfortable" color="negative" disabled={busy} onClick={()=>void save(true)}>لغو جلسه</Btn>:null}<Btn color="light" disabled={busy} onClick={()=>setOpen(false)}>انصراف</Btn></div></div>
 </AccessibleModal></div>;
}
