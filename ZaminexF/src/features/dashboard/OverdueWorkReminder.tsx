import React, {useEffect, useRef, useState} from 'react';
import {AlarmClock} from 'lucide-react';
import {apiFetch} from '../../shared/lib/apiClient';
import {usePermissions} from '../../shared/lib/permissions';
import type {Role} from '../../shared/lib/types';
import {notificationTargetPath, openWorkPath, resolveNotificationTarget} from '../../shared/lib/notificationTarget';
import {formatJalaliDT, formatJalaliFromDT} from '../../shared/lib/jdate';
import {AccessibleModal} from '../../shared/components/ui/AccessibleModal';
import {Btn} from '../../shared/components/ui/Btn';

const FIVE_MINUTES = 300_000;
const PAGE_SIZE = 12;
const READ_PERMISSION: Record<string, string> = {
 TASK:'task.view', FOLLOWUP:'followup.view', PROPERTY_CASE:'case.view',
 INQUIRY:'inquiry.view', INTRODUCTION:'introduction.view', VIEWING:'viewing.view',
 DEAL:'deal.view', CONTRACT:'contract.view', COMMISSION:'finance.view', PAYMENT:'finance.view',
};
type Props = {userId:string|null; role:Role};
type WorkItem = {id:string; title:string; reason:string; dueAt:string; date_only?:boolean; subject_type:string; subject_id:string|number; action_label?:string};
type Feed = {items:WorkItem[]; count:number};
type Silence = {nextAt:number; day:string};
const dayFormatter = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'});
const tehranDay = (now:number) => dayFormatter.format(now);
function nextTehranDay(now:number) {
 // Find the next local day boundary using Intl, without assuming a UTC offset.
 let lo=now, hi=now+27*60*60*1000;
 const day=tehranDay(now);
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(tehranDay(mid)===day)lo=mid;else hi=mid;}
 return hi;
}

/** Roles control reminder cadence only. Data visibility always comes from grants and the server. */
export function OverdueWorkReminder({userId,role}:Props) {
 const {permissions}=usePermissions();
 if(!userId || !['consultant','range_manager','finance','general_manager','internal_manager'].includes(role) ||
    !permissions?.some(code=>Object.values(READ_PERMISSION).includes(code))) return null;
 // Revoke visible rows synchronously and abort requests when identity/grants change.
 return <ReminderSession key={JSON.stringify([userId,role,permissions])} userId={userId} role={role} permissions={permissions}/>;
}

