import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import type {ContractLayout} from "../lib/contractLayout";
import {RichTextContent} from "../../../shared/components/content/RichTextContent";
import {RichTextEditor} from "../../../shared/components/content/RichTextEditor";
import type {RichDocument} from "../../../shared/components/content/richText";
import {useState} from "react";
import {Trash2} from "lucide-react";
import {AccessibleModal} from "./AccessibleModal";
import {Badge} from "../../../shared/components/ui/Badge";
import {Input} from "../../../shared/components/ui/Input";
import {JalaliDateInput} from '../../../shared/components/ui/JalaliDateInput';
import {Btn,Field,inputCls} from './CrmUIKit';
import {formatFaMoney,formatFaNumber,type ContractRecord} from '../lib/commercialDomain';

export type ContractDetailField={key:string;label:string;type:string;read_only?:boolean;value_source?:string;required?:boolean;unit?:string;min?:number;max?:number;options?:Record<string,string>};
export type ContractDetailSchema={layout?:ContractLayout;required_roles?:string[];fixed_roles?:string[];editable_roles?:string[];default_add_role?:string;default_owner_role?:string;version:number;ownership_enabled?:boolean;signature_roles?:string[];role_definitions?:import("../lib/dealBehavior").PartyRoleDefinition[];review_fields?:string[];sections:Array<{key:string;title:string;fields:ContractDetailField[]}>;party_fields:ContractDetailField[];party_roles:Record<string,string>;payment_methods:Record<string,string>};
export type ContractPayment={title:string;amount:string;due_date:string;method:string;reference?:string;bank?:string;account?:string;payer?:string;payee?:string;condition?:string};
export type ContractIdentity={id:number;identity:Record<string,string>};
const representationKeys=new Set(["representation_type","representative_name","representative_national_code","representation_document"]);

export function ContractFields({fields,values,onChange,locked,documents,onDocumentChange,readOnlyFields=[],groupRepresentation=false}:{documents?:Record<string,RichDocument>;onDocumentChange?:(key:string,doc:RichDocument,text:string)=>void;fields:ContractDetailField[];values:Record<string,string>;onChange:(value:Record<string,string>)=>void;locked:boolean;readOnlyFields?:string[];groupRepresentation?:boolean}){
 const renderField=(field:ContractDetailField)=>{const currentValue=values[field.key]||'';const aliases:Record<string,string>={SELF:'',COMPANY_REPRESENTATIVE:'REPRESENTATION'};const value=field.key==='representation_type'?(aliases[currentValue]??currentValue):currentValue;return <div key={field.key} className={field.type==='textarea'?'md:col-span-2':''}>
  {locked&&field.type==='textarea'&&onDocumentChange?<div className="space-y-2"><p className="text-sm text-muted-foreground">{field.label}</p><RichTextContent document={documents?.[field.key]} text={values[field.key]||'ثبت نشده'}/></div>:locked||field.read_only||readOnlyFields.includes(field.key)?<div className="space-y-1 rounded-lg bg-secondary/40 p-3"><div className="text-sm text-muted-foreground">{field.label}{(field.read_only||readOnlyFields.includes(field.key))&&!locked?(field.key==='ownership_share'||field.key==='share'&&field.label.includes('درصد')?' · از درصدهای انتقال':' · از اطلاعات ملک'):''}</div><p className="whitespace-pre-wrap break-words text-sm leading-7">{field.type==='date' && values[field.key]?new Date(`${values[field.key]}T12:00:00`).toLocaleDateString('fa-IR'):field.type==='select'?(field.options?.[value]||value||'ثبت نشده'):values[field.key]||'ثبت نشده'}</p></div>:
   field.type==='date'?<JalaliDateInput label={field.label} value={values[field.key]||''} onChange={value=>onChange({...values,[field.key]:value})}/>:
   field.type==='select'?<Field label={field.label}><UnifiedSelect aria-label={field.label} value={value} onChange={event=>onChange({...values,[field.key]:event.target.value})} className={inputCls}><option value="">{field.key==='representation_type'?'انتخاب اختیار (اختیاری)':'انتخاب کنید'}</option>{Object.entries(field.options||{}).map(([key,label])=><option key={key} value={key}>{label}</option>)}</UnifiedSelect></Field>:
   field.type==='textarea'&&onDocumentChange?<div className="space-y-2"><h4 className="text-sm font-semibold text-foreground">{field.label}</h4><RichTextEditor label={field.label} document={documents?.[field.key]} text={values[field.key]||''} disabled={locked} onChange={(doc,text)=>onDocumentChange(field.key,doc,text)}/></div>:
   <Field label={field.label}>{field.type==='textarea'?<textarea aria-label={field.label} value={values[field.key]||''} onChange={event=>onChange({...values,[field.key]:event.target.value})} maxLength={10000} rows={3} className={`${inputCls} resize-y`}/>:
   field.unit==='تومان'?<Input isPrice ariaLabel={field.label} value={values[field.key]||''} onChange={value=>onChange({...values,[field.key]:value})} className={inputCls}/>:<input aria-label={field.label} value={values[field.key]??''} inputMode={['integer','decimal','postal'].includes(field.type)?'decimal':undefined} maxLength={500} onChange={event=>onChange({...values,[field.key]:event.target.value})} className={inputCls}/>}</Field>}</div>};
 const visibleFields=fields.filter(field=>field.key!=="birth_date");
 const ordinaryFields=groupRepresentation?visibleFields.filter(field=>!representationKeys.has(field.key)):visibleFields;
 const representationFields=groupRepresentation?fields.filter(field=>representationKeys.has(field.key)):[];
 return <div className="grid gap-4 md:grid-cols-2">{ordinaryFields.map(renderField)}{representationFields.length?<fieldset className="form-section space-y-4 rounded-xl border border-border bg-secondary/20 p-4 md:col-span-2"><legend className="px-2 text-sm font-bold">نماینده، ولی، قیم یا وکیل در همین قرارداد</legend><p className="text-sm leading-6 text-muted-foreground">این اطلاعات فقط برای همین قرارداد ثبت می‌شود و به پروندهٔ اشخاص اضافه نمی‌شود.</p><div className="grid gap-4 md:grid-cols-2">{representationFields.map(renderField)}</div></fieldset>:null}</div>;
}

