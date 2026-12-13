import {useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {Btn,Field,inputCls} from './CrmUIKit';

type Candidate={id:number;name:string;agents:{id:number;name:string}[]};
export function SupplyRangeTransferModal({dealName,ranges,busy,error,onClose,onSubmit}:{dealName:string;ranges:Candidate[];busy:boolean;error?:string;onClose:()=>void;onSubmit:(range:number,agent?:number)=>Promise<void>}){
 const [rangeId,setRangeId]=useState(ranges.length===1?String(ranges[0].id):'');
 const [agentId,setAgentId]=useState('');
 const selected=ranges.find(range=>String(range.id)===rangeId);
 return <AccessibleModal open title={`تغییر رنج ${dealName}`} onClose={onClose} closeOnBackdrop={false}>
  <form className="space-y-4" onSubmit={event=>{event.preventDefault();if(selected&&!busy)void onSubmit(selected.id,agentId?Number(agentId):undefined);}}>
   {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
   {ranges.length===1?<p className="text-sm">رنج جدید: {ranges[0].name}</p>:<Field label="رنج جدید"><UnifiedSelect aria-label="رنج جدید" className={inputCls} disabled={busy} value={rangeId} onChange={event=>{setRangeId(event.target.value);setAgentId('');}}><option value="">انتخاب رنج جدید</option>{ranges.map(range=><option key={range.id} value={range.id}>{range.name}</option>)}</UnifiedSelect></Field>}
   {selected?<>
    <Field label="کارشناس رنج جدید"><UnifiedSelect aria-label="کارشناس رنج جدید" className={inputCls} disabled={busy} value={agentId} onChange={event=>setAgentId(event.target.value)}><option value="">تعیین کارشناس توسط مدیر رنج</option>{selected.agents.map(agent=><option key={agent.id} value={agent.id}>{agent.name}</option>)}</UnifiedSelect></Field>
    <p className="text-xs text-muted-foreground">اگر کارشناس انتخاب نکنید، وظیفه تعیین کارشناس به مدیر رنج جدید می‌رسد. عرضه فعال در این حالت متوقف می‌شود.</p>
   </>:null}
   <div className="flex flex-wrap gap-2"><Btn type="submit" disabled={busy||!selected}>{busy?'در حال ثبت…':'ثبت تغییر رنج'}</Btn><Btn color="light" disabled={busy} onClick={onClose}>انصراف</Btn></div>
  </form>
 </AccessibleModal>;
}
