import {useState} from 'react';
import type {Row} from '../types';
type Filter='all'|'interested'|'pending'|'rejected'|'cancelled';
const labels:Record<Filter,string>={all:'همه',interested:'علاقه‌مندها',pending:'در انتظار',rejected:'عدم علاقه',cancelled:'لغوشده'};
export function introductionGroup(row:Row):Filter{return row.customer_interest==='INTERESTED'?'interested':row.customer_interest==='NOT_INTERESTED'?'rejected':'pending';}
export function showIntroductionViewing(intro:Row,viewing:Row){return !(intro.customer_interest==='NOT_INTERESTED' && viewing.result==='CANCELLED');}
export function useIntroductionStatus(rows:Row[],scope:string,kind:"introduction"|"viewing"="introduction"){
 const [selection,setSelection]=useState<{scope:string;key:Filter}|null>(null);
 const group=(row:Row):Filter=>kind==='introduction'?introductionGroup(row):row.result==='CANCELLED'?'cancelled':!row.completed_at?'pending':row.result==='INTERESTED'?'interested':row.result==='NOT_INTERESTED'?'rejected':'pending';
 const counts={all:rows.length,interested:0,pending:0,rejected:0,cancelled:0};for(const row of rows)counts[group(row)]++;
 const preferred:Filter=kind==='introduction'?'all':counts.interested?'interested':counts.pending?'pending':counts.rejected?'rejected':counts.cancelled?'cancelled':'all';
 const selected=selection?.scope===scope && (selection.key==='all' || counts[selection.key]>0)?selection.key:preferred;
 return {selected,counts,onChange:(key:Filter)=>setSelection({scope,key}),rows:selected==='all'?rows:rows.filter(row=>group(row)===selected)};
}
export function IntroductionStatusFilter({selected,counts,onChange,kind="introduction"}:{selected:Filter;counts:Record<Filter,number>;onChange:(key:Filter)=>void;kind?:"introduction"|"viewing"}){
 const names=kind==="viewing"?{...labels,interested:"مورد پسند",pending:"در انتظار بازدید",rejected:"بدون تمایل"}:labels;
 return <div role="group" aria-label={kind==="viewing"?"فیلتر وضعیت بازدیدها":"فیلتر وضعیت معرفی‌ها"} className="flex flex-wrap gap-2">{(['all','interested','pending','rejected','cancelled'] as Filter[]).filter(key=>key==='all'||counts[key]>0).map(key=><button key={key} type="button" aria-pressed={selected===key} onClick={()=>onChange(key)} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected===key?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>{names[key]}<span className="rounded-full bg-secondary/30 px-1.5 tabular-nums">{counts[key].toLocaleString('fa-IR')}</span></button>)}</div>;
}
