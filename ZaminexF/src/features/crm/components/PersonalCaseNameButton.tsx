import { useErrorState } from "../../../shared/lib/useErrorState";
import {useState} from 'react';
import {Tag} from 'lucide-react';
import {AccessibleModal} from './AccessibleModal';
import {ActionError} from './ActionError';
import {Btn,inputCls} from './CrmUIKit';
import {post} from '../lib/crmApi';
export function PersonalCaseNameButton({kind,id,name,code,csrfToken,onChanged}:{kind:'inquiries'|'property-cases'|'contracts';id:number|string;name?:string;code:string;csrfToken:string;onChanged:()=>Promise<unknown>}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(''),[error,setError]=useErrorState(''),[busy,setBusy]=useState(false);
 async function save(){if(busy)return;setBusy(true);setError('');try{await post(csrfToken,`/crm/api/${kind}/${id}/${kind==='contracts'?'display-name':'personal-name'}/`,{name:draft});await onChanged();setOpen(false);}catch(e){setError(e instanceof Error?e.message:'ذخیره نام انجام نشد.');}finally{setBusy(false);}}
 return <><Btn color="light" onClick={()=>{setDraft(name||'');setError('');setOpen(true);}}><span className="inline-flex items-center gap-2"><Tag size="1rem"/>{name?'ویرایش نام نمایشی':'درج نام نمایشی'}</span></Btn><AccessibleModal open={open} title={kind==='contracts'?"نام نمایشی قرارداد":"نام نمایشی شخصی پرونده"} onClose={()=>{if(!busy)setOpen(false);}} closeOnBackdrop={false}><div className="space-y-5"><p className="text-sm leading-7 text-muted-foreground">{kind==='contracts'?'این نام برای همه کاربران دارای دسترسی به قرارداد مشترک است؛ شماره اصلی قرارداد':'این نام فقط برای شماست؛ شماره اصلی پرونده'} {code} حفظ می‌شود. برای حذف نام، کادر را خالی ذخیره کنید.</p><label className="block space-y-2"><span className="block text-sm font-medium">نام نمایشی</span><input className={inputCls} value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)}/></label><ActionError message={error}/><div className="flex flex-wrap items-center gap-3 border-t border-border pt-4"><Btn disabled={busy} onClick={save}>ذخیره نام</Btn><Btn color="light" disabled={busy} onClick={()=>setOpen(false)}>انصراف</Btn></div></div></AccessibleModal></>;
}
