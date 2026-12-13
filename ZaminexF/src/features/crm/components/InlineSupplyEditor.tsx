import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {useLayoutEffect,useRef,useState} from 'react';
import {usePermissions} from '../../../shared/lib/permissions';
import {useErrorState} from '../../../shared/lib/useErrorState';
import {useLoad} from '../lib/useCrmLoad';
import {patch} from '../lib/crmApi';
import type {DealTermsSchema} from '../lib/supplyDomain';
import {VersionedTermsFields,serializeTermValues,isMoneyField,type TermValue} from './VersionedTermsFields';
import {Btn,Field,inputCls} from './CrmUIKit';

type Supply={id:number;version:number;status:string;terms:Record<string,TermValue>;termsSchema:DealTermsSchema;description?:string;can_edit_supply?:boolean;can_change_supply_status?:boolean};
export function InlineSupplyEditor({listingId,dealName,csrfToken,onSaved}:{listingId:number;dealName:string;csrfToken:string;onSaved:()=>void}){
 const {can}=usePermissions();
 const url=`/crm/api/listings/${listingId}/`;
 const {data,loading,error,reload}=useLoad(can('listing.view')&&can('listing.edit')?[url]:[],csrfToken);
 const supply=data[url] as Supply|undefined;
 if(!can('listing.view')||!can('listing.edit'))return null;
 return <section aria-label={`اطلاعات عرضه ${dealName}`} className="space-y-3">
  <h4 className="mb-3 font-semibold">قیمت و شرایط {dealName}</h4>
  {loading?<p role="status">در حال دریافت اطلاعات عرضه…</p>:error?<div role="alert"><p>{error}</p><Btn color="light" onClick={()=>void reload()}>تلاش دوباره</Btn></div>:!supply?.can_edit_supply?<p role="alert">امکان ویرایش این عرضه در دسترسی فعلی شما وجود ندارد.</p>:<SupplyFields key={`${supply.id}:${supply.version}`} supply={supply} csrfToken={csrfToken} onSaved={()=>{void reload();onSaved();}}/>}
 </section>;
}
function SupplyFields({supply,csrfToken,onSaved}:{supply:Supply;csrfToken:string;onSaved:()=>void}){
 const {can}=usePermissions();
 const [terms,setTerms]=useState(supply.terms||{});
 const [description,setDescription]=useState(supply.description||'');
 const [selectedStatus,setSelectedStatus]=useState(supply.status==='DRAFT'?'ACTIVE':supply.status);
 const canChangeStatus=can('listing.status')&&supply.can_change_supply_status===true;
 const status=canChangeStatus?selectedStatus:supply.status;
 const publishing=status==='ACTIVE'&&supply.status!=='ACTIVE';
 const [busy,setBusy]=useState(false);
 const [error,setError]=useErrorState('');
 const setMessage=useToastFeedback();
 const inFlight=useRef(false);
 const saveSession=useRef(0);
 const capabilityKey=[can('listing.view'),can('listing.edit'),can('listing.status'),supply.can_edit_supply===true,supply.can_change_supply_status===true].join('|');
 useLayoutEffect(()=>{
  saveSession.current+=1;inFlight.current=false;setBusy(false);
  return ()=>{saveSession.current+=1;};
 },[supply.id,supply.version,capabilityKey,csrfToken]);
 const fields=supply.termsSchema?.fields?.filter(field=>field.usage!=='final');
 async function save(){
  if(inFlight.current||!fields||!can('listing.view')||!can('listing.edit')||!supply.can_edit_supply)return;
  const session=saveSession.current;
  const clean=serializeTermValues(fields,terms);
  const missing=fields.find(field=>field.required&&(clean[field.key]==null||clean[field.key]===''||(Array.isArray(clean[field.key])&&!(clean[field.key] as string[]).length)));
  if(missing){setError(`وارد کردن ${missing.label} الزامی است.`);return;}
  const invalid=fields.find(field=>isMoneyField(field)&&clean[field.key]!=null&&clean[field.key]!==''&&(!Number.isSafeInteger(Number(clean[field.key]))||Number(clean[field.key])<0));
  if(invalid){setError(`مبلغ ${invalid.label} باید عدد صحیح و صفر یا بیشتر باشد.`);return;}
  inFlight.current=true;setBusy(true);setError('');setMessage('');
  try{
   await patch(csrfToken,`/crm/api/listings/${supply.id}/`,{version:supply.version,terms:clean,description:description.trim(),status},{notifyErrors:false});
   if(saveSession.current!==session)return;
   setMessage(publishing?'اطلاعات ثبت و عرضه منتشر شد.':'اطلاعات عرضه ثبت شد.');onSaved();
  }catch(e){if(saveSession.current===session)setError(e instanceof Error?e.message:'ثبت اطلاعات عرضه انجام نشد.');}
  finally{if(saveSession.current===session){inFlight.current=false;setBusy(false);}}
 }
 return <form onSubmit={event=>{event.preventDefault();void save();}} className="space-y-3">
  
  
  {!fields?<p role="alert">فرم شرایط این عرضه دریافت نشد؛ پنجره را دوباره باز کنید.</p>:<fieldset disabled={busy} className="space-y-3">
   {canChangeStatus?<Field label="وضعیت فایل عرضه"><UnifiedSelect aria-label="وضعیت فایل عرضه" className={inputCls} value={selectedStatus} onChange={event=>setSelectedStatus(event.target.value)}><option value="DRAFT">پیش‌نویس</option><option value="ACTIVE">فعال (نمایش در اکسپلور)</option><option value="PAUSED">متوقف</option></UnifiedSelect></Field>:<p className="text-sm">وضعیت فایل عرضه: {({DRAFT:'پیش‌نویس',ACTIVE:'فعال',PAUSED:'متوقف'} as Record<string,string>)[supply.status]||'نامشخص'}</p>}
   <VersionedTermsFields columns={1} fields={fields} values={terms} onChange={(key,value)=>setTerms(current=>({...current,[key]:value}))}/>
   <Field label="توضیحات عرضه"><textarea rows={2} value={description} onChange={event=>setDescription(event.target.value)} className={inputCls}/></Field>
   <div className="flex flex-wrap gap-2"><Btn type="submit" disabled={busy}>{busy?'در حال ثبت…':publishing?'ثبت و انتشار عرضه':'ثبت اطلاعات عرضه'}</Btn></div>
  </fieldset>}
 </form>;
}
