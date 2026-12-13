import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {Field,inputCls} from './CrmUIKit';
import type {Row} from '../types';

/** The same range states in both initial case forms; permissions remain enforced by the server. */
export function CaseRangeField({ranges,value,onChange,allowWithoutRange,optional=false}:{ranges:Row[];value:string;onChange:(value:string)=>void;allowWithoutRange:boolean;optional?:boolean}){
 if(optional)return <section aria-label="رنج پرونده"><Field label="رنج پرونده (اختیاری)"><UnifiedSelect value={value} onChange={event=>onChange(event.target.value)} className={inputCls}><option value="">بدون رنج — فقط کارشناسی</option>{ranges.map(range=><option key={range.id} value={String(range.id)}>{range.name}</option>)}</UnifiedSelect></Field><p className="mt-2 text-xs text-muted-foreground">{value?"پس از تکمیل کارشناسی، کارشناس دارای مجوز و عضویت معتبر این رنج می‌تواند فایل عرضه بسازد.":"کارشناس فقط کارشناسی را انجام می‌دهد؛ تعیین رنج و ایجاد عرضه با مدیر مجاز است."}</p></section>;
 if(ranges.length>1)return <section aria-label="رنج پرونده"><Field label="رنج پرونده (الزامی)"><UnifiedSelect value={value} onChange={event=>onChange(event.target.value)} className={inputCls}>{!value?<option value="" disabled>انتخاب رنج پرونده</option>:null}{ranges.map(range=><option key={range.id} value={String(range.id)}>{range.name}</option>)}</UnifiedSelect></Field></section>;
 return <section aria-label="رنج پرونده" role={ranges.length||allowWithoutRange?'status':'alert'} className={`space-y-1 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${ranges.length||allowWithoutRange?'border-border bg-secondary text-muted-foreground':'border-amber-500/45 bg-amber-500/10 text-muted-foreground'}`}>
  <span className="block text-sm font-semibold text-foreground">رنج پرونده</span>
  {ranges.length===1?<p>پرونده در رنج <strong className="text-foreground">{ranges[0].name}</strong> ثبت می‌شود؛ رنج به‌صورت خودکار تعیین شده است.</p>:<>
   <p>رنج فعالی برای انتخاب موجود نیست.</p>
   {!allowWithoutRange?<strong className="block text-foreground">حساب شما به هیچ رنج فعالی متصل نیست.</strong>:null}
   <p>{allowWithoutRange?'مدیر مجاز می‌تواند بدون رنج، مسئول پرونده را از فهرست مجاز انتخاب کند.':'برای ثبت پرونده، مدیر باید حساب شما را به یک رنج فعال اضافه کند.'}</p>
  </>}
 </section>;
}