export function ContractDetailsSection({section,schema,details,setDetails,locked,busy,onSave,documents,onDocumentChange}:{documents?:Record<string,RichDocument>;onDocumentChange?:(key:string,doc:RichDocument,text:string)=>void;section:string;schema?:ContractDetailSchema|null;details:Record<string,string>;setDetails:(value:Record<string,string>)=>void;locked:boolean;busy:boolean;onSave:()=>void}){
 const group=schema?.sections.find(item=>item.key===section);
 if(group && !group.fields.length)return null;
 if(!group)return <p className="text-sm text-muted-foreground">در حال دریافت تعریف فرم قرارداد…</p>;
 return <section className="space-y-5 rounded-xl border p-4 bg-card"><div><h3 className="font-bold">{group.title}</h3><p className="mt-2 text-sm leading-7 text-muted-foreground">اطلاعات مربوط به همین قرارداد را بررسی کنید؛ موارد نامرتبط را خالی بگذارید. تغییر این بخش، اطلاعات اصلی ملک را عوض نمی‌کند.</p></div><ContractFields fields={group.fields} values={details} onChange={setDetails} locked={locked} documents={documents} onDocumentChange={onDocumentChange}/>{!locked?<Btn disabled={busy} onClick={onSave}>ذخیره {group.title}</Btn>:null}</section>;
}

