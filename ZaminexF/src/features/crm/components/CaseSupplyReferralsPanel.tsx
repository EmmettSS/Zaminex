import {Badge} from '../../../shared/components/ui/Badge';
import {Plus} from 'lucide-react';
import {SupplyRangeTransferModal} from './SupplyRangeTransferModal';
import {PropertyDetailModal} from '../../properties/components/PropertyDetailModal';
import type {Role} from '../../../shared/lib/types';
import {AccessibleModal} from './AccessibleModal';
import {InlineSupplyEditor} from './InlineSupplyEditor';
import {buildAppPath} from '../../../shared/lib/appRouting';
import {useEffect,useRef,useState} from 'react';
import {usePermissions} from '../../../shared/lib/permissions';
import {useErrorState} from '../../../shared/lib/useErrorState';
import {toast} from '../../../shared/lib/utils';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {Btn,Card,Field,inputCls} from './CrmUIKit';
import {useLoad} from '../lib/useCrmLoad';
import {post} from '../lib/crmApi';
import {emitSupplyCountersRefresh} from '../lib/supplyDomain';
import type {CrmNavigate} from '../types';

type Option={id:number;name:string};
type Range=Option&{agents:Option[]};
type DealType=Option&{ranges:Range[];self_service?:boolean};
type Route={has_supply_data?:boolean;listing_title?:string|null;criteria_active?:boolean;transfer_ranges?:Range[];listing_status?:string;listing_version?:number;can_pause_supply?:boolean;sales_range?:number|null;assignment_manager_name?:string|null;state?:string;id:number;listing:number;deal_type_name:string;assigned_to:number|null;assigned_to_name:string|null;sales_range_name:string|null;version:number;state_label:string;can_edit_supply?:boolean;can_choose_range:boolean;can_assign_agent:boolean;ranges:Option[];agents:Option[]};
type Payload={completion_range_id?:number|null;property?:{id:number;title:string;image_url:string|null;can_view_property?:boolean};routes:Route[];available:DealType[];message:string};

