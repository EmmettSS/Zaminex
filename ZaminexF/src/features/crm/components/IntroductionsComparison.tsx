import { useErrorState } from "../../../shared/lib/useErrorState";
import {printCrmContent} from "../lib/printCrmContent";
import {IntroductionActions} from "./IntroductionActions";
import {AccessibleModal} from "./AccessibleModal";
import {useMemo,useState,useRef} from 'react';
import {Btn} from './CrmUIKit';
import {PropertyFileDetailModal} from '../../propertyFiles/components/PropertyFileDetailModal';
import {useLoad} from '../lib/useCrmLoad';
import {comparisonFeatures,uniqueIntroducedFiles} from '../lib/introductionComparison';
import {formatFaMoney,formatFaNumber} from '../lib/commercialDomain';
import type {Row,CrmNavigate} from '../types';

function ComparisonFileChoice({file,checked,disabled,onChange}:{file:Row;checked:boolean;disabled:boolean;onChange:(checked:boolean)=>void}){
 return <label className={`flex min-h-16 items-center gap-3 rounded-xl border bg-card p-4 focus-within:ring-2 focus-within:ring-ring ${checked?'border-primary ring-1 ring-primary':'border-border'} ${disabled?'cursor-not-allowed opacity-60':'cursor-pointer hover:border-primary'}`}>
  <input className="h-5 w-5 shrink-0 cursor-inherit accent-primary" aria-label={file.title} type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>
  <strong className="text-base">{file.title}</strong>
 </label>;
}

