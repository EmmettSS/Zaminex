import React, {useEffect, useRef, useState} from 'react';
import {ArrowUpLeft, CircleCheck, ListChecks} from 'lucide-react';
import {apiFetch} from '../../shared/lib/apiClient';
import {notificationTargetPath, openWorkPath, resolveNotificationTarget} from '../../shared/lib/notificationTarget';
import {buildAppPath} from '../../shared/lib/appRouting';
import {usePermissions} from '../../shared/lib/permissions';
import type {Page} from '../../shared/lib/types';
import {formatJalaliDT, formatJalaliFromDT} from '../../shared/lib/jdate';
import {Card} from '../../shared/components/ui/Card';
import {ScrollArea} from '../../app/components/ui/scroll-area';
import {Tabs, TabsList, TabsTrigger, TabsContent} from '../../app/components/ui/tabs';
import {Btn} from '../../shared/components/ui/Btn';

type ActionItem = {id:string; title:string; reason:string; group:string; dueAt:string|null; subject_type:string; subject_id:string|number; date_only?:boolean; action_label?:string; responsible_names?:string[]; case_target?:{subject_type:string;subject_id:string|number}|null};
type ActionFeed = {items:ActionItem[]; counts:Record<string,number>; total:number; audience_counts?:{mine:number;team:number}};
const GROUP_LABELS:Record<string,string> = {overdue:'از تاریخ گذشته',today:'امروز',interest:'علاقه‌مندی نیازمند اقدام',introduction:'معرفی‌ها',viewing:'بازدیدها',meeting:'جلسه‌های مذاکره',future:'پیش‌رو'};
const GROUP_BADGE:Record<string,string> = {
 overdue:'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
 today:'bg-primary/10 text-primary',
};
const MAX_PER_GROUP = 12;

export function DashboardActions() {
 const {permissions}=usePermissions();
 return <DashboardActionList key={JSON.stringify(permissions)}/>;
}