export function CaseSupplyReferralsPanel({caseId,listingId,title,hidePropertySummary=false,autoOpenSupply=true,completionRangeId:confirmedRangeId,csrfToken,onChanged,navigate,role='consultant',currentUserId}:{role?:Role;currentUserId?:string|number|null;caseId?:number;listingId?:number;title?:string;hidePropertySummary?:boolean;autoOpenSupply?:boolean;completionRangeId?:number|null;csrfToken:string;onChanged:()=>void;navigate?:CrmNavigate}){
 const {can}=usePermissions();
 const listingOnly=listingId!==undefined;
 const url=listingOnly?`/crm/api/property-files/${listingId}/referral/`:`/crm/api/property-cases/${caseId}/supply-referrals/`;
 const {data,error,loading,reload}=useLoad([url],csrfToken);
 const payload:Payload|undefined=listingOnly?(Array.isArray(data[url])?{routes:(data[url] as Route[]).filter(route=>Number(route.listing)===listingId&&route.criteria_active!==false),available:[],message:''}:undefined):data[url] as Payload|undefined;
 const completionRangeId=confirmedRangeId??payload?.completion_range_id;
 const [choices,setChoices]=useState<Record<string,string>>({});
 const [transferring,setTransferring]=useState<number|null>(null);
 const [adding,setAdding]=useState(false);
 const [editingSupply,setEditingSupply]=useState<number|null>(null);
 const autoOpenedSupply=useRef<number|null>(null);
 useEffect(()=>{
  if(!autoOpenSupply)return;
  const requested=Number(new URLSearchParams(window.location.search).get('listing'));
  const route=payload?.routes.find(item=>item.listing===requested);
  if(route && autoOpenedSupply.current!==requested && can('listing.view') && can('listing.edit') && route.can_edit_supply){autoOpenedSupply.current=requested;setEditingSupply(route.id);}
 },[payload,can,autoOpenSupply]);
 const [busy,setBusy]=useState(false);
 const inFlight=useRef(false);
 const [failure,setFailure]=useErrorState('');
 
 const canAssign=can('property_file.assign');
 const available=!listingOnly&&can('listing.create')?(payload?.available||[]).filter(deal=>deal.self_service===true?can('case.appraise')&&can('property.view')&&can('listing.edit'):canAssign):[];
 function choose(key:string,value:string){setChoices(current=>({...current,[key]:value}));}
 async function submit(target:string,body:Record<string,unknown>,success:string){
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setFailure('');
  try{
   const saved=await post(csrfToken,target,body);
   const created=!listingOnly&&target===url&&typeof body.deal_type==='number';
   setChoices({});setTransferring(null);setAdding(false);
   if(created){
    if(can('listing.view')&&can('listing.edit')&&saved?.can_edit_supply===true&&Number.isSafeInteger(Number(saved.id))&&Number(saved.id)>0){
     setEditingSupply(Number(saved.id));
    }
   }
   toast({type: 'success', message: success});await reload();
   if(created)emitSupplyCountersRefresh();else onChanged();
  }catch(e){setFailure(e instanceof Error?e.message:'ثبت ارجاع انجام نشد.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 const openedCompletion=useRef<number|null>(null);
 useEffect(()=>{
  if(!autoOpenSupply||completionRangeId==null||loading||!payload||error)return;
  const existing=payload.routes.find(route=>route.sales_range===completionRangeId&&!route.has_supply_data&&route.can_edit_supply);
  if(existing&&can('listing.view')&&can('listing.edit')&&openedCompletion.current!==existing.id){openedCompletion.current=existing.id;setEditingSupply(existing.id);}
 },[completionRangeId,payload,loading,error,can,autoOpenSupply]);
 function agentField(options:Option[],key:string,label:string,value?:string){
  return <div className="w-full min-w-0"><Field label={label}><UnifiedSelect aria-label={label} className={inputCls} value={value??choices[key]??(options.length===1?String(options[0].id):'')} disabled={busy} onChange={e=>choose(key,e.target.value)}><option value="">انتخاب کارشناس</option>{options.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</UnifiedSelect></Field></div>;
 }
 return <section aria-label={title||(listingOnly?"مدیریت فایل عرضه":"ارجاع عرضه بر اساس نوع معامله")} className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">{title||(listingOnly?"مدیریت فایل عرضه":"عرضه‌ها به تفکیک نوع معامله")}</h2><p className="mt-1 text-sm text-muted-foreground">{listingOnly?"اطلاعات، رنج و کارشناس همین فایل را مدیریت کنید.":"مسئول هر عرضه را در کارت همان نوع معامله ببینید یا تغییر دهید."}</p></div><Btn color="light" disabled={busy||loading} onClick={()=>void reload()}>تازه‌سازی ارجاع‌ها</Btn></div>
  {failure?<p role="alert" className="text-sm text-destructive">{failure}</p>:null}
  
  {error?<div role="alert"><p>{error}</p><Btn color="light" onClick={()=>void reload()}>تلاش دوباره</Btn></div>:loading?<p role="status">در حال دریافت ارجاع‌ها…</p>:!payload?<p role="alert">اطلاعات ارجاع‌ها دریافت نشد.</p>:<>
   {payload.property&&!hidePropertySummary?<ReferralPropertySummary key={payload.property.id} property={payload.property} csrfToken={csrfToken} navigate={navigate} role={role} currentUserId={currentUserId}/>:null}
   {payload.message?<p className="text-sm text-muted-foreground">{payload.message}</p>:null}
   {payload.routes.map(route=>{
    const canEdit=canAssign&&route.can_assign_agent;
    const otherRanges=route.transfer_ranges||[];
    const agent=choices[`${route.id}-agent`]??(route.assigned_to?(route.agents.some(option=>option.id===route.assigned_to)?String(route.assigned_to):''):route.agents.length===1?String(route.agents[0].id):'');
    return <Card key={`route-${route.id}`} className="@container">
     <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
      <div className="min-w-0 flex-1"><h3 className="font-bold">{route.deal_type_name}</h3>{route.listing_title?<p className="mt-1 break-words text-sm text-muted-foreground">{route.listing_title}</p>:null}</div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
      {can('listing.view')&&can('listing.edit')&&route.can_edit_supply?<Btn ariaExpanded={editingSupply===route.id} onClick={()=>setEditingSupply(current=>current===route.id?null:route.id)}>{route.has_supply_data?'ویرایش':'ثبت'} {route.deal_type_name}</Btn>:null}
      {can('listing.view')&&route.listing?<a href={buildAppPath('property-file-detail',route.listing)} onClick={event=>{if(navigate&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&event.button===0){event.preventDefault();navigate('property-file-detail',route.listing);}}} className="inline-flex shrink-0 items-center justify-center rounded-xl border border-border bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">مشاهده فایل</a>:null}
      </div>
     </div>
     {!canEdit?<p className="mt-2 text-sm">کارشناس مسئول: {route.assigned_to_name||'تعیین نشده'}</p>:null}
     {route.state==='AWAITING_AGENT'?<p className="mt-2 text-sm text-muted-foreground">{route.assignment_manager_name?`در انتظار تعیین کارشناس توسط مدیر رنج: ${route.assignment_manager_name}`:'در انتظار تعیین مدیر رنج دارای مجوز برای ارجاع'}</p>:null}
     <div className="mt-4 grid grid-cols-1 items-start gap-4 @3xl:grid-cols-2">
      <div className="min-w-0">
       <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">رنج</span>
        <Badge variant={route.sales_range_name ? 'purple' : 'muted'} label={route.sales_range_name||'تعیین نشده'}/>

      {canAssign&&route.can_choose_range&&otherRanges.length?<Btn size="comfortable" color="danger" onClick={()=>{setFailure('');setTransferring(route.id);}}>تغییر رنج</Btn>:null}
      {can('listing.status')&&route.can_pause_supply?<Btn size="comfortable" color="warning" disabled={busy} onClick={()=>void submit(`/crm/api/property-files/${route.listing}/pause-supply/`,{version:route.listing_version},'عرضه متوقف شد.')}>توقف عرضه</Btn>:null}
      {route.listing_status==='PAUSED'?<span className="text-xs text-muted-foreground">عرضه متوقف است</span>:null}
       </div>
      </div>
     {canEdit?<div className="min-w-0 space-y-2">
      <div className="flex items-end gap-2 [&>button]:shrink-0">
       {agentField(route.agents,`${route.id}-agent`,`کارشناس ${route.deal_type_name}`,agent)}
       <Btn size="comfortable" disabled={busy||!agent||!route.agents.some(option=>String(option.id)===agent)||String(route.assigned_to||'')===agent} onClick={()=>void submit(`/crm/api/property-files/${route.listing}/referral/`,{version:route.version,subject_type:'listing',assigned_to:Number(agent)},`ارجاع ${route.deal_type_name} ثبت شد.`)}>{route.assigned_to?'ویرایش':'ارجاع'}</Btn>
      </div>
      {!route.agents.length?<p className="text-sm text-muted-foreground">کارشناس فعالی برای این ارجاع در دسترس نیست.</p>:null}
     </div>:null}
     </div>
     {transferring===route.id&&canAssign&&route.can_choose_range&&otherRanges.length?<SupplyRangeTransferModal dealName={route.deal_type_name} ranges={otherRanges} busy={busy} error={failure} onClose={()=>{if(!busy)setTransferring(null);}} onSubmit={(range,assignee)=>submit(`/crm/api/property-files/${route.listing}/referral/`,{version:route.version,subject_type:'listing',sales_range:range,...(assignee?{assigned_to:assignee}:{})},assignee?'رنج و کارشناس عرضه تغییر کرد.':'رنج عرضه تغییر کرد؛ تعیین کارشناس به مدیر رنج سپرده شد.')}/>:null}
     {canAssign&&route.can_choose_range&&!route.can_assign_agent&&route.ranges.length===1?<Btn className="mt-3" disabled={busy} onClick={()=>void submit(`/crm/api/property-files/${route.listing}/referral/`,{version:route.version,subject_type:'listing',sales_range:route.ranges[0].id},'رنج عرضه تعیین شد؛ اکنون مسئول را انتخاب کنید.')}>آماده‌سازی ارجاع {route.deal_type_name}</Btn>:null}
     {editingSupply===route.id&&can('listing.view')&&can('listing.edit')&&route.can_edit_supply?<AccessibleModal open title={`${route.has_supply_data?'ویرایش':'ثبت'} ${route.deal_type_name}`} onClose={()=>setEditingSupply(null)} closeOnBackdrop={false} maxWidthClass="max-w-2xl"><InlineSupplyEditor key={route.listing} listingId={route.listing} dealName={route.deal_type_name} csrfToken={csrfToken} onSaved={()=>{setEditingSupply(null);toast({type: 'success', message: 'اطلاعات عرضه ثبت شد.'});void reload();onChanged();}}/></AccessibleModal>:null}
    </Card>;
   })}
   {available.length?<>
    <Btn color="success" onClick={()=>{setFailure('');setAdding(true);}}><Plus size="1rem" aria-hidden="true"/>افزودن نوع معامله عرضه</Btn>
    {adding?<AccessibleModal open title="افزودن نوع معامله عرضه" onClose={()=>{if(!busy)setAdding(false);}} maxWidthClass="max-w-2xl">
    {failure?<p role="alert" className="mb-3 text-sm text-destructive">{failure}</p>:null}
    {available.map(deal=>{
    const rangeKey=`new-${deal.id}-range`, agentKey=`new-${deal.id}-agent`;
    const range=deal.ranges.length===1?deal.ranges[0]:deal.ranges.find(r=>String(r.id)===choices[rangeKey]);
    const agent=choices[agentKey]??(range?.agents.length===1?String(range.agents[0].id):'');
    const body={deal_type:deal.id,sales_range:range?.id};
    return <Card key={`new-${deal.id}`}>
     <h3 className="font-bold">{deal.name}</h3>
     <p className="mt-1 text-sm text-muted-foreground">برای این نوع معامله هنوز عرضه‌ای ساخته نشده است.</p>
     <div className="mt-3 space-y-3">
      {deal.ranges.length>1?<Field label={`رنج ${deal.name}`}><UnifiedSelect aria-label={`رنج ${deal.name}`} className={inputCls} disabled={busy} value={choices[rangeKey]||''} onChange={e=>{setChoices(c=>({...c,[rangeKey]:e.target.value,[agentKey]:''}));}}><option value="">انتخاب رنج</option>{deal.ranges.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</UnifiedSelect></Field>:null}
      {deal.ranges.length===1?<p className="text-sm text-muted-foreground">رنج مسئول: {range?.name}</p>:null}
      {deal.self_service?<>
       <p className="text-sm text-muted-foreground">با انتخاب شما یک پیش‌نویس به مسئولیت خودتان ساخته می‌شود؛ سپس قیمت و شرایط را ثبت کنید.</p>
       <Btn disabled={busy||!range} onClick={()=>void submit(url,{...body,create_for_self:true},`پیش‌نویس ${deal.name} ساخته شد؛ قیمت و شرایط را ثبت کنید.`)}>ایجاد عرضه {deal.name}</Btn>
      </>:<>
      {range&&!range.agents.length?<p className="text-sm text-muted-foreground">این رنج کارشناس فعال ندارد؛ ایجاد عرضه بدون ارجاع امکان‌پذیر است.</p>:null}
      <div className="flex items-end gap-2">
       {range?agentField(range.agents,agentKey,`کارشناس ${deal.name}`):null}
       <Btn disabled={busy||!range||!agent} onClick={()=>void submit(url,{...body,assigned_to:Number(agent)},`ارجاع ${deal.name} ثبت شد.`)}>ارجاع</Btn>
      </div>
      <div>
       <Btn color="light" disabled={busy||!range} onClick={()=>void submit(url,body,`عرضه ${deal.name} ساخته و برای تعیین کارشناس به مدیر رنج سپرده شد.`)}>ارجاع {deal.name} به مدیر رنج</Btn>
      </div>
      <p className="text-xs text-muted-foreground">عرضه به‌صورت پیش‌نویس ساخته می‌شود. برای مدیریت آن نیازی به ارجاع به خودتان نیست.</p>
      </>}
     </div>
    </Card>;
   })}
    </AccessibleModal>:null}
   </>:null}
   {!payload.routes.length&&!available.length&&!payload.message?<p className="text-sm text-muted-foreground">{listingOnly?"ارجاع قابل مدیریتی برای این فایل در محدودهٔ شما وجود ندارد.":"عرضه یا نوع معاملهٔ قابل مدیریتی در محدودهٔ شما وجود ندارد."}</p>:null}
  </>}
 </section>;
}

function ReferralPropertySummary({property,csrfToken,navigate,role,currentUserId}:{csrfToken:string;navigate?:CrmNavigate;role:Role;currentUserId?:string|number|null;property:{id:number;title:string;image_url:string|null;can_view_property?:boolean}}){
 const [failed,setFailed]=useState(false);
 const [open,setOpen]=useState(false);
 const {can}=usePermissions();
 const canView=can('property.view')&&property.can_view_property===true;
 return <div className="flex items-center gap-3 rounded-xl border border-border p-3">
  {property.image_url&&!failed?<img src={property.image_url} alt={`تصویر ${property.title}`} onError={()=>setFailed(true)} className="h-20 w-28 shrink-0 rounded-lg object-cover"/>:<div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs text-muted-foreground">بدون تصویر</div>}
  <div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">ملک مربوط به عرضه‌ها</p><p className="mt-1 font-semibold">{property.title}</p></div>
  {canView?<Btn color="light" onClick={()=>setOpen(true)}>جزئیات ملک</Btn>:null}
  {open&&canView?<PropertyDetailModal nested propertyId={property.id} csrfToken={csrfToken} role={role} currentUserId={currentUserId} onClose={()=>setOpen(false)} navigate={navigate||((page,id)=>window.location.assign(buildAppPath(page,id)))}/>:null}
 </div>;
}
