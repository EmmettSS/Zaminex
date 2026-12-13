import { useErrorState } from '../../../shared/lib/useErrorState';
import {useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn,Field,inputCls} from './CrmUIKit';
import {post} from '../lib/crmApi';
import {toast} from '../../../shared/lib/utils';
import type {PropertyCaseRecord} from '../lib/supplyDomain';

export function ClosePropertyCaseAction({record,csrfToken,onChanged}:{record:PropertyCaseRecord;csrfToken:string;onChanged:()=>void}){
 const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[error,setError]=useErrorState(''),[busy,setBusy]=useState(false);
 if(record.can_close!==true||record.status!=='ACTIVE')return null;
 return <><Btn color="light" onClick={()=>{setReason('');setError('');setOpen(true);}}>بستن پرونده</Btn>
 <AccessibleModal open={open} title="بستن و غیرفعال‌کردن پرونده" onClose={()=>{if(!busy)setOpen(false);}} maxWidthClass="max-w-lg">
 <form className="space-y-4" onSubmit={async event=>{
  event.preventDefault();if(busy)return;
  if(!reason.trim()){setError('دلیل بستن پرونده را بنویسید.');return;}
  setBusy(true);setError('');
  try{await post(csrfToken,`/crm/api/property-cases/${record.id}/change_case_status/`,{status:'CLOSED',reason:reason.trim(),version:record.version});setOpen(false);toast({type:'success',message:'پرونده بسته و از چرخه رسیدگی خارج شد.'});onChanged();}
  catch(err){setError(err instanceof Error?err.message:'بستن پرونده انجام نشد.');}
  finally{setBusy(false);}
 }}>
 <p className="text-sm text-muted-foreground">پرونده غیرفعال و از بررسی رنج خارج می‌شود؛ وظایف و پیگیری‌های باز آن متوقف می‌شوند. سابقه پرونده حفظ می‌شود.</p>
 {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
 <Field label="دلیل بستن پرونده"><textarea className={inputCls} value={reason} onChange={event=>setReason(event.target.value)} disabled={busy}/></Field>
 <div className="flex gap-2"><Btn type="submit" disabled={busy}>{busy?'در حال بستن…':'بستن و غیرفعال‌کردن'}</Btn><Btn type="button" color="light" disabled={busy} onClick={()=>setOpen(false)}>انصراف</Btn></div>
 </form></AccessibleModal></>;
}
