import {useEffect,useRef,useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn,Field,inputCls} from './CrmUIKit';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {post} from '../lib/crmApi';
import {deriveInquiryStep, type InquiryRecord} from '../lib/commercialDomain';

type Scope={id:number;name:string;mode:'self'|'manager'|'company'|'waiting';agents:{id:number;name:string}[]};
export type SavedRoutingRoute={route_id?:number;version?:number;responsibility_version?:number|null;deal_type_name?:string;district_name?:string;group?:number;assigned_to?:number|null;preference:number;deal_type:number;district:number|null;selected_range?:number|null;ranges:Scope[]};
type Route=SavedRoutingRoute;
export type RoutingAdapter={request:number;readOnly:boolean;load:(signal:AbortSignal)=>Promise<Route[]>;save:(rows:Route[],choices:Record<string,{scope:string;agent:string}>)=>Promise<void>};
type Choice={scope:string;agent:string};
const key=(row:Route)=>`${row.preference}:${row.district??''}`;
const choiceFor=(scope?:Scope):Choice=>({scope:scope?String(scope.id):'',agent:scope&&scope.mode!=='self'&&scope.agents.length===1?String(scope.agents[0].id):''});

export function useSavedNeedsRouting(csrfToken:string,record:InquiryRecord|null,enabled:boolean,dealNames:Map<number,string>,districtNames:Map<number,string>,onChanged:()=>unknown,onEditNeeds?:()=>void,adapter?:RoutingAdapter){
 const [routes,setRoutes]=useState<Route[]|null>(null);
 const [choices,setChoices]=useState<Record<string,Choice>>({});
 const [splitRows,setSplitRows]=useState<Set<string>>(new Set());
 const [phase,setPhase]=useState<'ranges'|'agents'>('ranges');
 const [busy,setBusy]=useState(false);
 const [reading,setReading]=useState(false);
 const [error,setError]=useState('');
 const target=useRef<{id:number;version:number}|null>(null);
 const current=useRef(0);
 const inspection=useRef<AbortController|null>(null);
 const refresh=useRef(onChanged);refresh.current=onChanged;
 const names=useRef({dealNames,districtNames});names.current={dealNames,districtNames};
 const scopeFor=(row:Route,values:Record<string,Choice>)=>row.ranges.find(scope=>String(scope.id)===values[key(row)]?.scope);
 async function complete(rows:Route[],values:Record<string,Choice>,context:{id:number;version:number},token:number){
  setReading(false);setBusy(true);setError('');
  try{
   if(adapter)await adapter.save(rows,values);
   else await post(csrfToken,`/crm/api/inquiries/${context.id}/routing-setup/`,{version:context.version,route_choices:groupRows(rows,values).map(group=>{const row=group[0],scope=scopeFor(row,values);return {preference:row.preference,districts:group.map(item=>item.district),sales_range:scope?.id,...(scope&&scope.mode!=='self'?{assigned_to:Number(values[key(row)]?.agent)}:{})};})});
   if(token!==current.current)return;
   setRoutes(null);await refresh.current();
  }catch(e){if(token===current.current)setError(e instanceof Error?e.message:'ثبت ارجاع انجام نشد؛ دوباره تلاش کنید.');}
  finally{if(token===current.current)setBusy(false);}
 }
 async function inspect(id:number,version:number){
  inspection.current?.abort();
  const controller=new AbortController();inspection.current=controller;
  const token=++current.current;const context={id,version};target.current=context;
  let deadline:ReturnType<typeof setTimeout>|undefined;
  setReading(true);setBusy(true);setError('');if(adapter)setRoutes([]);
  try{
   const read=adapter?adapter.load(controller.signal).then(routes=>({routes,inquiry:record})):post(csrfToken,`/crm/api/inquiries/${id}/routing-setup/`,{version});
   const response=await Promise.race([read,new Promise<never>((_resolve,reject)=>{
    deadline=setTimeout(()=>{reject(new Error('دریافت وضعیت ارجاع بیش از حد طول کشید؛ دوباره تلاش کنید.'));controller.abort();},45_000);
    controller.signal.addEventListener('abort',()=>reject(new Error('دریافت وضعیت ارجاع لغو شد.')),{once:true});
   })]);
   if(token!==current.current)return;
   if(!Array.isArray(response?.routes))throw new Error('اطلاعات ارجاع دریافت نشد؛ دوباره تلاش کنید.');
   if(Number.isInteger(response.inquiry?.version)){context.version=response.inquiry.version;target.current=context;}
   const next=response.routes as Route[];
   if(next.some(row=>!Number.isSafeInteger(row.preference)||row.preference<=0))throw new Error('اطلاعات نیاز برای ارجاع معتبر نیست؛ آخرین وضعیت را دوباره دریافت کنید.');
   if(!next.length&&!adapter){
    setRoutes(null);
    if(response.inquiry?.version>version)await refresh.current();
    return;
   }
   const initial=normalizeAgents(next,Object.fromEntries(next.map(row=>{const choice=choiceFor(row.ranges.find(scope=>scope.id===row.selected_range)||(row.ranges.length===1?row.ranges[0]:undefined));return [key(row),{...choice,agent:row.assigned_to?String(row.assigned_to):choice.agent}];})));
   setRoutes(next);setChoices(initial);setSplitRows(new Set());
   const overlap=next.some(row=>row.ranges.length>1&&!row.selected_range);
   setPhase(overlap?'ranges':'agents');
   if(!adapter&&!overlap&&next.every(row=>scopeFor(row,initial)?.mode==='self'))await complete(next,initial,context,token);
  }catch(e){if(token===current.current){setRoutes([]);setError(e instanceof Error?e.message:'اطلاعات ارجاع دریافت نشد؛ دوباره تلاش کنید.');}}
  finally{clearTimeout(deadline);if(token===current.current){setReading(false);setBusy(false);}}
 }
 useEffect(()=>{
  if(adapter){if(adapter.request&&record)void inspect(record.id,record.version);return()=>{current.current++;inspection.current?.abort();};}
  if(!enabled||!record||record.status!=='ACTIVE'||!record.needs_confirmed_at||!record.has_range_routes||record.routing_ready===true){current.current++;setRoutes(null);return;}
  if(deriveInquiryStep(record)==='routing')setRoutes([]);
  void inspect(record.id,record.version);
  return()=>{current.current++;inspection.current?.abort();};
 },[adapter?.request,record?.id,record?.version,enabled,record?.routing_ready,record?.needs_confirmed_at,record?.status,record?.has_range_routes,record?.stage]);
 const uncovered=(routes||[]).filter(row=>!row.ranges.length);
 const covered=(routes||[]).filter(row=>row.ranges.length);
 const needLabel=(row:Route)=>{const needIds=record?.preferences?.length?record.preferences.map(pref=>pref.id):[...new Set((routes||[]).map(route=>route.preference))].sort((a,b)=>a-b);const index=needIds.indexOf(row.preference);return `${index>=0?`نیاز ${(record?.preferences?.find(pref=>pref.id===row.preference)?.need_number??index+1).toLocaleString('fa-IR')} · `:''}${names.current.dealNames.get(row.deal_type)||'نیاز'}`;};
 const routeLabel=(row:Route)=>`${needLabel(row)} · ${names.current.districtNames.get(row.district!)||(row.district===null?'محله تعیین نشده':`محلهٔ ${row.district.toLocaleString('fa-IR')}`)}`;
 const overlapping=(routes||[]).filter(row=>row.ranges.length>1);
 const rangeValid=Boolean(routes?.length)&&routes!.every(row=>Boolean(scopeFor(row,choices)));
 const agentValid=rangeValid&&routes!.every(row=>{const scope=scopeFor(row,choices)!;return (adapter&&scope.mode==='waiting'&&String(row.assigned_to||'')===choices[key(row)]?.agent)||scope.mode==='self'||(['manager','company'].includes(scope.mode)&&scope.agents.some(agent=>String(agent.id)===choices[key(row)]?.agent));});
 function groupRows(rows:Route[],values:Record<string,Choice>){
  const groups=new Map<string,Route[]>();
  for(const row of rows){const id=`${row.group??row.preference}:${values[key(row)]?.scope||'none'}`;groups.set(id,[...(groups.get(id)||[]),row]);}
  return [...groups.values()];
 }
 const rangeGroups=new Map<string,Route[]>();
 for(const row of covered){
  const id=splitRows.has(key(row))?`district:${key(row)}`:`${row.group??row.preference}:${choices[key(row)]?.scope||'none'}:${row.ranges.map(scope=>scope.id).sort((a,b)=>a-b).join(',')}`;
  rangeGroups.set(id,[...(rangeGroups.get(id)||[]),row]);
 }
 const groupedRows=phase==='ranges'?[...rangeGroups.values()]:groupRows(covered,choices);
 const groups=groupedRows.map((rows,index)=>({id:String(index),rows}));
 function normalizeAgents(rows:Route[],values:Record<string,Choice>){
  const next={...values};
  for(const group of groupRows(rows,values)){
   const eligible=(scopeFor(group[0],values)?.agents||[]).filter(person=>group.every(row=>scopeFor(row,values)?.agents.some(agent=>agent.id===person.id)));
   const saved=values[key(group[0])]?.agent;
   const agent=eligible.some(person=>String(person.id)===saved)?saved:eligible.length===1?String(eligible[0].id):'';
   for(const row of group)next[key(row)]={...values[key(row)],agent};
  }
  return next;
 }
 function updateRanges(rows:Route[],scopeId:string){setChoices(old=>{const next={...old};for(const row of rows)next[key(row)]=choiceFor(row.ranges.find(scope=>String(scope.id)===scopeId));return next;});}
 function updateAgents(rows:Route[],agent:string){setChoices(old=>{const next={...old};for(const row of rows)next[key(row)]={...old[key(row)],agent};return next;});}

 function next(){
  if(!routes||!target.current||!rangeValid)return;
  if(!adapter&&routes.every(row=>scopeFor(row,choices)?.mode==='self'))void complete(routes,choices,target.current,current.current);
  else {setChoices(normalizeAgents(routes,choices));setPhase('agents');}
 }
 function dismiss(){
  if(busy&&!reading)return;
  current.current++;inspection.current?.abort();setReading(false);setBusy(false);setRoutes(null);
 }
 return <AccessibleModal open={routes!==null} dismissible={!busy||reading} title={phase==='ranges'?'انتخاب رنج محلات هم‌پوشان':'مدیریت مسئولیت نیازها'} subtitle={phase==='ranges'?'برای هر محله فقط یک رنج مسئول انتخاب کنید.':'برای هر نیاز، کارشناس مسئول را در رنج مربوط مشخص کنید.'} maxWidthClass="max-w-4xl" onClose={dismiss} closeOnBackdrop={false}>
  <div className="space-y-5"><fieldset disabled={busy||adapter?.readOnly} className="space-y-5">
   <ol aria-label="مراحل تعیین مسئولیت" className="grid grid-cols-2 gap-3">
    {[{id:'ranges',number:'۱',title:'انتخاب رنج',description:'رنج مسئول هر محله هم‌پوشان'},{id:'agents',number:'۲',title:'ارجاع نیازها',description:'کارشناس مسئول هر نیاز در هر رنج'}].map(step=>{
     const active=phase===step.id;
     const done=step.id==='ranges'&&phase==='agents';
     return <li key={step.id} aria-current={active?'step':undefined} className={`flex items-start gap-3 rounded-xl border p-4 ${active?'border-primary bg-primary/10':'border-border bg-muted/30'}`}>
      <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${active?'bg-primary text-primary-foreground':'bg-muted text-muted-foreground'}`}>{done?'✓':step.number}</span>
      <div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className={`text-sm font-bold ${active?'text-primary':'text-foreground'}`}>{done&&overlapping.length?<button type="button" disabled={busy} className="underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>setPhase('ranges')}>{step.title}</button>:step.title}</span><span className="text-xs text-muted-foreground">{active?'مرحله جاری':done?'تعیین شده':'مرحله بعد'}</span></div><p className="text-xs leading-5 text-muted-foreground">{step.description}</p></div>
     </li>;
    })}
   </ol>
   {adapter&&!busy&&routes?.length===0&&!error?<p role="status">ارجاعی ثبت نشده است.</p>:null}
   {busy&&!routes?.length?<p role="status">در حال دریافت وضعیت ارجاع…</p>:null}
   {error?<div role="alert" className="space-y-2 rounded-xl border border-destructive p-3 text-sm"><p>{error}</p><Btn color="light" disabled={busy} onClick={()=>{if(target.current)void inspect(target.current.id,target.current.version);}}>دریافت آخرین وضعیت</Btn></div>:null}
   <div className="grid items-start gap-4 md:grid-cols-2">{groups.map(group=>{
    const rows=group.rows;
    if(!rows.length)return null;
    const title=phase==='ranges'?needLabel(rows[0]):`${needLabel(rows[0])} · ${scopeFor(rows[0],choices)?.name||'رنج مشخص نشده'}`;
    return <section key={group.id} aria-label={title} className={`space-y-4 rounded-xl border border-border p-4 ${groups.length%2===1&&group.id===groups[groups.length-1].id?'md:col-span-2':''}`}><h3 className="font-bold">{title}</h3>{[rows[0]].map(row=>{
     const label=rows.length===1?routeLabel(row):`${needLabel(row)} · ${rows.length.toLocaleString('fa-IR')} محله`;
     const originalScope=scopeFor(row,choices);
     const scope=originalScope?{...originalScope,agents:originalScope.agents.filter(agent=>rows.every(item=>scopeFor(item,choices)?.agents.some(person=>person.id===agent.id)))}:undefined,value=choices[key(row)]||choiceFor();
     return <div key={key(row)} className="space-y-2 border-t border-border pt-3"><h4 className="text-sm font-medium">{label}</h4>{rows.length>1?<details className="text-sm text-muted-foreground"><summary className="cursor-pointer">نمایش محله‌ها</summary><ul className="mt-2 list-disc space-y-1 ps-5">{rows.map(item=><li key={key(item)}>{names.current.districtNames.get(item.district!)||(item.district===null?'محله تعیین نشده':`محلهٔ ${item.district.toLocaleString('fa-IR')}`)}</li>)}</ul></details>:null}{!adapter&&phase==='ranges'&&rows.length>1&&row.ranges.length>1?<Btn color="light" disabled={busy} onClick={()=>setSplitRows(old=>new Set([...old,...rows.map(key)]))}>تفکیک محله‌ها</Btn>:null}{phase==='ranges'?row.ranges.length===1?<p className="text-sm">رنج مسئول: {row.ranges[0].name}</p>:<Field label="رنج مسئول"><UnifiedSelect aria-label={`رنج ${label}`} className={inputCls} value={value.scope} disabled={busy} onChange={event=>updateRanges(rows,event.target.value)}><option value="">انتخاب رنج</option>{row.ranges.map(scope=><option key={scope.id} value={scope.id}>{row.ranges.filter(item=>item.name===scope.name).length>1?`${scope.name} · شناسه ${scope.id}`:scope.name}</option>)}</UnifiedSelect></Field>:scope?.mode==='self'?<p className="text-sm text-muted-foreground">کارشناس مسئول: خودتان</p>:scope&&['manager','company'].includes(scope.mode)?scope.agents.length===1?<p className="text-sm">کارشناس: {scope.agents[0].name}</p>:<Field label="کارشناس مسئول"><UnifiedSelect aria-label={`کارشناس ${label}`} className={inputCls} value={value.agent} disabled={busy} onChange={event=>updateAgents(rows,event.target.value)}><option value="">انتخاب کارشناس</option>{scope.agents.map(agent=><option key={agent.id} value={agent.id}>{scope.agents.filter(person=>person.name===agent.name).length>1?`${agent.name} · شناسه ${agent.id}`:agent.name}</option>)}</UnifiedSelect>{!scope.agents.length?<p className="text-sm text-destructive">کارشناس مجازی موجود نیست؛ پوشش و اعضای این رنج باید اصلاح شوند.</p>:null}</Field>:<p className="text-sm text-muted-foreground">{row.assigned_to?`کارشناس مسئول: ${scope?.agents.find(person=>person.id===row.assigned_to)?.name||'مسئول فعلی'}`:'در انتظار تعیین کارشناس توسط مدیر دارای اختیار این رنج.'}</p>}</div>;
    })}</section>;
   })}</div>
   {uncovered.length?<section aria-labelledby="uncovered-districts" className="space-y-2 rounded-xl border border-destructive p-4 text-sm">
    <h3 id="uncovered-districts" className="font-bold text-destructive">محله‌های بدون رنج</h3>
    <ul className="list-disc space-y-1 ps-5">{uncovered.map(row=><li key={key(row)}>{routeLabel(row)}</li>)}</ul>
    {onEditNeeds?<Btn color="light" disabled={busy} onClick={()=>{setRoutes(null);onEditNeeds();}}>بازگشت به انتخاب محله‌ها</Btn>:<p>مدیر دارای اختیار باید پوشش این محله‌ها را بررسی کند.</p>}
   </section>:null}
   </fieldset><div className="flex flex-wrap gap-3 border-t border-border pt-4">{phase==='agents'&&overlapping.length?<Btn color="light" disabled={busy} onClick={()=>setPhase('ranges')}>بازبینی انتخاب رنج</Btn>:null}<Btn disabled={busy||adapter?.readOnly||Boolean(adapter&&!routes?.some(row=>row.ranges.some(scope=>scope.mode==='manager'||scope.mode==='company')))||!(phase==='ranges'?rangeValid:agentValid)} onClick={()=>phase==='ranges'?next():routes&&target.current&&void complete(routes,choices,target.current,current.current)}>{reading?'در حال دریافت…':busy?'در حال ثبت…':phase==='ranges'?'ادامه به ارجاع نیازها':'ثبت ارجاع‌ها'}</Btn><Btn color="light" disabled={busy&&!reading} onClick={dismiss}>ادامه در زمانی دیگر</Btn><span className="self-center text-xs text-muted-foreground">برای ادامه، تعیین مسئولیت نیازها را کامل کنید.</span></div>
  </div>
 </AccessibleModal>;
}
