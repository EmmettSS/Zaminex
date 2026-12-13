import {formatJalaliDateTime} from "../../../shared/lib/jdate";
import {viewingStatus} from "../lib/viewingPresentation";
import {Eye} from 'lucide-react';
import type {Row} from '../types';
export function ViewingSummary({viewing,onOpen}:{viewing:Row;onOpen?:()=>void}){
 const cancelled=viewing.result==='CANCELLED';
 const result=viewingStatus(viewing).label;
 const content = <>
 <Eye size="1.25rem" className="mt-0.5 shrink-0" aria-hidden="true"/><span><span className="block">بازدید · {result}</span><time className="mt-1 block text-sm font-medium" dateTime={viewing.scheduled_at}>{formatJalaliDateTime(viewing.scheduled_at).full}</time></span>
 </>;
 const className = `flex items-start gap-2 rounded-xl border px-3 py-2.5 text-base font-semibold ${cancelled?'border-border bg-secondary text-muted-foreground':'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200'}`;
 return onOpen ? (
  <button type="button" onClick={onOpen} className={`${className} w-full cursor-pointer text-start hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring`}>{content}</button>
 ) : <div className={className}>{content}</div>;
}