export function IntroductionsComparison({introductions,csrfToken,navigate,onChanged}:{introductions:Row[];csrfToken:string;navigate:CrmNavigate;onChanged?:(message:string)=>Promise<unknown>}){
 const tableRef=useRef<HTMLTableElement>(null);
 const [printError,setPrintError]=useErrorState("");
 const [open,setOpen]=useState(false);
 const [ids,setIds]=useState<string[]>([]);
 const [detailId,setDetailId]=useState<string|null>(null);
 const files=useMemo(()=>uniqueIntroducedFiles(introductions),[introductions]);
 const selected=files.filter(file=>ids.includes(String(file.id)));
 const urls=open && selected.length>=2?selected.map(file=>`/property-files/api/property-files/explore/${file.id}/`):[];
 const loaded=useLoad(urls,csrfToken,[introductions.map(item=>`${item.id}:${item.version}`).join('|')]);
 const ready=urls.length>=2 && !loaded.loading && !loaded.error && urls.every(url=>loaded.data[url]);
 const featureData=ready?comparisonFeatures(urls.map(url=>loaded.data[url] as Row)):{rows:[],baselineId:null};
 const baseline=selected.find(file=>String(file.id)===featureData.baselineId);
 const basic:Array<[string,(file:Row)=>string]>=[
  ['نوع معامله',file=>file.dealTypeDisplay||'ثبت نشده'],
  ['نوع ملک',file=>file.propertyType||'ثبت نشده'],
  ['محدوده',file=>[file.city,file.district].filter(Boolean).join('، ')||'ثبت نشده'],
  ['متراژ',file=>file.area==null?'ثبت نشده':`${formatFaNumber(file.area)} متر`],
  ['مبلغ فروش',file=>formatFaMoney(file.salePrice)],
  ['ودیعه',file=>formatFaMoney(file.deposit)],
  ['اجاره ماهانه',file=>formatFaMoney(file.monthlyRent)],
 ];
 return <section className="rounded-2xl border bg-secondary/30 p-4" aria-label="مقایسه فایل‌های معرفی‌شده">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-bold">مقایسه فایل‌ها</h3><p className="mt-1 text-sm text-muted-foreground">دو یا سه فایل معرفی‌شده را برای مقایسه مشخصات و امکانات انتخاب کنید.</p></div><Btn color="light" size="comfortable" disabled={files.length<2} ariaExpanded={open} onClick={()=>setOpen(true)}>مقایسه فایل‌ها</Btn></div>
  {files.length<2?<p className="mt-2 text-sm text-muted-foreground">برای مقایسه حداقل دو معرفی باز لازم است؛ معرفی‌های بسته و بدون علاقه نمایش داده نمی‌شوند.</p>:null}
  <AccessibleModal open={open && !detailId} title="مقایسه فایل‌های معرفی‌شده" subtitle="معرفی‌های باز، با بازخورد علاقه‌مند یا بدون بازخورد، قابل انتخاب‌اند؛ ویژگی‌های ثبت‌شده کنار هم نمایش داده می‌شوند." maxWidthClass="max-w-6xl" closeOnBackdrop={false} onClose={()=>setOpen(false)}>
  <div className="space-y-4">
   {files.length<2?<p role="status" className="text-sm text-muted-foreground">برای مقایسه حداقل دو معرفی باز لازم است؛ معرفی‌های بسته و بدون علاقه نمایش داده نمی‌شوند.</p>:null}
   <fieldset className="max-h-96 overflow-y-auto"><legend className="mb-3 font-semibold">انتخاب فایل‌های معرفی‌شده؛ حداکثر سه فایل</legend><div className="grid gap-3 md:grid-cols-3">{files.map(file=><ComparisonFileChoice key={file.id} file={file} checked={ids.includes(String(file.id))} disabled={!ids.includes(String(file.id)) && selected.length>=3} onChange={checked=>setIds(current=>checked?[...current,String(file.id)]:current.filter(id=>id!==String(file.id)))}/>)}</div></fieldset>
   {printError?<p role="alert">{printError}</p>:null}
   {selected.length<2?<p className="text-sm text-muted-foreground">حداقل دو فایل معرفی‌شده انتخاب کنید.</p>:<>
    <Btn color="info" size="comfortable" disabled={!ready} onClick={async()=>{try{if(tableRef.current)await printCrmContent(tableRef.current,"مقایسه فایل‌های معرفی‌شده",true);setPrintError("");}catch{setPrintError("چاپ مقایسه باز نشد؛ دوباره تلاش کنید.");}}}>چاپ مقایسه</Btn>
    <div className="max-h-[65vh] overflow-auto rounded-xl border bg-card"><table ref={tableRef} className="w-full min-w-[40rem] border-collapse text-right text-base"><caption className="sr-only">مقایسه مشخصات فعلی فایل‌های معرفی‌شده</caption><thead className="sticky top-0 z-10 bg-card"><tr><th scope="col" className="border-b p-3">مشخصات</th>{selected.map(file=><th scope="col" key={file.id} className="min-w-44 border-b p-3"><div className="space-y-2">{file.imageUrl?<img src={file.imageUrl} alt={file.title} width={160} height={120} className="aspect-[4/3] w-32 rounded-lg object-contain" loading="lazy"/>:null}<p>{file.title}</p><Btn color="light" onClick={()=>setDetailId(String(file.id))}>جزئیات فایل</Btn></div></th>)}</tr></thead><tbody>{basic.map(([label,value])=><tr key={label}><th scope="row" className="border-b p-3 font-medium">{label}</th>{selected.map(file=><td key={file.id} className="border-b p-3">{value(file)}</td>)}</tr>)}{ready?featureData.rows.map(row=><tr key={row.key}><th scope="row" className="border-b p-3 font-medium">{row.label}</th>{selected.map(file=><td key={file.id} className={`border-b p-3 ${row.values[String(file.id)]==='دارد'?'text-emerald-700 dark:text-emerald-300':row.values[String(file.id)]==='ندارد'?'text-rose-700 dark:text-rose-300':''}`}>{row.values[String(file.id)]||'ثبت نشده'}</td>)}</tr>):null}<tr><th scope="row" className="border-b p-3 font-medium">بازخورد فعلی</th>{selected.map(file=><td key={file.id} className="border-b p-3">{file.interest==="INTERESTED"?"علاقه‌مند":"بدون بازخورد"}</td>)}</tr><tr data-print-hidden><th scope="row" className="p-3 align-top font-medium">نظر متقاضی</th>{selected.map(file=><td key={file.id} className="p-3 align-top"><IntroductionActions introduction={file.introduction} csrfToken={csrfToken} feedbackOnly onChanged={async message=>{await onChanged?.(message);}}/></td>)}</tr></tbody></table></div>
    {loaded.error?<div role="alert" className="space-y-2"><p>ویژگی‌های فایل‌ها دریافت نشد؛ این وضعیت به معنی نداشتن امکانات نیست.</p><Btn color="light" onClick={loaded.reload}>تلاش دوباره دریافت ویژگی‌ها</Btn></div>:!ready?<p role="status">در حال دریافت ویژگی‌ها و امکانات فایل‌ها…</p>:<div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{baseline?`ترتیب ویژگی‌ها بر اساس اطلاعات ثبت‌شدهٔ «${baseline.title}» است.`:'ویژگی یا امکانی برای این فایل‌ها ثبت نشده است.'} مقدار صریح دارد/ندارد از «ثبت نشده» جداست.</p><Btn color="light" onClick={loaded.reload}>به‌روزرسانی ویژگی‌ها</Btn></div>}
   </>}
  </div>
  </AccessibleModal>
  {detailId?<PropertyFileDetailModal propertyFileId={detailId} navigate={navigate} readOnly onClose={()=>setDetailId(null)}/>:null}
 </section>;
}