function ReminderSession({userId,role,permissions}:Props & {permissions:string[]}) {
 const allowDayMute=role==='general_manager' || role==='internal_manager';
 const [feed,setFeed]=useState<Feed|null>(null);
 const [error,setError]=useState(false);
 const [loadingMore,setLoadingMore]=useState(false);
 const actions=useRef<{close:(day?:boolean)=>void; refresh:()=>void; more:()=>void}>({close:()=>{},refresh:()=>{},more:()=>{}});
 useEffect(()=>{
  const key=`zaminex:overdue-work-reminder:${userId}`;
  let silence:Silence={nextAt:0,day:''};
  let stopped=false, pending=false, open=false, generation=0, storageFailed=false;
  let current:Feed|null=null;
  let controller:AbortController|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const readSilence=()=>{
   try {
    const saved=storageFailed ? null : JSON.parse(localStorage.getItem(key) || 'null');
    if(saved && typeof saved.nextAt==='number' && Number.isFinite(saved.nextAt) && typeof saved.day==='string') silence=saved;
   } catch { /* The current session still keeps its in-memory timer. */ }
   return allowDayMute && silence.day===tehranDay(Date.now()) ? nextTehranDay(Date.now()) : Math.min(silence.nextAt,Date.now()+FIVE_MINUTES);
  };
  const schedule=(delay:number)=>{clearTimeout(timer);if(!stopped)timer=setTimeout(()=>{void refresh();},Math.max(1,delay));};
  const close=(day=false)=>{
   ++generation;controller?.abort();pending=false;open=false;current=null;
   silence={nextAt:day && allowDayMute ? 0 : Date.now()+FIVE_MINUTES,day:day && allowDayMute ? tehranDay(Date.now()) : ''};
   try {localStorage.setItem(key,JSON.stringify(silence));storageFailed=false;}catch {storageFailed=true;}
   setFeed(null);setError(false);setLoadingMore(false);
   schedule(readSilence()-Date.now());
  };
  const decode=(body:unknown):Feed=>{
   const data=body as {items?:WorkItem[];counts?:Record<string,number>;total?:number};
   if(!data || !Array.isArray(data.items) || !data.counts || !Number.isSafeInteger(data.counts.overdue) || data.counts.overdue<0 ||
      typeof data.total!=='number' || !Number.isSafeInteger(data.total) || data.total<data.counts.overdue)throw new Error('Invalid overdue feed');
   for(const row of data.items){
    if(!row || typeof row.id!=='string' || typeof row.title!=='string' || typeof row.reason!=='string' ||
       !('group' in row) || row.group!=='overdue' || typeof row.subject_type!=='string' ||
       !/^[1-9]\d*$/.test(String(row.subject_id)) || typeof row.dueAt!=='string' || !Number.isFinite(Date.parse(row.dueAt)) ||
       row.action_label!=null && typeof row.action_label!=='string')throw new Error('Invalid overdue item');
   }
   return {count:data.counts.overdue,items:data.items.filter(row=>permissions.includes(READ_PERMISSION[row.subject_type]) && Date.parse(row.dueAt)<Date.now())};
  };
  async function refresh(more=false) {
   if(stopped || pending)return;
   const until=readSilence();
   if(until>Date.now()){
    if(open){open=false;current=null;setFeed(null);setError(false);}
    schedule(until-Date.now());return;
   }
   if(document.hidden){schedule(60_000);return;}
   pending=true;const requestGeneration=generation;
   const requestController=new AbortController();controller=requestController;
   const timeout=setTimeout(()=>requestController.abort(),10_000);
   if(more)setLoadingMore(true);
   try {
    const load=async(offset:number)=>{
     const res=await apiFetch(`/crm/api/dashboard/actions/?timeline=1&group=overdue&offset=${offset}&limit=${PAGE_SIZE}`,{method:'GET',signal:requestController.signal});
     if(!res.ok)throw new Error('Overdue feed unavailable');
     return decode(await res.json());
    };
    const old=current;
    let next=await load(more ? old?.items.length ?? 0 : 0);
    if(more && old){
     const ids=new Set(old.items.map(row=>row.id));
     next={count:next.count,items:[...old.items,...next.items.filter(row=>!ids.has(row.id))]};
    } else if(old){
     // Preserve already expanded pages when refreshing an open reminder.
     for(let offset=PAGE_SIZE;offset<Math.min(old.items.length,next.count);offset+=PAGE_SIZE){
      const page=await load(offset);next.items.push(...page.items);next.count=page.count;
     }
    }
    if(stopped || requestGeneration!==generation || requestController.signal.aborted)return;
    // A dismissal in another tab also wins over an in-flight response.
    if(readSilence()>Date.now()){open=false;current=null;setFeed(null);return;}
    current=next.count>0 && next.items.length>0 ? next : null;open=!!current;
    setFeed(current);setError(false);
   }catch {
    if(!stopped && requestGeneration===generation){
     // Closed reminders never reopen from a stale snapshot.
     setError(open);if(!open){current=null;setFeed(null);}
    }
   }finally {
    clearTimeout(timeout);
    if(!stopped && requestGeneration===generation){
     pending=false;setLoadingMore(false);
     const wait=readSilence()-Date.now();schedule(wait>0 ? wait : open ? 30_000 : 60_000);
    }
   }
  }
  const update=()=>{void refresh();};
  const storageUpdate=(event:StorageEvent)=>{if(event.key===key)update();};
  actions.current={close,refresh:update,more:()=>{void refresh(true);}};
  window.addEventListener('focus',update);
  document.addEventListener('visibilitychange',update);
  window.addEventListener('work-items-changed',update);
  window.addEventListener('zaminex:notifications-updated',update);
  window.addEventListener('storage',storageUpdate);
  update();
  return ()=>{
   stopped=true;++generation;controller?.abort();clearTimeout(timer);
   window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);
   window.removeEventListener('work-items-changed',update);window.removeEventListener('zaminex:notifications-updated',update);
   window.removeEventListener('storage',storageUpdate);
  };
 },[userId,role,permissions,allowDayMute]);
 return <AccessibleModal open={!!feed} title="کارهای از تاریخ گذشته" subtitle="این کارها هنوز نیازمند رسیدگی هستند." onClose={()=>actions.current.close()} maxWidthClass="max-w-2xl">
  <div className="space-y-4">
   <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
    <AlarmClock aria-hidden="true" size={22} className="mt-0.5 shrink-0"/>
    <div><p className="text-sm font-semibold">{feed?.count.toLocaleString('fa-IR')} کار از موعد گذشته دارید</p><p className="mt-1 text-xs leading-6">تا زمانی که این کارها باقی باشند، ۵ دقیقه پس از بستن دوباره یادآوری می‌شوند.</p></div>
   </div>
   {error ? <div role="alert" className="space-y-2 text-sm"><p>دریافت کارها ممکن نشد. برای دیدن فهرست به‌روز دوباره تلاش کنید.</p><Btn variant="secondary" size="sm" onClick={()=>actions.current.refresh()}>تلاش دوباره</Btn></div> : <>
    <ul className="space-y-2" aria-label="کارهای عقب‌افتاده">{feed?.items.map(row=>{
     const path=notificationTargetPath(resolveNotificationTarget({metadata:row}));
     return <li key={row.id} className="rounded-xl border border-border p-3">
      {path ? <a className="block rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" href={path} onClick={event=>{
       if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
       event.preventDefault();actions.current.close();openWorkPath(path);
      }}>{row.title}</a> : <p className="text-sm font-medium">{row.title}</p>}
      <p className="mt-1 text-xs leading-6 text-muted-foreground">{row.reason} · {row.date_only ? formatJalaliFromDT(row.dueAt) : formatJalaliDT(row.dueAt)}</p>
      {row.action_label && <p className="text-xs text-muted-foreground">{row.action_label}</p>}
     </li>;
    })}</ul>
    {feed && feed.count>feed.items.length && <Btn variant="secondary" size="sm" disabled={loadingMore} fullWidth onClick={()=>actions.current.more()}>{loadingMore ? 'در حال دریافت…' : 'نمایش بیشتر'}</Btn>}
   </>}
   <div className="flex flex-wrap gap-2 border-t border-border pt-4">
    <Btn onClick={()=>actions.current.close()}>بستن؛ یادآوری ۵ دقیقه دیگر</Btn>
    {allowDayMute && <Btn variant="secondary" onClick={()=>actions.current.close(true)}>امروز نمایش نده</Btn>}
   </div>
  </div>
 </AccessibleModal>;
}
