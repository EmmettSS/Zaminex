import { Check, Loader2 } from 'lucide-react';
import { AccessibleModal } from './AccessibleModal';
const stages=['ذخیرهٔ اطلاعات ملک','بارگذاری عکس‌ها و ویدئوها','نهایی‌سازی ملک و ساخت فایل عرضه'];
export function AppraisalCompletionProgress({stage}:{stage:number|null}){
 return <AccessibleModal open={stage!==null} dismissible={false} closeOnBackdrop={false} onClose={()=>undefined} title="در حال تکمیل ثبت ملک" subtitle="لطفاً تا آماده‌شدن فایل عرضه این صفحه را باز نگه دارید." maxWidthClass="max-w-lg">
  <ol className="space-y-3" aria-live="polite" aria-busy="true">
   {stages.map((label,index)=>{const done=stage!==null&&index<stage;const current=index===stage;return <li key={label} aria-current={current?'step':undefined} className={`flex items-center gap-3 rounded-xl border p-4 ${done?'border-emerald-500/30 bg-emerald-500/10':current?'border-primary/40 bg-primary/10':'border-border text-muted-foreground'}`}>
    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${done?'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400':'bg-secondary'}`} aria-hidden="true">{done?<Check size={18}/>:current?<Loader2 size={18} className="animate-spin motion-reduce:animate-none"/>:index+1}</span>
    <span className="flex-1 text-sm font-medium">{label}</span><span className="text-xs">{done?'انجام شد':current?'در حال انجام':'در انتظار'}</span>
   </li>;})}
  </ol>
 </AccessibleModal>;
}