function DashboardActionList() {
 const {can}=usePermissions();
 const [audience,setAudience]=useState<'mine'|'team'>('mine');
 const [audienceCounts,setAudienceCounts]=useState<{mine:number;team:number}|null>(null);
 const [feed,setFeed]=useState<ActionFeed|null>(null);
 const [error,setError]=useState(false);
 const [loading,setLoading]=useState(true);
 const refreshRef=useRef<()=>void>(()=>{});
 const moreRef=useRef<(group:string,offset:number)=>void>(()=>{});
 const loadedRef=useRef<Record<string,number>>({});
 const [loadingMore,setLoadingMore]=useState<string|null>(null);
 useEffect(()=>{
  loadedRef.current={};
  let active=true;
  let pending=false;
  let controller:AbortController|undefined;
  let requestTimer:ReturnType<typeof setTimeout>|undefined;
  let pollTimer:ReturnType<typeof setTimeout>|undefined;
  let failures=0;
  let retryAt=0;
  const schedule=(delay:number)=>{
   clearTimeout(pollTimer);
   if(active)pollTimer=setTimeout(()=>{void refresh();},delay);
  };
  const refresh=async(group?:string,offset=0,force=false)=>{
   if(!active || pending || document.visibilityState==='hidden' || !force && Date.now()<retryAt) return;
   clearTimeout(pollTimer);
   if(navigator.onLine===false){setError(true);setLoading(false);schedule(30_000);return;}
   pending=true;
   let succeeded=false;
   if(group)setLoadingMore(group);
   const requestController=new AbortController();
   controller=requestController;
   try {
    const fetchPage=async(query:string)=>{
     requestController.signal.throwIfAborted();
     clearTimeout(requestTimer);
     requestTimer=setTimeout(()=>requestController.abort(),45_000);
     const response=await apiFetch(`/crm/api/dashboard/actions/?timeline=1&audience=${audience}${query}`,{method:'GET',signal:requestController.signal,notifyErrors:false});
     if(active && (response.status===401 || response.status===403)){setFeed(null);setAudienceCounts(null);}
     if(!response.ok)throw new Error('Action feed unavailable');
     const data=await response.json() as ActionFeed;
     requestController.signal.throwIfAborted();
     if(data.audience_counts && (!Number.isInteger(data.audience_counts.mine) || data.audience_counts.mine<0 || !Number.isInteger(data.audience_counts.team) || data.audience_counts.team<0)) throw new Error('Invalid audience counts');
     if(!Array.isArray(data.items) || !data.counts || typeof data.counts!=='object' || Array.isArray(data.counts) || !Number.isInteger(data.total) || data.total<0 ||
        Object.values(data.counts).some(count=>!Number.isInteger(count) || count<0) || Object.values(data.counts).reduce((sum,count)=>sum+count,0)!==data.total ||
        data.items.some(item=>!item || typeof item.id!=='string' || typeof item.title!=='string' || typeof item.reason!=='string' || item.responsible_names!=null && (!Array.isArray(item.responsible_names) || item.responsible_names.some(name=>typeof name!=='string')) || typeof item.group!=='string' || typeof item.subject_type!=='string' || item.action_label!=null && typeof item.action_label!=='string' ||
         !(typeof item.subject_id==='number' && Number.isInteger(item.subject_id) && item.subject_id>0 || typeof item.subject_id==='string' && /^[1-9]\d*$/.test(item.subject_id)) ||
         !(item.dueAt===null || typeof item.dueAt==='string' && Number.isFinite(Date.parse(item.dueAt))) ||
         item.case_target!=null && (typeof item.case_target!=='object' || typeof item.case_target.subject_type!=='string' || !/^[1-9]\d*$/.test(String(item.case_target.subject_id))))) throw new Error('Invalid action feed');
     return data;
    };
    const data=await fetchPage(group ? `&group=${group}&offset=${offset}` : '');
    if(!group){
     // Refresh every expanded page as well, so the visible list stays current.
     for(const [bucket,loaded] of Object.entries(loadedRef.current)){
      for(let start=MAX_PER_GROUP;start<Math.min(loaded,data.counts[bucket] ?? 0);start+=100){
       const page=await fetchPage(`&group=${bucket}&offset=${start}&limit=${Math.min(100,loaded-start)}`);
       data.items.push(...page.items);
      }
     }
    }
    if(active && !requestController.signal.aborted){
     if(data.audience_counts)setAudienceCounts(data.audience_counts);
     setFeed(previous=>{
      if(!group || !previous)return data;
      const ids=new Set(previous.items.map(item=>item.id));
      return {...previous,counts:data.counts,total:data.total,items:[...previous.items,...data.items.filter(item=>!ids.has(item.id))]};
     });
     if(group)loadedRef.current[group]=offset+data.items.length;
     else for(const bucket of ['overdue','today','future'])loadedRef.current[bucket]=Math.max(MAX_PER_GROUP,loadedRef.current[bucket] ?? 0);
     succeeded=true;
     setError(false);
    }else if(active)setError(true);
   } catch {if(active)setError(true);}
   finally {
    clearTimeout(requestTimer);requestTimer=undefined;pending=false;
    if(active){
     setLoading(false);setLoadingMore(null);
     failures=succeeded ? 0 : failures+1;
     const delay=succeeded ? 30_000 : Math.min(120_000,30_000*2**Math.min(failures-1,2));
     retryAt=succeeded ? 0 : Date.now()+delay;
     schedule(delay);
    }
   }
  };
  refreshRef.current=()=>{void refresh(undefined,0,true);};
  moreRef.current=(group,offset)=>{void refresh(group,offset,true);};
  void refresh();
  const onRefresh=()=>{void refresh();};
  const onOnline=()=>{void refresh(undefined,0,true);};
  window.addEventListener('online',onOnline);
  window.addEventListener('focus',onRefresh);
  window.addEventListener('zaminex:notifications-updated',onRefresh);
  document.addEventListener('visibilitychange',onRefresh);
  return ()=>{active=false;controller?.abort();clearTimeout(requestTimer);clearTimeout(pollTimer);window.removeEventListener('online',onOnline);window.removeEventListener('focus',onRefresh);window.removeEventListener('zaminex:notifications-updated',onRefresh);document.removeEventListener('visibilitychange',onRefresh);};
 },[audience]);
 const timeGroup=(group:string)=>group==='overdue' || group==='future' ? group : 'today';
 const groups=new Map<string,ActionItem[]>([['overdue',[]],['today',[]],['future',[]]]);
 const counts:Record<string,number>={overdue:0,today:0,future:0};
 for(const [group,count] of Object.entries(feed?.counts ?? {})) counts[timeGroup(group)]+=count;
 for(const item of feed?.items ?? []) {
  const rows=groups.get(timeGroup(item.group))!;
  rows.push(item);
 }
 for(const [bucket,rows] of groups){
  rows.sort((a,b)=>(a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999') || a.subject_type.localeCompare(b.subject_type) || Number(a.subject_id)-Number(b.subject_id) || a.id.localeCompare(b.id));
  // Legacy responses may contain more than the preview limit; expanded buckets
  // from the timeline endpoint keep their deliberately requested row count.
  groups.set(bucket,rows.slice(0,Math.max(MAX_PER_GROUP,loadedRef.current[bucket] ?? 0)));
 }
 const displayed=Array.from(groups.values()).reduce((sum,rows)=>sum+rows.length,0);
 const listLink=(page:Page,label:string)=><a href={buildAppPath(page)} className="text-xs text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary cursor-pointer" onClick={event=>{if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;event.preventDefault();openWorkPath(buildAppPath(page));}}>{label}</a>;
 const groupLink=(group:string)=>{
  if(group==='viewing' && can('viewing.manage')) return listLink('crm-viewings','همه بازدیدها');
  if((group==='interest' || group==='introduction') && can('introduction.manage')) return listLink('crm-introductions','همه معرفی‌ها');
  if(group==='meeting' && can('deal.manage')) return listLink('crm-deals','همه مذاکرات');
  return null;
 };
 if(!loading && !error && feed?.total===0 && (!audienceCounts || audienceCounts.mine+audienceCounts.team===0)) return null;
 return <section aria-labelledby="dashboard-actions-title" className="min-w-0 space-y-4">
  <div className="flex items-start gap-3"><span aria-hidden="true" className="mt-0.5 text-primary/80"><ListChecks size={20}/></span><div><h2 id="dashboard-actions-title" className="text-base font-bold">الان چه کاری دارم؟</h2><p className="text-xs text-muted-foreground mt-1">{audience==='mine' ? 'کارهایی که مسئول انجامشان هستید' : 'کارهای دیگران در محدوده دسترسی شما'}{feed ? ` · ${feed.total.toLocaleString('fa-IR')} مورد` : ''}</p></div></div>
  <Tabs dir="rtl" value={audience} onValueChange={value=>{
   if(value!==audience && (value==='mine' || value==='team')){
    setFeed(null);setLoading(true);setError(false);setLoadingMore(null);loadedRef.current={};setAudience(value);
   }
  }}>
   {(!audienceCounts || audienceCounts.team>0 || audience==='team') && <TabsList aria-label="نمایش کارها">
    <TabsTrigger value="mine">کارهای من{audienceCounts ? ` · ${audienceCounts.mine.toLocaleString('fa-IR')}` : ''}</TabsTrigger>
    <TabsTrigger value="team">کارهای تیم{audienceCounts ? ` · ${audienceCounts.team.toLocaleString('fa-IR')}` : ''}</TabsTrigger>
   </TabsList>}
   <TabsContent value={audience} aria-label={audience==='mine' ? 'کارهای من' : 'کارهای تیم'}>
  {loading && <p role="status" className="text-sm text-muted-foreground py-4">در حال دریافت کارها…</p>}
  {error && <div role="alert" className="text-sm space-y-2"><p>دریافت کارها ممکن نشد.{feed ? ' فهرست زیر ممکن است به‌روز نباشد.' : ''}</p><Btn size="sm" variant="secondary" onClick={()=>refreshRef.current()}>تلاش دوباره</Btn></div>}
  {feed && <div data-dashboard-action-groups className="grid min-w-0 grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{Array.from(groups,([group,items])=>{const badge=GROUP_BADGE[group] ?? 'bg-secondary text-muted-foreground';return <Card key={group} className="min-w-0 overflow-hidden p-4"><h3 className="flex items-center gap-2 font-semibold text-sm mb-2">{GROUP_LABELS[group] ?? 'نیازمند اقدام'} · <span className={`rounded-md px-2 py-0.5 text-xs ${badge}`}>{(counts[group] || items.length).toLocaleString('fa-IR')}</span></h3><div className="flex flex-wrap gap-3">{(group==='today' ? ['interest','viewing','meeting'] : []).filter(key=>(feed?.counts[key] ?? 0)+(key==='interest' ? feed?.counts.introduction ?? 0 : 0)>0).map(key=><React.Fragment key={key}>{groupLink(key)}</React.Fragment>)}</div><ScrollArea dir="rtl" className="mt-2 h-72" aria-label={`فهرست ${GROUP_LABELS[group] ?? 'کارها'}`}>{items.length===0 && (counts[group]>0 ? <p className="text-xs text-muted-foreground py-2">برای مشاهده این موارد، فهرست کامل را باز کنید.</p> : <div className="flex h-64 flex-col items-center justify-center gap-3 text-center px-4"><span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"><CircleCheck size={28} strokeWidth={1.5}/></span><p className="text-sm text-muted-foreground leading-6">{audience==='mine' ? 'در حال حاضر موردی برای پیگیری ندارید.' : 'در حال حاضر کاری از دیگر اعضای تیم در این بازه ندارید.'}</p></div>)}<ul className="space-y-1 pl-3">{items.map(item=>{
   const casePath=item.case_target ? notificationTargetPath(resolveNotificationTarget({metadata:item.case_target})) : null;
   const path=notificationTargetPath(resolveNotificationTarget({metadata:{subject_type:item.subject_type,subject_id:item.subject_id}})) ?? casePath;
   const body=<>{audience==='team' && <span className="block text-xs text-muted-foreground mb-1">مسئول: {item.responsible_names?.join('، ') || 'مشخص نشده'}</span>}<span className="block text-sm font-medium break-words">{item.title}</span><span className="block text-xs text-muted-foreground mt-1 break-words">{item.reason}{item.dueAt ? ` · ${item.date_only ? formatJalaliFromDT(item.dueAt) : formatJalaliDT(item.dueAt)}` : ' · بدون موعد؛ نیازمند اقدام'}{item.action_label && <span className="block mt-1 text-primary">{item.action_label}</span>}</span></>;
   const followLink=(event:React.MouseEvent<HTMLAnchorElement>,target:string)=>{if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;event.preventDefault();openWorkPath(target);};
   return <li key={item.id} className="flex flex-wrap items-center gap-2 border-b border-border/60 py-2 last:border-b-0"><div className="min-w-0 flex-1">{path ? <a href={path} className="block rounded-lg p-2 hover:bg-secondary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary cursor-pointer" onClick={event=>followLink(event,path)}>{body}</a> : <div className="p-2">{body}<span className="text-xs text-muted-foreground">لینک این مورد در دسترس نیست.</span></div>}</div>{casePath && <a href={casePath} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={event=>followLink(event,casePath)}>مشاهده پرونده<ArrowUpLeft aria-hidden="true" size={14}/></a>}</li>;
  })}</ul></ScrollArea>{counts[group]>items.length && <Btn className="mt-3 w-full" size="sm" variant="secondary" disabled={loadingMore!==null} onClick={()=>moreRef.current(group,items.length)} >{loadingMore===group ? 'در حال دریافت…' : `نمایش بیشتر ${GROUP_LABELS[group]}`}</Btn>}</Card>;})}</div>}
  {feed && feed.total>displayed && <p className="text-xs text-muted-foreground">نمایش {displayed.toLocaleString('fa-IR')} مورد از {feed.total.toLocaleString('fa-IR')} کار؛ ادامهٔ هر فهرست با «نمایش بیشتر» در دسترس است.</p>}
  {(can('task.manage') || can('followup.manage')) && <div className="flex flex-wrap gap-4">{can('task.manage') && listLink('my-tasks','همه کارهای من')}{can('followup.manage') && listLink('follow-ups','همه پیگیری‌ها')}</div>}
   </TabsContent>
  </Tabs>
 </section>;
}
