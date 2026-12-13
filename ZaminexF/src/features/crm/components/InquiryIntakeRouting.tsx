import {useRef, useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn, Field, inputCls} from './CrmUIKit';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {post} from '../lib/crmApi';
import type {Row} from '../types';

type Agent={id:number;name:string};
type Scope={id:number;name:string;mode:'self'|'manager'|'company'|'waiting';agents:Agent[]};
type Route={deal_type:number;district:number|null;ranges:Scope[]};
export type IntakeChoice={deal_type:number;district:number|null;sales_range?:number;assigned_to?:number};
const keyOf=(route:Route)=>`${route.deal_type}:${route.district ?? ''}`;
const defaultChoice=(scope?:Scope)=>({scope:scope?String(scope.id):'',agent:scope?.mode==='manager'&&scope.agents.length===1?String(scope.agents[0].id):'',direct:false});

export function useInquiryIntakeRouting(csrfToken:string, dealNames:Map<number,string>, districtNames:Map<number,string>){
 const [routes,setRoutes]=useState<Route[]|null>(null);
 const [choices,setChoices]=useState<Record<string,{scope:string;agent:string;direct:boolean}>>({});
 const resolver=useRef<((value:IntakeChoice[]|undefined)=>void)|null>(null);
 function finish(value:IntakeChoice[]|undefined){setRoutes(null);const resolve=resolver.current;resolver.current=null;resolve?.(value);}
 async function choose(preferences:Row[]):Promise<IntakeChoice[]|undefined>{
  const response=await post(csrfToken,'/crm/api/inquiries/intake-options/',{preferences});
  if(!response || !Array.isArray(response.routes))throw new Error('مقصدهای ارجاع دریافت نشد؛ دوباره تلاش کنید.');
  const next=response.routes as Route[];
  const initial=Object.fromEntries(next.map(route=>{
   const previous=choices[keyOf(route)];
   const scope=route.ranges.find(item=>String(item.id)===previous?.scope);
   return [keyOf(route),scope?{...previous,agent:scope.agents.some(agent=>String(agent.id)===previous.agent)?previous.agent:defaultChoice(scope).agent,direct:scope.mode==='company'&&previous.direct}:defaultChoice(route.ranges.length===1?route.ranges[0]:undefined)];
  }));
  const needsChoice=next.some(route=>route.ranges.length>1 || route.ranges.some(scope=>scope.mode==='manager'||scope.mode==='company'));
  if(!needsChoice)return next.map(route=>({deal_type:route.deal_type,district:route.district,...(route.ranges.length===1?{sales_range:route.ranges[0].id}:{})}));
  setChoices(initial);setRoutes(next);
  return new Promise(resolve=>{resolver.current=resolve;});
 }
 const valid=routes?.every(route=>{
  const choice=choices[keyOf(route)];
  const selected=route.ranges.find(scope=>String(scope.id)===choice?.scope);
  if(route.ranges.length && !selected)return false;
  return !selected || !selected.agents.length || !(selected.mode==='manager'||(selected.mode==='company'&&choice.direct)) || selected.agents.some(agent=>String(agent.id)===choice.agent);
 });
 const dialog=<AccessibleModal open={routes!==null} title="تعیین رنج و مسئول" onClose={()=>finish(undefined)}><div className="space-y-5">{routes?.map(route=>{
  const key=keyOf(route);const choice=choices[key];const scope=route.ranges.find(item=>String(item.id)===choice?.scope);
  const label=`${dealNames.get(route.deal_type)||'نیاز متقاضی'} · ${districtNames.get(route.district!)||'محله تعیین نشده'}`;
  return <section key={key} className="space-y-3 rounded-xl border border-border p-4"><h3 className="text-sm font-bold">{label}</h3>
   {route.ranges.length>1?<Field label={`رنج ${label}`}><UnifiedSelect aria-label={`رنج ${label}`} className={inputCls} value={choice.scope} onChange={event=>setChoices(current=>({...current,[key]:defaultChoice(route.ranges.find(item=>String(item.id)===event.target.value))}))}><option value="">انتخاب کنید</option>{route.ranges.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</UnifiedSelect></Field>:scope?<p className="text-sm">رنج: {scope.name}</p>:<p className="text-sm text-muted-foreground">نیاز ثبت می‌شود؛ تعیین رنج و مسئول باقی می‌ماند.</p>}
   {scope?.mode==='self'?<p className="text-sm">مسئول رسیدگی: خودتان؛ تأیید درخواست مطابق تنظیمات انجام می‌شود.</p>:null}
   {scope?.mode==='waiting'?<p className="text-sm text-muted-foreground">تعیین کارشناس توسط فرد دارای اختیار انجام می‌شود.</p>:null}
   {scope?.mode==='company'?<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={choice.direct} onChange={event=>setChoices(current=>({...current,[key]:{...current[key],direct:event.target.checked,agent:event.target.checked&&scope.agents.length===1?String(scope.agents[0].id):''}}))}/>تعیین مستقیم کارشناس</label>:null}
   {scope&&(scope.mode==='manager'||(scope.mode==='company'&&choice.direct))?scope.agents.length===1?<p className="text-sm">کارشناس: {scope.agents[0].name}</p>:<Field label={`کارشناس ${label}`}><UnifiedSelect aria-label={`کارشناس ${label}`} className={inputCls} value={choice.agent} onChange={event=>setChoices(current=>({...current,[key]:{...current[key],agent:event.target.value}}))}><option value="">انتخاب کنید</option>{scope.agents.map(agent=><option key={agent.id} value={agent.id}>{agent.name}</option>)}</UnifiedSelect>{!scope.agents.length?<p className="text-xs text-muted-foreground">کارشناس دارای اختیار در این رنج موجود نیست.</p>:null}</Field>:null}
   {scope?.mode==='company'&&!choice.direct?<p className="text-sm text-muted-foreground">برای تقسیم کار به مدیر دارای اختیار این رنج ارسال می‌شود.</p>:null}
  </section>;
 })}<div className="flex flex-wrap gap-2"><Btn disabled={!valid} onClick={()=>finish((routes||[]).map(route=>{const choice=choices[keyOf(route)];return {deal_type:route.deal_type,district:route.district,...(choice.scope?{sales_range:Number(choice.scope)}:{}),...(choice.agent?{assigned_to:Number(choice.agent)}:{})};}))}>ادامه ثبت درخواست</Btn><Btn color="light" onClick={()=>finish(undefined)}>انصراف</Btn></div></div></AccessibleModal>;
 return {choose,dialog};
}