export function ContractPayments({rows,setRows,schema,locked,busy,onSave,showSave=true}:{showSave?:boolean;rows:ContractPayment[];setRows:(rows:ContractPayment[])=>void;schema?:ContractDetailSchema|null;locked:boolean;busy:boolean;onSave:()=>void}){
 const methods=schema?.payment_methods||{};
 function update(index:number,key:string,value:string){setRows(rows.map((row,i)=>i===index?{...row,[key]:value}:row));}
 return <section className="space-y-4 rounded-xl border bg-card p-4"><h3 className="font-bold">برنامه پرداخت‌ها</h3><p className="text-sm leading-7 text-muted-foreground">برای هر قسط یا پرداخت یک ردیف ثبت کنید. این برنامه، ثبت دریافت وجه یا تسویه حساب نیست. مبلغ‌ها به تومان هستند.</p>
 {!rows.length?<p className="rounded-lg bg-secondary p-3 text-sm text-muted-foreground">هنوز پرداختی در برنامه تعریف نشده است.</p>:null}
 {rows.map((row,index)=><fieldset key={index} className="form-section space-y-3 rounded-xl border p-4 bg-card"><legend className="px-2 text-sm font-bold">پرداخت {formatFaNumber(index+1)}{locked?` · ${row.title}`:''}</legend>
 {locked?<dl className="grid gap-3 text-sm md:grid-cols-2">{Object.entries({عنوان:row.title,'مبلغ':formatFaMoney(row.amount),'سررسید':row.due_date?new Date(`${row.due_date}T12:00:00`).toLocaleDateString('fa-IR'):'ثبت نشده','روش':methods[row.method]||'ثبت نشده','پرداخت‌کننده':row.payer,'دریافت‌کننده':row.payee,'بانک / شعبه':row.bank,'حساب / شبا':row.account,'شماره چک / پیگیری':row.reference,'شرط پرداخت':row.condition}).map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words leading-7">{value||'ثبت نشده'}</dd></div>)}</dl>:
 <><div className="grid gap-x-4 gap-y-5 md:grid-cols-3">
 {[['title','عنوان پرداخت'],['amount','مبلغ (تومان)'],['payer','پرداخت‌کننده'],['payee','دریافت‌کننده'],['bank','بانک / شعبه'],['account','حساب / شبا'],['reference','شماره چک / پیگیری']].map(([key,label])=><Field key={key} label={label}>{key==='amount'?<Input isPrice ariaLabel={`${label} ${index+1}`} value={row.amount} onChange={value=>update(index,'amount',value)} className={inputCls}/>:<input aria-label={`${label} ${index+1}`} value={row[key as keyof ContractPayment]||''} onChange={event=>update(index,key,event.target.value)} inputMode={key==='amount'?'numeric':undefined} maxLength={500} className={inputCls}/>}</Field>)}
 <JalaliDateInput label={`سررسید پرداخت ${index+1}`} value={row.due_date} onChange={value=>update(index,'due_date',value)}/>
 <Field label="روش پرداخت"><UnifiedSelect aria-label={`روش پرداخت ${index+1}`} value={row.method} onChange={event=>update(index,'method',event.target.value)} className={inputCls}><option value="">انتخاب کنید</option>{Object.entries(methods).map(([key,label])=><option key={key} value={key}>{label}</option>)}</UnifiedSelect></Field>
 </div><Field label="شرط پرداخت"><textarea aria-label={`شرط پرداخت ${index+1}`} value={row.condition||''} onChange={event=>update(index,'condition',event.target.value)} rows={2} maxLength={10000} className={`${inputCls} resize-y`}/></Field><Btn color="light" disabled={busy} onClick={()=>setRows(rows.filter((_,i)=>i!==index))}>حذف ردیف {formatFaNumber(index+1)}</Btn></>}
 </fieldset>)}
 {!locked?<div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy||!schema||rows.length>=100} onClick={()=>setRows([...rows,{title:'',amount:'',due_date:'',method:''}])}>افزودن پرداخت</Btn>{showSave?<Btn disabled={busy} onClick={onSave}>ذخیره برنامه پرداخت‌ها</Btn>:null}</div>:null}
 </section>;
}

