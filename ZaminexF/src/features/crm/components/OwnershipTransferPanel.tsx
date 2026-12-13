import { useErrorState } from '../../../shared/lib/useErrorState';
import {useEffect, useState} from "react";
import {UnifiedSelect} from "../../../shared/components/ui/UnifiedSelect";
import {Input} from "../../../shared/components/ui/Input";
import {Btn, Field, inputCls} from "./CrmUIKit";

type Owner = {contact:number; name?:string; share_percent:string|null};
export type TransferRow = {from_party:number; to_party:number; share_percent:string};
export type OwnershipSummary = {
 party_names?:Record<string,string>; ready?:boolean; applied?:boolean; error?:string; transfers:TransferRow[];
 before:Owner[]; after:Owner[]; changed_at?:string; contract_number?:string;
};
type Party = {id:number;contact:number; contact_name?:string; party_role:string};
const fa = (value:string|number) => String(value).replace(/[0-9]/g, digit=>"۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

export function OwnershipSnapshot({ownership}:{ownership:OwnershipSummary}) {
 const names=new Map([...ownership.before,...ownership.after].map(row=>[row.contact,row.name||"نام ثبت نشده"]));
 return <div className="space-y-3"><div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-right text-sm"><caption className="p-3 text-right font-bold">{ownership.applied?"مالکیت قبل و بعد از انتقال":"پیش‌نمایش مالکیت پس از قطعی‌سازی"}</caption><thead><tr className="border-b bg-secondary"><th scope="col" className="p-3">شخص</th><th scope="col" className="p-3">قبل</th><th scope="col" className="p-3">بعد</th></tr></thead><tbody>{[...names].map(([id,name])=>{
 const before=ownership.before.find(row=>row.contact===id),after=ownership.after.find(row=>row.contact===id);
 return <tr key={id} className="border-b last:border-0"><th scope="row" className="p-3 font-medium">{name}</th><td className="p-3">{before?.share_percent==null?(before?"نامشخص":"۰٪"):`${fa(before.share_percent)}٪`}</td><td className="p-3">{ownership.ready||ownership.applied?`${fa(after?.share_percent||"0")}٪`:"در انتظار تنظیم انتقال"}</td></tr>;
 })}</tbody></table></div>{ownership.transfers.length?<div className="space-y-2 rounded-xl border p-3 bg-card"><p className="text-sm font-bold">تخصیص درصد از هر انتقال‌دهنده به هر گیرنده</p><ul className="space-y-2 text-sm">{ownership.transfers.map((row,index)=><li key={index}>از {ownership.party_names?.[String(row.from_party)]||`انتساب ${fa(row.from_party)}`} به {ownership.party_names?.[String(row.to_party)]||`انتساب ${fa(row.to_party)}`}، {fa(row.share_percent)}٪ از کل ملک</li>)}</ul></div>:null}</div>;
}

