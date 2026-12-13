import { useErrorState } from '../../../shared/lib/useErrorState';
import {useEffect, useRef, useState} from 'react';
import {MapPin} from 'lucide-react';
import {apiFetch} from '../../../shared/lib/apiClient';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import type {LocationProvince} from '../../../shared/components/ui/LocationSelect';
import type {Row} from '../types';
import {AccessibleModal} from './AccessibleModal';
import {Btn, Field, inputCls} from './CrmUIKit';

type Props={value:string[]; onChange:(ids:string[])=>void; districts:Row[];allowedDistrictIds?:number[]};
export function NeedsDistrictPicker({value,onChange,districts,allowedDistrictIds}:Props){
 const [open,setOpen]=useState(false);
 const [tree,setTree]=useState<LocationProvince[]|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useErrorState('');
 const [draft,setDraft]=useState<string[]>([]);
 const [provinceId,setProvinceId]=useState('');
 const [cityId,setCityId]=useState('');
 const [query,setQuery]=useState('');
 const [showSelected,setShowSelected]=useState(false);
 const request=useRef(0);
 useEffect(()=>{
  if(value.length)void load(value);
  return()=>{request.current++;};
 },[]);
 const locations=(tree||[]).flatMap(p=>p.cities.flatMap(c=>c.districts.map(d=>({id:String(d.id),province:String(p.id),city:String(c.id),name:d.displayName,path:`${p.displayName} / ${c.displayName} / ${d.displayName}`}))));
 function label(id:string){return locations.find(d=>d.id===id)?.path || districts.find(d=>String(d.id)===id)?.fullPath || districts.find(d=>String(d.id)===id)?.displayName || districts.find(d=>String(d.id)===id)?.display_name || `منطقه ثبت‌شده با شناسه ${id} (موقعیت در دسترس نیست)`;}
 function chooseScope(data:LocationProvince[],ids:string[]){
  const p=data.find(p=>p.cities.some(c=>c.districts.some(d=>ids.includes(String(d.id))))) || (data.length===1?data[0]:undefined);
  const c=p?.cities.find(c=>c.districts.some(d=>ids.includes(String(d.id)))) || (p?.cities.length===1?p.cities[0]:undefined);
  setProvinceId(p?String(p.id):'');setCityId(c?String(c.id):'');
 }
 async function load(ids:string[]){
  const version=++request.current;setLoading(true);setError('');
  try{
   const response=await apiFetch('/basics/api/locations/',{method:'GET'});
   if(!response.ok)throw new Error();
   const data=await response.json();
   if(!Array.isArray(data)||!data.every(p=>Array.isArray(p.cities)&&p.cities.every((c:{districts?:unknown})=>Array.isArray(c.districts))))throw new Error();
   if(version===request.current){
    const filtered = allowedDistrictIds === undefined ? data : data.map((p:LocationProvince)=>({...p,cities:p.cities.map(c=>({...c,districts:c.districts.filter(d=>allowedDistrictIds.includes(Number(d.id)))})).filter(c=>c.districts.length)})).filter((p:LocationProvince)=>p.cities.length);
    setTree(data);chooseScope(filtered,ids);
   }
  }catch{if(version===request.current)setError('دریافت استان‌ها، شهرها و مناطق انجام نشد. انتخاب‌های قبلی حفظ شده‌اند.');}
  finally{if(version===request.current)setLoading(false);}
 }
 function close(){request.current++;setOpen(false);setLoading(false);}
 function start(){setDraft([...value]);setQuery('');setShowSelected(value.some(id=>allowedDistrictIds!==undefined&&!allowedDistrictIds.includes(Number(id))));setError('');setOpen(true);void load(value);}
 const permittedTree=allowedDistrictIds === undefined ? tree : tree?.map(p=>({...p,cities:p.cities.map(c=>({...c,districts:c.districts.filter(d=>allowedDistrictIds.includes(Number(d.id)))})).filter(c=>c.districts.length)})).filter(p=>p.cities.length);
 const hasCoverage=allowedDistrictIds!==undefined;
 const unavailable=draft.filter(id=>hasCoverage&&!allowedDistrictIds.includes(Number(id)));
 const province=permittedTree?.find(p=>String(p.id)===provinceId);
 const city=province?.cities.find(c=>String(c.id)===cityId);
 const normalize=(s:string)=>s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim().toLocaleLowerCase('fa');
 const shown=(city?.districts||[]).filter(d=>normalize(d.displayName).includes(normalize(query)));
 const shownIds=shown.map(d=>String(d.id));
 const allShownSelected=shownIds.every(id=>draft.includes(id));
 function toggleShown(){
  setDraft(ids=>shownIds.every(id=>ids.includes(id))
   ? ids.filter(id=>!shownIds.includes(id))
   : [...new Set([...ids,...shownIds])]);
 }
 return <fieldset className="space-y-2">
  <legend className="mb-1 text-sm text-muted-foreground">مناطق مطلوب</legend>
  <button type="button" onClick={start} aria-haspopup="dialog" aria-expanded={open} aria-label="انتخاب مناطق مطلوب" className={`${inputCls} flex items-center justify-between gap-3 text-start`}>
   <span className="flex items-center gap-2"><MapPin size={18} aria-hidden="true"/>{value.length?`${value.length.toLocaleString('fa-IR')} منطقه انتخاب شده`:'انتخاب استان، شهر و مناطق'}</span><span className="text-xs text-muted-foreground">{value.length?'ویرایش':'انتخاب'}</span>
  </button>
  {value.length?<p className="break-words text-xs text-muted-foreground">{value.slice(0,3).map(label).join('؛ ')}{value.length>3?` و ${(value.length-3).toLocaleString('fa-IR')} منطقه دیگر`:''}</p>:<p className="text-xs text-muted-foreground">ابتدا استان و شهر را در پنجره انتخاب کنید؛ سپس مناطق همان شهر را ببینید.</p>}
  {!open&&loading?<p role="status" className="text-xs text-muted-foreground">در حال مشخص‌کردن استان و شهر انتخاب‌های قبلی…</p>:null}
  {!open&&error?<p className="text-xs text-muted-foreground">موقعیت کامل انتخاب‌های قبلی دریافت نشد؛ پنجره را برای تلاش دوباره باز کنید.</p>:null}
  <AccessibleModal open={open} title="انتخاب مناطق مطلوب" subtitle="استان و شهر را مشخص کنید؛ انتخاب مناطق از چند شهر هم ممکن است." onClose={close}>
   <div className="space-y-4" onKeyDown={event=>{if(event.key==='Enter'&&event.target instanceof HTMLInputElement)event.preventDefault();}}>
    {loading?<p role="status">در حال دریافت استان‌ها، شهرها و مناطق…</p>:error?<div role="alert" className="space-y-2"><p>{error}</p><Btn color="light" onClick={()=>void load(draft)}>تلاش دوباره</Btn></div>:<>
     <div className="grid grid-cols-2 gap-3">
      <Field label="استان"><UnifiedSelect aria-label="استان" value={provinceId} onChange={e=>{const p=permittedTree?.find(p=>String(p.id)===e.target.value);setProvinceId(e.target.value);setCityId(p?.cities.length===1?String(p.cities[0].id):'');setQuery('');}} className={inputCls}><option value="">انتخاب استان</option>{permittedTree?.map(p=><option key={p.id} value={p.id}>{p.displayName}</option>)}</UnifiedSelect></Field>
      <Field label="شهر"><UnifiedSelect aria-label="شهر" disabled={!provinceId} value={cityId} onChange={e=>{setCityId(e.target.value);setQuery('');}} className={inputCls}><option value="">انتخاب شهر</option>{province?.cities.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</UnifiedSelect></Field>
     </div>
     <Field label="جست‌وجوی منطقه"><input aria-label="جست‌وجوی منطقه" placeholder="نام منطقه را بنویسید…" disabled={!cityId} value={query} onChange={e=>setQuery(e.target.value)} className={inputCls}/></Field>
     <p className="text-xs text-muted-foreground" role="status">{city?`${province?.displayName} / ${city.displayName} · ${shown.length.toLocaleString('fa-IR')} منطقه`:'برای دیدن مناطق، استان و شهر را انتخاب کنید.'}</p>
     {shownIds.length>0?<Btn color="light" onClick={toggleShown}>{allShownSelected?'لغو انتخاب همه':'انتخاب همه'}</Btn>:null}
     <div className="max-h-64 overflow-y-auto rounded-xl border border-border p-2" aria-label="فهرست مناطق شهر">
      {hasCoverage&&!allowedDistrictIds.length?<p className="p-3 text-sm text-muted-foreground">برای این نوع معامله محله‌ای با پوشش رنج در دسترس نیست.</p>:!tree?.length?<p className="p-3 text-sm text-muted-foreground">استانی ثبت نشده است.</p>:!city?<p className="p-3 text-sm text-muted-foreground">شهر را مشخص کنید.</p>:!shown.length?<p className="p-3 text-sm text-muted-foreground">{city.districts.length?'منطقه‌ای با این نام پیدا نشد.':'برای این شهر منطقه‌ای ثبت نشده است.'}</p>:shown.map(d=><label key={d.id} className="relative flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-secondary focus-within:ring-2 focus-within:ring-ring"><input type="checkbox" className="accent-primary" checked={draft.includes(String(d.id))} onChange={()=>setDraft(ids=>ids.includes(String(d.id))?ids.filter(id=>id!==String(d.id)):[...ids,String(d.id)])}/>{d.displayName}</label>)}
     </div>
    </>}
    <div className="space-y-2 border-t border-border pt-3">
     <Btn color="light" onClick={()=>setShowSelected(s=>!s)} ariaExpanded={showSelected}>انتخاب‌شده‌ها ({draft.length.toLocaleString('fa-IR')})</Btn>
     {showSelected?<div className="max-h-40 space-y-2 overflow-y-auto">{draft.length?draft.map(id=><div key={id} className="flex items-center justify-between gap-3 text-xs"><span>{label(id)}{unavailable.includes(id)?' (بدون رنج قابل انتخاب)':''}</span><Btn color="light" aria-label={`حذف ${label(id)}`} onClick={()=>setDraft(ids=>ids.filter(x=>x!==id))}>حذف</Btn></div>):<p className="text-xs text-muted-foreground">منطقه‌ای انتخاب نشده است.</p>}</div>:null}
     <p className="text-xs text-muted-foreground">تغییر استان یا شهر، انتخاب‌های شهرهای دیگر را پاک نمی‌کند. {allowedDistrictIds === undefined ? 'خالی‌بودن انتخاب‌ها یعنی محدودیت منطقه ندارید.' : 'فقط محله‌هایی که برای این نوع معامله رنج دارند نمایش داده می‌شوند.'}</p>
     <div className="flex justify-end gap-2"><Btn color="light" onClick={close}>انصراف</Btn><Btn disabled={loading||Boolean(error)||unavailable.length>0} onClick={()=>{onChange(draft);close();}}>تأیید انتخاب ({draft.length.toLocaleString('fa-IR')})</Btn></div>
    </div>
   </div>
  </AccessibleModal>
 </fieldset>;
}