export function ContractPartiesDetails({contract,schema,identities,locked,busy,onSave,onRemove}:{contract:ContractRecord;schema?:ContractDetailSchema|null;identities:ContractIdentity[];locked:boolean;busy:boolean;onSave:(rows:ContractIdentity[])=>Promise<unknown>;onRemove:(partyId:number)=>Promise<boolean>}){
 const [editing,setEditing]=useState<ContractIdentity|null>(null);
 const [representationOnly,setRepresentationOnly]=useState(false);
 const [error,setError]=useErrorState("");
 const [pendingRemovals,setPendingRemovals]=useState<number[]>([]);
 if(!schema)return null;
 const parties=[...(contract.parties||[])].sort((left,right)=>{
  const rank=(role:string)=>(schema.fixed_roles||[]).includes(role)?0:1;
  return rank(left.party_role)-rank(right.party_role);
 });
 async function save(){
  if(!editing)return;
  setError("");
  const identity=editing.identity;
  const type=identity.representation_type;
  const hasAuthority=Boolean(type&&type!=="SELF");
  if(representationOnly&&hasAuthority&&["representative_name","representative_national_code","representation_document"].some(key=>!identity[key]?.trim())){
   setError("نام، کد ملی و مشخصات مدرک اختیار نماینده، ولی، قیم یا وکیل را کامل کنید.");return;
  }
  if(representationOnly&&!hasAuthority&&["representative_name","representative_national_code","representation_document"].some(key=>identity[key]?.trim())){
   setError("نوع اختیار را برای اطلاعات نماینده، ولی، قیم یا وکیل انتخاب کنید.");return;
  }
  if(await onSave(identities.map(row=>row.id===editing.id?editing:row)))setEditing(null);
  else setError("ذخیره انجام نشد؛ دوباره تلاش کنید.");
 }
 async function saveRemovals(){
  setError("");
  for(const partyId of pendingRemovals){
   if(!await onRemove(partyId)){setError("ذخیره حذف‌ها کامل نشد؛ موارد باقی‌مانده هنوز حذف نشده‌اند.");return;}
   setPendingRemovals(current=>current.filter(id=>id!==partyId));
  }
 }
 return <section className="space-y-2">
 {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
 {parties.map(party=>{const row=identities.find(item=>item.id===party.id);const roleLabel=schema.party_roles[party.party_role]||'طرف قرارداد';const propertyOwner=(schema.fixed_roles||[]).includes(party.party_role);return <div key={party.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm bg-card">
 <div className="flex min-w-0 flex-wrap items-center gap-2"><Badge label={roleLabel} variant="muted" size="comfortable"/><strong className="text-base font-bold">{row?.identity.full_name||party.contact_name}</strong>{row?.identity.person_type==='LEGAL'?<span className="text-muted-foreground">شخص حقوقی</span>:null}{propertyOwner||row?.identity.share?<span className="text-muted-foreground">{schema.ownership_enabled&&contract.ownership?.transfers.length?'سهم مورد انتقال':propertyOwner?'سهم مالکیت':'سهم'}: {row?.identity.share||'ثبت نشده در اطلاعات ملک'}</span>:null}</div>
 <div className="flex flex-wrap items-center gap-2">{propertyOwner?<Badge label="طرف ثابت ملک" variant="muted"/>:null}{party.signature_status==='SIGNED'?<Badge label="امضا شده" variant="success"/>:null}{pendingRemovals.includes(party.id)?<Badge label="حذفِ ذخیره‌نشده" variant="warning"/>:null}
 <Btn color="light" disabled={busy||!row} onClick={()=>{if(row){setRepresentationOnly(false);setEditing({...row,identity:{...row.identity}});setError("");}}}>{locked?'مشاهده مشخصات':'ویرایش مشخصات'}</Btn>{schema.party_fields.some(field=>representationKeys.has(field.key))?<Btn color="light" disabled={busy||!row} onClick={()=>{if(row){setRepresentationOnly(true);setEditing({...row,identity:{...row.identity}});setError("");}}}>{locked?'مشاهده نماینده/ولی/قیم/وکیل':row?.identity.representation_type&&row.identity.representation_type!=='SELF'?'ویرایش نماینده/ولی/قیم/وکیل':'ثبت نماینده/ولی/قیم/وکیل'}</Btn>:null}{!locked&&!(schema.fixed_roles||[]).includes(party.party_role)?(pendingRemovals.includes(party.id)?<Btn color="light" size="compact" disabled={busy} onClick={()=>setPendingRemovals(current=>current.filter(id=>id!==party.id))}>لغو حذف</Btn>:<Btn color="light" size="compact" disabled={busy} onClick={()=>setPendingRemovals(current=>[...current,party.id])} aria-label={`حذف ${roleLabel}`} title={`حذف ${roleLabel}`}><Trash2 size="1.125rem" aria-hidden="true"/></Btn>):null}</div>
 </div>;})}
 {pendingRemovals.length&&!locked?<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"><p className="text-sm">حذف طرف‌ها هنوز ذخیره نشده است؛ با بستن یا تازه‌سازی قرارداد، این تغییر اعمال نمی‌شود.</p><Btn disabled={busy} onClick={saveRemovals}>ذخیره حذف‌ها ({pendingRemovals.length})</Btn></div>:null}
 <AccessibleModal open={!!editing} title={representationOnly?'نماینده، ولی، قیم یا وکیل':locked?'مشخصات شخص در قرارداد':'ویرایش مشخصات شخص در قرارداد'} subtitle={editing?.identity.full_name} onClose={()=>{if(!busy)setEditing(null);}} closeOnBackdrop={false}>
 <div className="space-y-5"><p className="text-sm leading-7 text-muted-foreground">نقش معامله (مثل خریدار یا فروشنده) از نوع شخص و اختیار نمایندگی جداست. اطلاعات این فرم فقط برای همین قرارداد ذخیره می‌شود و پرونده اصلی شخص تغییر نمی‌کند.</p>
 {editing?<ContractFields fields={representationOnly?schema.party_fields.filter(field=>representationKeys.has(field.key)):schema.party_fields.filter(field=>!representationKeys.has(field.key))} values={editing.identity} onChange={identity=>setEditing({...editing,identity})} locked={locked||busy} groupRepresentation readOnlyFields={schema.ownership_enabled||(schema.fixed_roles||[]).includes(contract.parties.find(party=>party.id===editing.id)?.party_role||'')?['share']:[]}/>:null}
 {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
 <div className="flex flex-wrap gap-2">{!locked?<Btn disabled={busy} onClick={save}>ذخیره مشخصات شخص</Btn>:null}<Btn color="light" disabled={busy} onClick={()=>setEditing(null)}>{locked?'بستن':'انصراف'}</Btn></div></div>
 </AccessibleModal></section>;
}
