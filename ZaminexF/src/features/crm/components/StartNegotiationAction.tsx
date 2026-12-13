import { toast } from '../../../shared/lib/utils';
import {useState} from 'react';
import {useErrorState} from '../../../shared/lib/useErrorState';
import {usePermissions} from '../../../shared/lib/permissions';
import {JalaliDateTimeInput} from '../../../shared/components/ui/JalaliDateTimeInput';
import {AccessibleModal} from './AccessibleModal';
import {ActionError} from './ActionError';
import {Btn} from './CrmUIKit';
import {post} from '../lib/crmApi';
import type {Row} from '../types';

export function StartNegotiationAction({basis,csrfToken,onChanged,disabled=false,label='شروع مذاکره'}:{basis:Row;csrfToken:string;onChanged:(deal:Row)=>Promise<unknown>;disabled?:boolean;label?:string}) {
 const {can}=usePermissions();
 const [open,setOpen]=useState(false);const [start,setStart]=useState('');const [end,setEnd]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useErrorState('');
 const valid=Number.isFinite(Date.parse(start)) && Number.isFinite(Date.parse(end)) && Date.parse(start)>Date.now() && Date.parse(end)>Date.parse(start);
 function changeStart(value:string){setStart(value);const instant=Date.parse(value);if(Number.isFinite(instant) && (!end || !Number.isFinite(Date.parse(end)) || Date.parse(end)<=instant))setEnd(new Date(instant+3600000).toISOString());}
 async function save(){
  if(busy || !valid || disabled || !can('deal.manage'))return;
  setBusy(true);setError('');
  try{
   const deal=await post(csrfToken,'/crm/api/deals/',{...basis,meeting_at:start,meeting_ends_at:end});
   setOpen(false);toast({type: 'success', message: 'مذاکره و زمان جلسه ثبت شد.'});
   try{await onChanged(deal);}catch{toast({type: 'error', message: 'مذاکره و زمان جلسه ثبت شد؛ برای دیدن اطلاعات تازه، صفحه را تازه کنید.'});}
  }catch(e){setError(e instanceof Error?e.message:'شروع مذاکره انجام نشد.');}finally{setBusy(false);}
 }
 if(!can('deal.manage'))return null;
 return <div className="space-y-2">
  <Btn disabled={disabled || busy} onClick={()=>{setStart('');setEnd('');setError('');setOpen(true);}}>{label}</Btn>
  
  <AccessibleModal open={open} title="شروع مذاکره" closeOnBackdrop={false} onClose={()=>{if(!busy)setOpen(false);}} maxWidthClass="max-w-xl">
   <div className="space-y-4"><p className="text-sm leading-7">زمان جلسه را مشخص کنید تا همراه با شروع مذاکره ثبت شود.</p>
    <fieldset disabled={busy} className="space-y-4"><JalaliDateTimeInput name="negotiation_start" label="شروع جلسه" value={start} onChange={changeStart} required/>
    <JalaliDateTimeInput name="negotiation_end" label="پایان جلسه" value={end} onChange={setEnd} required/></fieldset>
    {start && end && !valid?<p className="text-sm text-destructive" role="alert">شروع جلسه باید در آینده و پایان آن بعد از شروع باشد.</p>:null}
    <ActionError message={error}/><div className="flex gap-2"><Btn disabled={busy || !valid || disabled} onClick={()=>void save()}>{busy?'در حال ثبت…':'تأیید شروع مذاکره'}</Btn><Btn color="light" disabled={busy} onClick={()=>setOpen(false)}>انصراف</Btn></div>
   </div>
  </AccessibleModal>
 </div>;
}
