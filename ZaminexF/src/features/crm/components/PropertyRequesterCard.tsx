import { toast } from '../../../shared/lib/utils';

export function PropertyRequesterCard({name,phone}:{name?:string|null;phone?:string|null}) {
 
 const number=(phone||'').trim();
 const dial=number.replace(/[۰-۹]/g,char=>String(char.charCodeAt(0)-1776)).replace(/[٠-٩]/g,char=>String(char.charCodeAt(0)-1632)).replace(/[\s()-]/g,'');
 const callable=/^\+?\d{7,15}$/.test(dial);
 async function copy(){
  try {await navigator.clipboard.writeText(number);toast({type: 'success', message: 'شماره تماس کپی شد.'});}
  catch {toast({type: 'error', message: 'کپی انجام نشد؛ شماره را انتخاب و کپی کنید.'});}
 }
 return <section aria-label="درخواست‌دهنده" className="mb-5 rounded-xl border border-border bg-card p-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div className="min-w-0 space-y-1">
    <h2 className="text-xs text-muted-foreground">درخواست‌دهنده / شخص تماس اولیه</h2>
    <p className="break-words text-sm font-bold text-foreground">{name?.trim()||'نام ثبت نشده'}</p>
    {number?<p dir="ltr" className="w-fit select-text text-sm text-foreground">{number}</p>:<p className="text-xs text-muted-foreground">شماره تماس ثبت نشده</p>}
   </div>
   {number?<div className="flex flex-wrap gap-2">
    {callable?<a href={`tel:${dial}`} aria-label="تماس با درخواست‌دهنده" className="rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">تماس</a>:null}
    <button type="button" onClick={()=>void copy()} className="rounded-xl border border-border px-4 py-2 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">کپی شماره</button>
   </div>:null}
  </div>
  
 </section>;
}
