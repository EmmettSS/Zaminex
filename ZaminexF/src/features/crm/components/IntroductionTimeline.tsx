import {Check, Circle, Flag, LockKeyhole} from 'lucide-react';
import type {Row} from '../types';
import {formatJalaliDateTime} from '../../../shared/lib/jdate';

export function IntroductionTimeline({introduction,viewing,progress,onViewing,onProgress,deal,onNegotiation}:{introduction:Row;viewing?:Row;deal?:Row;onNegotiation?:(id:string|number)=>void;progress:string;onViewing?:(id:string|number)=>void;onProgress?:()=>void}) {
 const events: {label:string;date?:string;done:boolean;open?:()=>void;accessibleName?:string}[] = [{label:'معرفی فایل',date:introduction.created_at,done:true}];
 if(viewing)events.push({label:viewing.completed_at?'بازدید انجام‌شده':'هماهنگی بازدید',date:viewing.completed_at || viewing.scheduled_at,done:Boolean(viewing.completed_at),open:onViewing && viewing.id ? ()=>onViewing(viewing.id) : undefined,accessibleName:"مشاهده جزئیات بازدید در تقویم"});
 const reachedContract = deal && ['CONTRACT', 'FINALIZED'].includes(deal.stage);
 if (deal) events.push({label:deal.meeting_at ? 'جلسه مذاکره' : 'مذاکره',date:deal.meeting_at || deal.started_at,done:Boolean(reachedContract || deal.closed_at || deal.stage==='AGREED'),open:onNegotiation && deal.id ? ()=>onNegotiation(deal.id) : undefined});
 const rejected=progress==='بسته؛ عدم علاقه' || progress==='مذاکره ناموفق' || (!deal && viewing?.result==='NOT_INTERESTED');
 const label=reachedContract ? (deal.stage==='FINALIZED'?'قرارداد قطعی شد':'تنظیم قرارداد') : !deal && viewing?.result==='NOT_INTERESTED' ? 'عدم علاقه پس از بازدید' : progress==='بسته؛ عدم علاقه'?'عدم علاقه':progress==='معرفی بسته شده'?'پایان معرفی':progress==='علاقه‌مند؛ در انتظار بازدید'?'در انتظار بازدید':progress;
 const unavailable=progress==='مرحله فعلی قابل تأیید نیست';
 return <span className="block min-w-0 py-1" role="list" aria-label="مسیر معرفی">
  {events.map(event=><span key={event.label} role="listitem" className="relative flex gap-2 pb-1.5">
   <span aria-hidden="true" className="absolute start-[0.5625rem] top-5 -bottom-0.5 w-[0.0625rem] bg-emerald-500/35"/>
   <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">{event.done?<Check size="0.75rem" aria-hidden="true"/>:<Circle size="0.75rem" aria-hidden="true"/>}</span>
   <span className="min-w-0 pt-0.5"><span className="block text-xs font-medium text-muted-foreground">{!event.open?event.label:<button type="button" onClick={event.open} className="cursor-pointer rounded text-right underline decoration-dotted underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={event.accessibleName}>{event.label}</button>}</span>{event.date?<span className="block text-[0.6875rem] leading-4 text-muted-foreground">{formatJalaliDateTime(event.date).full}</span>:null}</span>
  </span>)}
  <span role="listitem" aria-current="step" className="relative flex gap-2">
   <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${rejected?'border-rose-400/50 bg-rose-500/15 text-rose-700 ring-4 ring-rose-500/5 dark:text-rose-300':unavailable?'border-border bg-secondary text-muted-foreground':'border-primary/50 bg-primary/15 text-primary ring-4 ring-primary/5'}`}>{rejected?<LockKeyhole size="0.75rem" aria-hidden="true"/>:unavailable?<Circle size="0.75rem" aria-hidden="true"/>:<Flag size="0.75rem" aria-hidden="true"/>}</span>
   <span className="min-w-0"><span className={`block text-xs font-semibold leading-5 ${rejected?'text-rose-700 dark:text-rose-300':unavailable?'text-muted-foreground':'text-primary'}`}>{onProgress?<button type="button" onClick={onProgress} className="cursor-pointer rounded text-right underline decoration-dotted underline-offset-4 hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</button>:label}</span></span>
  </span>
 </span>;
}
