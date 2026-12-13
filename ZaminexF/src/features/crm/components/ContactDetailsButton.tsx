import {useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';
import {useLoad} from '../lib/useCrmLoad';
import type {Row} from '../types';

function ContactDetails({contactId,csrfToken,onClose}:{contactId:string|number;csrfToken:string;onClose:()=>void}){
 const url=`/crm/api/contacts/${contactId}/`;
 const loaded=useLoad([url],csrfToken);
 const contact=loaded.data[url] as Row|undefined;
 return <AccessibleModal open title="مشخصات مخاطب" onClose={onClose} closeOnBackdrop={false} maxWidthClass="max-w-2xl">
  {loaded.loading && !contact?<p role="status">در حال دریافت اطلاعات مخاطب…</p>:loaded.error?<div role="alert" className="space-y-3"><p>اطلاعات مخاطب دریافت نشد؛ ممکن است دسترسی کافی نداشته باشید.</p><Btn color="light" onClick={loaded.reload}>تلاش دوباره دریافت مخاطب</Btn></div>:contact?<div className="space-y-4">
   <h3 className="text-xl font-bold">{contact.full_name}</h3>
   <dl className="grid gap-3 text-base sm:grid-cols-2"><div className="rounded-xl bg-secondary p-3"><dt className="text-sm text-muted-foreground">کد ملی</dt><dd className="mt-1">{contact.national_code||'ثبت نشده'}</dd></div><div className="rounded-xl bg-secondary p-3"><dt className="text-sm text-muted-foreground">ایمیل</dt><dd className="mt-1 break-all">{contact.email||'ثبت نشده'}</dd></div></dl>
   <section><h4 className="mb-2 font-semibold">شماره‌های تماس</h4>{(contact.phones||[]).length?contact.phones.map((phone:Row,index:number)=><p key={phone.id||index} className="mb-2 rounded-xl border p-3 bg-card"><bdi>{phone.phone}</bdi>{phone.label?` · ${phone.label}`:''}{phone.is_primary?' · اصلی':''}</p>):<p className="text-muted-foreground">شماره‌ای ثبت نشده است.</p>}</section>
   {contact.can_access_internal && contact.notes?<section><h4 className="mb-2 font-semibold">یادداشت</h4><p className="whitespace-pre-wrap rounded-xl border p-3 bg-card">{contact.notes}</p></section>:null}
  </div>:<p>اطلاعات مخاطب در دسترس نیست.</p>}
 </AccessibleModal>;
}
export function ContactDetailsButton({contactId,csrfToken}:{contactId?:string|number|null;csrfToken:string}){
 const [open,setOpen]=useState(false);
 if(!contactId)return null;
 return <><Btn color="light" size="comfortable" onClick={()=>setOpen(true)}>مشاهدهٔ مخاطب</Btn>{open?<ContactDetails key={contactId} contactId={contactId} csrfToken={csrfToken} onClose={()=>setOpen(false)}/>:null}</>;
}