export function OwnershipTransferPanel({ownership,ownershipPolicy,parties,locked,busy,onSave,onDirtyChange,onAddSource,sourceRoleLabels,version=0,contractStatus}:{ownership:OwnershipSummary;ownershipPolicy?:{from_roles:string[];to_roles:string[]};parties:Party[];locked:boolean;busy:boolean;version?:number;contractStatus?:string;onSave:(rows:TransferRow[],version:number)=>Promise<boolean>;onDirtyChange:(dirty:boolean)=>void;onAddSource?:(contact:number,role:string)=>Promise<boolean>;sourceRoleLabels?:Record<string,string>}) {
 const sellers=parties.filter(p=>ownershipPolicy?.from_roles.includes(p.party_role)), buyers=parties.filter(p=>ownershipPolicy?.to_roles.includes(p.party_role));
 const blank=():TransferRow=>{const source=sellers.length===1?sellers[0]:undefined;const targets=buyers.filter(p=>p.contact!==source?.contact);return {from_party:source?.id||0,to_party:targets.length===1?targets[0].id:0,share_percent:""};};
 const [sourceContact,setSourceContact]=useState("");
 const [sourceRole,setSourceRole]=useState(ownershipPolicy?.from_roles[0]||"");
 const availableOwners=ownership.before.filter(owner=>!sellers.some(p=>p.contact===owner.contact&&p.party_role===sourceRole));
 const [initial,setInitial]=useState(()=>ownership.transfers.length?ownership.transfers.map(row=>({...row})):[blank()]);
 const [rows,setRows]=useState(initial),[error,setError]=useErrorState("");
 const dirty=JSON.stringify(rows)!==JSON.stringify(initial);
 const sourceRows=JSON.stringify(ownership.transfers.length?ownership.transfers:[blank()]);
 const marker=JSON.stringify({sourceRows,before:ownership.before,parties:parties.map(p=>[p.contact,p.party_role])});
 const [serverMarker,setServerMarker]=useState(marker),[baseVersion,setBaseVersion]=useState(version);
 const conflict=dirty&&serverMarker!==marker;
 useEffect(()=>{
  if(!dirty){setRows(current=>JSON.stringify(current)===sourceRows?current:JSON.parse(sourceRows));setInitial(current=>JSON.stringify(current)===sourceRows?current:JSON.parse(sourceRows));setServerMarker(marker);setBaseVersion(version);}
  else if(serverMarker===marker)setBaseVersion(version);
 },[dirty,sourceRows,marker,version,serverMarker]);
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false);},[dirty,onDirtyChange]);
 const change=(index:number,update:Partial<TransferRow>)=>setRows(current=>current.map((row,i)=>{
  if(i!==index)return row;
  const next={...row,...update};
  const seller=sellers.find(p=>p.id===next.from_party),buyer=buyers.find(p=>p.id===next.to_party);
  return seller&&buyer&&seller.contact===buyer.contact?{...next,to_party:0}:next;
 }));
 if(contractStatus==="FINALIZED"&&!ownership.applied)return <section aria-label="انتقال درصد مالکیت" className="space-y-4 rounded-xl border border-border bg-card p-4">
  <h3 className="font-bold">سابقه انتقال مالکیت</h3>
  <div role="status" className="space-y-2 rounded-xl border bg-secondary p-4 text-sm leading-7">
   <p>این قرارداد قطعی است، اما سابقه‌ای از انتقال خودکار مالکیت برای آن ثبت نشده است.</p>
   <p className="text-muted-foreground">جدول سهم قبل و بعد برای این قرارداد در دسترس نیست. برای مشاهده مالکان فعلی، جزئیات ملک را بررسی کنید.</p>
  </div>
 </section>;
 return <section aria-label="انتقال درصد مالکیت" className="space-y-4 rounded-xl border border-border bg-card p-4">
  <h3 className="font-bold">{ownership.applied?"انتقال مالکیت ثبت‌شده":"انتقال درصد مالکیت در انتقال"}</h3>
  <p className="text-sm leading-7 text-muted-foreground">درصدها از کل ملک محاسبه می‌شوند. ذخیره این بخش مالکیت را تغییر نمی‌دهد؛ انتقال با قطعی‌سازی مدیرکل انجام می‌شود. برای گیرنده حساب یا دسترسی ایجاد نمی‌شود.</p>
  {ownership.error?<p className="text-sm text-destructive">{ownership.error}</p>:null}
  <OwnershipSnapshot ownership={ownership}/>
  {!locked?<>
   <p className="text-sm leading-7 text-muted-foreground">پس از ذخیره، فقط مالکان دارای سهم واگذاری در طرف فروشنده باقی می‌مانند. سهم قبلی مالکِ خریدار حفظ می‌شود و به امضای فروشندگی نیاز ندارد؛ مگر اینکه واقعاً سهمی به شخص دیگری واگذار کند.</p>
   {onAddSource?<div className="space-y-3 rounded-xl border bg-card p-3">
    <p className="text-sm font-bold">افزودن واگذارکننده از مالکان فعلی</p>
    {(ownershipPolicy?.from_roles.length||0)>1?<Field label="نقش واگذارکننده"><UnifiedSelect aria-label="نقش واگذارکننده" className={inputCls} disabled={busy||dirty} value={sourceRole} onChange={event=>{setSourceRole(event.target.value);setSourceContact("");}}>{ownershipPolicy?.from_roles.map(role=><option key={role} value={role}>{sourceRoleLabels?.[role]||"واگذارکننده"}</option>)}</UnifiedSelect></Field>:null}
    <Field label="مالک واگذارکننده"><UnifiedSelect aria-label="مالک واگذارکننده" className={inputCls} disabled={busy||dirty||!availableOwners.length} value={sourceContact} onChange={event=>setSourceContact(event.target.value)}><option value="">{availableOwners.length?"انتخاب مالک":"همه مالکان در فهرست واگذارکنندگان هستند"}</option>{availableOwners.map(owner=><option key={owner.contact} value={owner.contact}>{owner.name||"نام ثبت نشده"}</option>)}</UnifiedSelect></Field>
    {dirty?<p className="text-sm text-muted-foreground">پیش از افزودن مالک، درصدهای فعلی را ذخیره کنید.</p>:null}
    <Btn color="light" disabled={busy||dirty||!sourceRole||!availableOwners.some(owner=>owner.contact===Number(sourceContact))} onClick={async()=>{setError("");try{if(await onAddSource(Number(sourceContact),sourceRole))setSourceContact("");else setError("مالک به واگذارکنندگان افزوده نشد؛ دوباره تلاش کنید.");}catch{setError("مالک به واگذارکنندگان افزوده نشد؛ دوباره تلاش کنید.");}}}>افزودن مالک به انتقال‌دهندگان</Btn>
   </div>:null}
   {rows.map((row,index)=><div key={index} className="grid items-end gap-x-4 gap-y-5 rounded-xl border p-3 lg:grid-cols-[1fr_1fr_1fr_auto] bg-card">
    <Field label="از انتقال‌دهنده"><UnifiedSelect aria-label={`انتقال‌دهنده ${fa(index+1)}`} className={inputCls} value={String(row.from_party||"")} disabled={busy} onChange={event=>change(index,{from_party:Number(event.target.value)})}><option value="">انتخاب انتقال‌دهنده</option>{sellers.map(p=><option key={p.id} value={p.id}>{p.contact_name}</option>)}</UnifiedSelect></Field>
    <Field label="به گیرنده"><UnifiedSelect aria-label={`گیرنده ${fa(index+1)}`} className={inputCls} value={String(row.to_party||"")} disabled={busy} onChange={event=>change(index,{to_party:Number(event.target.value)})}><option value="">انتخاب گیرنده</option>{buyers.filter(p=>p.contact!==sellers.find(seller=>seller.id===row.from_party)?.contact).map(p=><option key={p.id} value={p.id}>{p.contact_name}</option>)}</UnifiedSelect></Field>
    <Field label="درصد از کل ملک"><Input ariaLabel={`درصد انتقال از کل ملک ${fa(index+1)}`} value={row.share_percent} readOnly={busy} onChange={value=>change(index,{share_percent:value})}/></Field>
    <Btn color="light" disabled={busy} onClick={()=>setRows(current=>current.filter((_,i)=>i!==index))} aria-label={`حذف انتقال ${fa(index+1)}`}>حذف ردیف</Btn>
   </div>)}
   {dirty?<p role="status" className="text-sm text-muted-foreground">تغییرات انتقال ذخیره نشده‌اند؛ جدول بالا مربوط به نسخه ذخیره‌شده است.</p>:null}
   {conflict?<div role="alert" className="space-y-2 text-sm text-destructive"><p>درصدها یا مالکان روی سرور تغییر کرده‌اند؛ ردیف‌های شما حفظ شده‌اند. برای ادامه، نسخه ثبت‌شده را بارگذاری و دوباره بررسی کنید.</p><Btn color="light" disabled={busy} onClick={()=>{const next=JSON.parse(sourceRows);setRows(next);setInitial(next);setServerMarker(marker);setBaseVersion(version);}}>بارگذاری درصدهای ثبت‌شده و کنارگذاشتن ویرایش‌ها</Btn></div>:null}
   {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
   <div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy||rows.length>=100} onClick={()=>setRows(current=>[...current,blank()])}>افزودن ردیف انتقال</Btn><Btn disabled={busy||conflict||!rows.length||rows.some(row=>!row.from_party||!row.to_party||!row.share_percent.trim()||sellers.find(p=>p.id===row.from_party)?.contact===buyers.find(p=>p.id===row.to_party)?.contact)} onClick={async()=>{setError("");try{if(await onSave(rows,baseVersion))setInitial(rows.map(row=>({...row})));else setError("درصدهای انتقال ذخیره نشد؛ اطلاعات را اصلاح و دوباره تلاش کنید.");}catch{setError("درصدهای انتقال ذخیره نشد؛ دوباره تلاش کنید.");}}}>ذخیره درصدهای انتقال</Btn></div>
  </>:ownership.applied?<p className="text-sm text-muted-foreground">مالکیت طبق این سابقه ثبت شده است؛ عرضه مجدد را کارشناس با فایل تازه انجام می‌دهد.</p>:<p className="text-sm text-muted-foreground">پس از اولین امضا، درصدهای انتقال قابل ویرایش نیستند.</p>}
 </section>;
}

export function OwnershipHistory({events}:{events:OwnershipSummary[]}) {
 if(!events.length)return null;
 return <section aria-label="تاریخچه انتقال مالکیت" className="space-y-4"><h3 className="font-bold">تاریخچه انتقال مالکیت</h3>{events.map((event,index)=><article key={`${event.contract_number}-${index}`} className="space-y-3 rounded-xl border p-4 bg-card"><p className="text-sm font-semibold">قرارداد {event.contract_number} · {event.changed_at?new Date(event.changed_at).toLocaleString("fa-IR"):"زمان ثبت نشده"}</p><OwnershipSnapshot ownership={{...event,applied:true}}/></article>)}</section>;
}
