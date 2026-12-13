import {useId,useState,type ReactNode} from 'react';
import {InquiryShareLink} from './InquiryShareLink';
import {IntroductionStatusFilter,useIntroductionStatus} from './IntroductionStatusFilter';
import type {Row} from '../types';

type Deal={dealTypeId?:number|null;dealTypeDisplay?:string;dealTypeName?:string};
export function IntroductionDealGroups<T extends Row>({rows,children,getDeal=row=>row.property_file_card,gridClassName='grid grid-cols-1 gap-4 md:grid-cols-2',label='نوع معامله در معرفی‌ها'}:{rows:T[];children:(row:T)=>ReactNode;getDeal?:(row:T)=>Deal|undefined;gridClassName?:string;label?:string}){
 const id=useId();
 const [selected,setSelected]=useState('');
 const groups=new Map<string,{label:string;rows:T[]}>();
 for(const row of rows){
  const file=getDeal(row);
  const needId=row.preference??row.preference_id_snapshot;
  const key=needId!=null?`need-${needId}`:file?.dealTypeId==null?`name-${encodeURIComponent(file?.dealTypeDisplay||file?.dealTypeName||'unknown')}`:String(file.dealTypeId);
  const dealLabel=file?.dealTypeDisplay||file?.dealTypeName||'نوع معامله نامشخص';
  const group:{label:string;rows:T[]}=groups.get(key)??{label:needId!=null?`نیاز ${Number(row.need_number??row.preference_need_number??needId).toLocaleString('fa-IR')} · ${dealLabel}`:dealLabel,rows:[]};
  group.rows.push(row);groups.set(key,group);
 }
 const deals=[...groups].map(([key,value])=>({key,...value}));
 const active=deals.find(deal=>deal.key===selected)||deals[0];
 const showTabs=deals.length>1;
 return <div className="space-y-3">
  {showTabs?<div role="tablist" aria-label={label} className="flex flex-wrap gap-2 border-b border-border pb-3" dir="rtl">
   {deals.map((deal,index)=><button key={deal.key} type="button" role="tab" id={`${id}-${deal.key}`} aria-controls={`${id}-results`} aria-selected={deal.key===active?.key} tabIndex={deal.key===active?.key?0:-1} onClick={()=>setSelected(deal.key)} onKeyDown={event=>{
    const next=event.key==='ArrowLeft'?(index+1)%deals.length:event.key==='ArrowRight'?(index-1+deals.length)%deals.length:event.key==='Home'?0:event.key==='End'?deals.length-1:null;
    if(next===null)return;
    event.preventDefault();setSelected(deals[next].key);document.getElementById(`${id}-${deals[next].key}`)?.focus();
   }} className={`rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${deal.key===active?.key?'border-primary bg-primary text-primary-foreground':'border-border text-muted-foreground hover:bg-muted'}`}>{deal.label} ({deal.rows.length.toLocaleString('fa-IR')})</button>)}
  </div>:null}
  <div role={showTabs?'tabpanel':undefined} id={`${id}-results`} aria-labelledby={showTabs?`${id}-${active?.key}`:undefined} className={gridClassName}>
   {(active?.rows||[]).map(children)}
  </div>
 </div>;
}

// The saved need, rather than its deal type, is the boundary for all related UI.
export function IntroductionNeedGroups({inquiryId,preferences=[],rows,csrfToken,children}:{inquiryId:number;preferences?:Row[];rows:Row[];csrfToken:string;children:(scope:{rows:Row[];filteredRows:Row[];filter:ReactNode;preferenceId:number|null})=>ReactNode}){
 const id=useId();
 const [selection,setSelection]=useState<{inquiryId:number;key:string}|null>(null);
 const needs=preferences.filter(need=>need.id!=null).map((need,index)=>({key:String(need.id),id:Number(need.id),label:`نیاز ${Number(need.need_number??index+1).toLocaleString('fa-IR')} · ${need.deal_type_name||'نوع معامله'}`}));
 // Historical introductions without saved needs remain viewable, but cannot create an unscoped link.
 const groups=needs.length?needs:[...new Map(rows.map(row=>{const file=row.property_file_card;const key=String(row.preference??row.preference_id_snapshot??`deal-${file?.dealTypeId??file?.dealTypeDisplay??'unknown'}`);return [key,{key,id:null,label:file?.dealTypeDisplay||file?.dealTypeName||'معرفی‌های قبلی'}];})).values()];
 const active=groups.find(need=>selection?.inquiryId===inquiryId&&need.key===selection.key)||groups[0];
 const scoped=active?rows.filter(row=>String(row.preference??row.preference_id_snapshot??`deal-${row.property_file_card?.dealTypeId??row.property_file_card?.dealTypeDisplay??'unknown'}`)===active.key):[];
 return <div className="space-y-4">
  {groups.length>1?<div role="tablist" aria-label="نیازهای معرفی‌شده" className="flex flex-wrap gap-2 border-b border-border pb-3" dir="rtl">{groups.map((need,index)=><button type="button" role="tab" key={need.key} id={`${id}-${need.key}`} aria-controls={`${id}-panel`} aria-selected={need.key===active?.key} tabIndex={need.key===active?.key?0:-1} className={`rounded-xl border px-3 py-2 text-sm ${need.key===active?.key?'border-primary bg-primary text-primary-foreground':'border-border text-muted-foreground'}`} onClick={()=>setSelection({inquiryId,key:need.key})} onKeyDown={event=>{const next=event.key==='ArrowLeft'?(index+1)%groups.length:event.key==='ArrowRight'?(index-1+groups.length)%groups.length:event.key==='Home'?0:event.key==='End'?groups.length-1:null;if(next===null)return;event.preventDefault();setSelection({inquiryId,key:groups[next].key});document.getElementById(`${id}-${groups[next].key}`)?.focus();}}>{need.label}</button>)}</div>:active?<h3 className="font-bold">{active.label}</h3>:null}
  <div id={`${id}-panel`} role={groups.length>1?'tabpanel':undefined} aria-labelledby={groups.length>1?`${id}-${active?.key}`:undefined}>
   <NeedContent key={`${inquiryId}-${active?.key??'empty'}`} inquiryId={inquiryId} preferenceId={active?.id??null} rows={scoped} csrfToken={csrfToken}>{children}</NeedContent>
  </div>
 </div>;
}
function NeedContent({inquiryId,preferenceId,rows,csrfToken,children}:{inquiryId:number;preferenceId:number|null;rows:Row[];csrfToken:string;children:(scope:{rows:Row[];filteredRows:Row[];filter:ReactNode;preferenceId:number|null})=>ReactNode}){
 const filter=useIntroductionStatus(rows,`${inquiryId}-${preferenceId}`);
 return <div className="space-y-4">{preferenceId!=null?<InquiryShareLink inquiryId={inquiryId} preferenceId={preferenceId} csrfToken={csrfToken}/>:null}{children({rows,filteredRows:filter.rows,filter:<IntroductionStatusFilter {...filter}/>,preferenceId})}</div>;
}
