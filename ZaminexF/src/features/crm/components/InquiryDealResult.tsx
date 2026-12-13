import { useErrorState } from '../../../shared/lib/useErrorState';
import {InquiryDraftGuard} from "./InquiryDraftGuard";
import {useEffect,useRef,useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn,inputCls} from './CrmUIKit';
import {JalaliDateTimeInput} from '../../../shared/components/ui/JalaliDateTimeInput';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {CrmActionError,post} from '../lib/crmApi';
import type {Row} from '../types';

export function InquiryDealResult({deal,csrfToken,onClose,onChanged,onRefresh,externalDirty=false}:{externalDirty?:boolean;deal:Row|null;csrfToken:string;onClose:()=>void;onChanged:()=>Promise<unknown>;onRefresh:()=>Promise<unknown>}){
 const simple=Boolean(deal?.result_only);
 const [outcome,setOutcome]=useState('');
 const needsNextAction=!simple || outcome==='FAILURE';
 const [reason,setReason]=useState('');const [next,setNext]=useState('CONTINUE_SEARCH');const [date,setDate]=useState('');
 const [busy,setBusy]=useState(false);const [error,setError]=useErrorState('');const [invalid,setInvalid]=useState(false);
 const [conflictVersion,setConflictVersion]=useState<number|null>(null);const [conflictMode,setConflictMode]=useState<boolean|null>(null);const [reviewed,setReviewed]=useState(false);
 const reasonRef=useRef<HTMLTextAreaElement>(null);
 const [discarding,setDiscarding]=useState(false);
 function requestClose(){if(busy)return;if(reason || date || outcome)setDiscarding(true);else onClose();}
 useEffect(()=>{setOutcome('');setReason('');setDate('');setNext('CONTINUE_SEARCH');setError('');setInvalid(false);setConflictVersion(null);setConflictMode(null);setReviewed(false);},[deal?.id]);
 const active=deal && ['NEGOTIATION','AGREED'].includes(deal.stage);
 const freshState=deal?.version!==conflictVersion || simple!==conflictMode;
 const reviewReady=conflictVersion===null || (freshState && reviewed);
 async function save(){
  if(!deal||busy||!active||!reviewReady)return;
  if(simple&&!outcome){setError('موفق یا ناموفق بودن قرار را انتخاب کنید.');return;}
  if(!reason.trim()){setInvalid(true);setError(simple?'توضیحات نتیجه را وارد کنید.':'دلیل عدم توافق را وارد کنید.');reasonRef.current?.focus();return;}
  if(needsNextAction&&next==='CONTINUE_SEARCH'&&(!date||!Number.isFinite(Date.parse(date))||Date.parse(date)<=Date.now())){setError('موعد آینده برای ادامه جست‌وجو تعیین کنید.');return;}
  setBusy(true);setError('');
  try{await post(csrfToken,`/crm/api/deals/${deal.id}/${simple&&outcome==='SUCCESS'?'succeed':'close'}/`,simple?{version:deal.version,result_only:true,...(outcome==='SUCCESS'?{result_notes:reason.trim()}:{closure_reason:reason.trim(),next_action:next,...(next==='CONTINUE_SEARCH'?{followup_at:date}:{})})}:{version:deal.version,result_only:false,closure_reason:reason.trim(),next_action:next,...(next==='CONTINUE_SEARCH'?{followup_at:date}:{})});await onChanged();onClose();}
  catch(e){setError(e instanceof Error?e.message:'ثبت نتیجه انجام نشد.');if(e instanceof CrmActionError&&e.isVersionConflict){setConflictVersion(deal.version);setConflictMode(simple);setReviewed(false);}}
  finally{setBusy(false);}
 }
 return <><InquiryDraftGuard dirty={Boolean(deal && (externalDirty || reason || date || outcome))} busy={busy}/><AccessibleModal open={Boolean(deal)} title={simple?"ثبت نتیجه قرار":"ثبت عدم توافق"} subtitle={deal?`${deal.property_file_title || 'فایل'} · مذاکره ${deal.id}`:undefined} onClose={requestClose} closeOnBackdrop={false}>
  <form noValidate className="space-y-4" onSubmit={e=>{e.preventDefault();void save();}}>
   {simple?<fieldset disabled={busy} className="space-y-3"><legend className="mb-2 font-semibold">نتیجه قرار</legend><div className="flex flex-wrap gap-4">{[['SUCCESS','موفق'],['FAILURE','ناموفق']].map(([value,label])=><label key={value} className="flex cursor-pointer items-center gap-2 rounded-xl border p-3"><input type="radio" name="deal_outcome" value={value} checked={outcome===value} onChange={()=>{setOutcome(value);setError('');}}/>{label}</label>)}</div><p className="text-sm text-muted-foreground">نتیجه همین قرار ثبت می‌شود؛ اطلاعات قرارداد و چاپ لازم نیست.</p></fieldset>:<p>فقط همین مذاکره ناموفق می‌شود؛ پرونده متقاضی باز می‌ماند و سوابق حفظ می‌شوند.</p>}
   <label className="block space-y-2"><span>{simple?'توضیحات نتیجه':'دلیل عدم توافق'}</span><textarea ref={reasonRef} aria-label={simple?'توضیحات نتیجه':'دلیل عدم توافق'} aria-invalid={invalid} aria-describedby={error?'deal-result-error':undefined} value={reason} onChange={e=>{setReason(e.target.value);setInvalid(false);}} maxLength={5000} rows={3} className={`${inputCls} resize-none`} disabled={busy}/></label>
   {needsNextAction?<><label className="block space-y-2"><span>اقدام بعدی</span><UnifiedSelect aria-label="اقدام بعدی" value={next} onChange={e=>setNext(e.target.value)} disabled={busy} className={inputCls}><option value="CONTINUE_SEARCH">ادامه جست‌وجو</option><option value="REQUEST_CLOSE">پیشنهاد بستن به مدیر</option></UnifiedSelect></label>
   {next==='CONTINUE_SEARCH'?<JalaliDateTimeInput name="continue_search_at" label="موعد ادامه جست‌وجو" value={date} onChange={setDate} required/>:null}</>:null}
   {error?<p id="deal-result-error" role="alert" className="text-destructive">{error}</p>:null}
   {conflictVersion!==null?<div className="space-y-2 rounded-xl border p-3"><p>اطلاعات مذاکره تغییر کرده است؛ متن شما محفوظ است. وضعیت تازه را دریافت و پیش از ثبت دوباره بازبینی کنید.</p><Btn color="light" disabled={busy} onClick={async()=>{setBusy(true);try{await onRefresh();}finally{setBusy(false);}}}>دریافت وضعیت تازه و بازبینی</Btn><p>وضعیت فعلی: {deal?.stage_label || deal?.stage} · نسخه {deal?.version}</p>{freshState&&active?<label className="flex gap-2"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>وضعیت تازه را بازبینی کردم</label>:null}</div>:null}
   {!active?<p role="status">این مذاکره اکنون قابل ثبت نتیجه نیست.</p>:null}
   <div className="flex gap-2"><Btn type="submit" disabled={busy||!active||!reviewReady}>{busy?'در حال ثبت…':'ثبت نتیجه'}</Btn><Btn color="light" disabled={busy} onClick={requestClose}>انصراف</Btn></div>
  </form>
 </AccessibleModal><AccessibleModal open={discarding} title="کنارگذاشتن نتیجه ثبت‌نشده" onClose={()=>setDiscarding(false)} closeOnBackdrop={false}><div className="space-y-4"><p>دلیل و موعد این فرم هنوز ثبت نشده‌اند؛ با کنارگذاشتن پاک می‌شوند.</p><div className="flex gap-2"><Btn color="light" onClick={()=>setDiscarding(false)}>ادامه ویرایش این فرم</Btn><Btn color="negative" onClick={()=>{setDiscarding(false);onClose();}}>کنارگذاشتن این فرم</Btn></div></div></AccessibleModal></>;
}
