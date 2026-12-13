import {StartNegotiationAction} from './StartNegotiationAction';
import { useErrorState } from "../../../shared/lib/useErrorState";
import {ActionError} from "./ActionError";
import {useState} from "react";
import {AccessibleModal} from "./AccessibleModal";
import {Btn,Field,inputCls} from "./CrmUIKit";
import {JalaliDateTimeInput} from "../../../shared/components/ui/JalaliDateTimeInput";
import {usePermissions} from "../../../shared/lib/permissions";
import {post} from "../lib/crmApi";
import type {Row} from "../types";

export function ViewingActions({viewing,csrfToken,onChanged,onNegotiation,existingDeal=false,resultActions=false}:{viewing:Row;csrfToken:string;onChanged:(action?:string)=>Promise<unknown>;onNegotiation?:(dealId?:string|number)=>void;existingDeal?:boolean;resultActions?:boolean}) {
 const {can}=usePermissions();
 const [mode,setMode]=useState("");const [date,setDate]=useState("");const [reason,setReason]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useErrorState("");
 if(viewing.result==="CANCELLED")return <p className="text-xs text-muted-foreground">لغوشده{viewing.cancellation_reason?`: ${viewing.cancellation_reason}`:""}</p>;
 const pending=!viewing.completed_at;
 const canEdit=pending && can("viewing.manage");
 const canNegotiate=Boolean(onNegotiation) && Boolean(viewing.completed_at) && viewing.result==="INTERESTED" && can("deal.manage");
 if(!canEdit && !canNegotiate)return null;
 async function save(){
  if(busy)return;
  setBusy(true);setError("");
  try{
   await post(csrfToken,`/crm/api/viewings/${viewing.id}/${mode==="INTERESTED" || mode==="NOT_INTERESTED"?"complete":mode}/`,{version:viewing.version,...(mode==="INTERESTED" || mode==="NOT_INTERESTED"?{result:mode,notes:reason}:{reason,...(mode==="reschedule"?{scheduled_at:date}:{})})});
   await onChanged(mode);setMode("");
  }
  catch(e){setError(e instanceof Error?e.message:"ثبت انجام نشد.");}finally{setBusy(false);}
 }
 return <div className="mt-2 grid grid-cols-2 gap-2">
  {canEdit?<><Btn size="compact" color="info" disabled={busy} onClick={()=>{setMode("reschedule");setDate(viewing.scheduled_at);setReason("");setError("");}}>تغییر زمان بازدید</Btn>
  <Btn size="compact" color="negative" disabled={busy} onClick={()=>{setMode("cancel");setReason("");setError("");}}>لغو بازدید</Btn>
  {onNegotiation || resultActions?<><Btn size="compact" color="success" disabled={busy} onClick={()=>{setMode("INTERESTED");setReason("");setError("");}}>مورد پسند</Btn><Btn size="compact" color="negative" disabled={busy} onClick={()=>{setMode("NOT_INTERESTED");setReason("");setError("");}}>بدون تمایل</Btn></>:null}</>:null}
  {canNegotiate?(existingDeal?<Btn size="compact" disabled={busy} onClick={()=>onNegotiation?.()}>مشاهده مذاکره</Btn>:<StartNegotiationAction basis={{viewing:Number(viewing.id)}} csrfToken={csrfToken} disabled={busy} onChanged={async deal=>{await onChanged('negotiate');onNegotiation?.(deal.id);}}/>):null}
  <AccessibleModal open={Boolean(mode)} title={mode==="cancel"?"لغو بازدید":mode==="reschedule"?"تغییر زمان بازدید":mode==="negotiate"?"شروع مذاکره":"ثبت نتیجه بازدید"} closeOnBackdrop={false} onClose={()=>{if(!busy)setMode("");}} maxWidthClass="max-w-xl">
   <div className="space-y-3">
    {mode==="reschedule"?<JalaliDateTimeInput name={`viewing_${viewing.id}`} label="زمان جدید بازدید" value={date} onChange={setDate} required/>:<p className="text-base">{mode==="cancel"?"این بازدید و کار مرتبط آن لغو می‌شوند؛ سابقه حفظ می‌شود.":mode==="negotiate"?"مذاکره برای همین فایل و بازدید شروع می‌شود.":mode==="INTERESTED"?"ملک مورد پسند متقاضی است؛ زمان بازدید به همین لحظه ثبت نتیجه تغییر می‌کند و سپس می‌توانید مذاکره را شروع کنید.":"نتیجه بازدید بدون تمایل متقاضی ثبت می‌شود؛ زمان بازدید به همین لحظه ثبت نتیجه تغییر می‌کند."}</p>}
    {mode!=="negotiate"?<Field label={mode==="cancel" || mode==="reschedule"?"دلیل (اختیاری)":"یادداشت نتیجه (اختیاری)"}><textarea className={inputCls} value={reason} onChange={e=>setReason(e.target.value)}/></Field>:null}
    <ActionError message={error}/>
    <div className="flex gap-2"><Btn size="comfortable" color={mode==="cancel" || mode==="NOT_INTERESTED"?"negative":"primary"} disabled={busy || (mode==="reschedule"&&!date)} onClick={()=>void save()}>{busy?"در حال ثبت…":mode==="cancel"?"تأیید لغو بازدید":mode==="reschedule"?"ثبت زمان جدید":mode==="negotiate"?"تأیید شروع مذاکره":"ثبت نتیجه بازدید"}</Btn><Btn size="comfortable" color="light" disabled={busy} onClick={()=>setMode("")}>انصراف</Btn></div>
   </div>
  </AccessibleModal>
 </div>;
}
