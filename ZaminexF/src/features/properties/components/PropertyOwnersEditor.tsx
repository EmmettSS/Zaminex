import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {useState} from "react";
import {ContractContactPicker} from "../../crm/components/ContractContactPicker";
import {AccessibleModal} from "../../../shared/components/ui/AccessibleModal";
import {Btn,Field,inputCls} from "../../crm/components/CrmUIKit";
import type {PropertyPartyRow} from "../../crm/lib/supplyDomain";
export function propertyOwnerRows(value:unknown):PropertyPartyRow[]{
 if(!Array.isArray(value))return [];
 return value.filter(row=>["OWNER","OWNER_REPRESENTATIVE","REPRESENTATIVE"].includes(row.role)).map(row=>({...row,contactId:row.contactId??row.contact}));
}
export function ownersPayload(rows:PropertyPartyRow[]){return rows.map(row=>({contact:row.contactId,role:row.role,share_percent:row.sharePercent==null||row.sharePercent===""?null:Number(row.sharePercent),is_primary:Boolean(row.isPrimary)}));}
export function PropertyOwnersEditor({rows,onChange,csrfToken,disabled=false,error,legacyName}:{rows:PropertyPartyRow[];onChange:(rows:PropertyPartyRow[])=>void;csrfToken:string;disabled?:boolean;error?:string;legacyName?:string}){
 const [picking,setPicking]=useState(false);
 const [removing,setRemoving]=useState<number|null>(null);
 const [pickError,setPickError]=useErrorState("");
 function update(index:number,patch:Partial<PropertyPartyRow>){onChange(rows.map((row,i)=>i===index?{...row,...patch}:row));}
 return <section className="space-y-4 border-t pt-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">مالکان و نمایندگان قانونی ملک</h3><Btn color="light" disabled={disabled} onClick={()=>{setPickError("");setPicking(true);}}>افزودن مالک / نماینده</Btn></div>
 {!rows.length?<p className="rounded-xl bg-secondary p-3 text-sm leading-7">{legacyName?`اطلاعات قدیمی مالک: ${legacyName}. برای ثبت ارتباط رسمی، شخص را از فهرست انتخاب کنید.`:"مالک یا نماینده را از فهرست اشخاص انتخاب کنید."}</p>:null}
 {rows.map((row,index)=><div key={row.contactId+"-"+index} className="space-y-3 rounded-xl border p-3 bg-card"><div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="text-sm">{row.fullName}</strong><span className="mr-2 text-xs text-muted-foreground">{row.phone||"بدون شماره تماس"}</span></div><Btn color="light" disabled={disabled} onClick={()=>setRemoving(index)}>حذف ردیف</Btn></div>
 <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2"><Field label="نقش شخص"><UnifiedSelect aria-label={`نقش شخص ${index+1}`} value={row.role} disabled={disabled} onChange={event=>update(index,{role:event.target.value as PropertyPartyRow["role"]})} className={inputCls}><option value="OWNER">مالک</option><option value="OWNER_REPRESENTATIVE">نماینده مالک</option><option value="REPRESENTATIVE">نماینده</option></UnifiedSelect></Field><Field label="سهم (درصد)"><input aria-label={`سهم شخص ${index+1}`} type="number" min={0} max={100} step="0.01" value={row.sharePercent??""} disabled={disabled} onChange={event=>update(index,{sharePercent:event.target.value})} className={inputCls}/></Field></div>
 <label className="flex items-center gap-2 text-sm"><input type="radio" name="property-primary-owner" checked={Boolean(row.isPrimary)} disabled={disabled} onChange={()=>onChange(rows.map((item,i)=>({...item,isPrimary:i===index})))}/>شخص اصلی برای تماس و نمایش</label></div>)}
 {error||pickError?<p role="alert" className="text-sm text-destructive">{error||pickError}</p>:null}
 <p className="text-xs leading-6 text-muted-foreground">تغییرات مالکان همراه ثبت نهایی ویرایش ملک ذخیره می‌شوند. ویرایش مشخصات اصلی شخص در بخش اشخاص انجام می‌شود.</p>
 <ContractContactPicker open={picking} csrfToken={csrfToken} subtitle="شخص موردنظر را برای مالک یا نماینده ملک انتخاب کنید." onClose={()=>setPicking(false)} onSelect={person=>{
  setPicking(false);
  if(rows.some(row=>row.contactId===person.id)){setPickError("این شخص در فهرست ملک وجود دارد؛ نقش یا سهم همان ردیف را اصلاح کنید.");return;}
  onChange([...rows,{contactId:Number(person.id),fullName:person.full_name,phone:person.phones?.find((phone:any)=>phone.is_primary)?.phone||person.phones?.[0]?.phone||"",role:"OWNER",sharePercent:"",isPrimary:rows.length===0}]);
 }}/>
 <AccessibleModal open={removing!==null} title="حذف شخص از فهرست ملک" onClose={()=>setRemoving(null)}><div className="space-y-4"><p className="text-sm">این ارتباط با ذخیره نهایی ویرایش ملک حذف شود؟ پرونده اصلی شخص باقی می‌ماند.</p><div className="flex gap-2"><Btn onClick={()=>{const next=rows.filter((_,i)=>i!==removing);if(next.length&&!next.some(row=>row.isPrimary))next[0]={...next[0],isPrimary:true};onChange(next);setRemoving(null);}}>حذف از فرم</Btn><Btn color="light" onClick={()=>setRemoving(null)}>انصراف</Btn></div></div></AccessibleModal>
 </section>;
}
