import { useErrorState } from "../../../shared/lib/useErrorState";
import {printCrmContent} from "../lib/printCrmContent";
import {useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';
import type {Row} from '../types';

export function printViewingSheet(viewings:Row[],title:string){
 const doc=document.implementation.createHTMLDocument();
 const add=(tag:string,text:string,parent:HTMLElement=doc.body)=>{const node=doc.createElement(tag);node.textContent=text;parent.appendChild(node);return node;};

 add('p','تیک‌های این برگه کاغذی هستند؛ پس از بازگشت، نتیجه هر فایل را جداگانه در سیستم ثبت کنید.');
 for(const [index,viewing] of viewings.entries()){
  const card=add('article','');add('h2',`${index+1}. ${viewing.property_file_title || 'فایل عرضه'}`,card);
  add('p',`کد فایل: ${viewing.property_file_card?.id ?? '—'} · شماره بازدید: ${viewing.id}`,card);
  add('p',`زمان بازدید: ${new Date(viewing.scheduled_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}`,card);
  add('p',`نشانی: ${viewing.property_address || 'ثبت نشده؛ ........................................'}`,card);
  add('p',`مسئول: ${viewing.assigned_to_name || '—'} · شماره هماهنگی: ${viewing.coordination_phone || 'ثبت نشده؛ ........................'}`,card);
  add('p','□ مورد پسند     □ بدون تمایل     □ انجام نشد     □ هنوز تصمیم نگرفته',card);
  add('p','یادداشت:',card);add('div','',card).className='notes';
 }
 return printCrmContent(doc.body,`برگه بازدید — ${title}`);
}

export function ViewingPrintSheet({viewings,title}:{viewings:Row[];title:string}){
 const [open,setOpen]=useState(false);const [ids,setIds]=useState<string[]>([]);const [error,setError]=useErrorState('');
 const eligible=viewings.filter(item=>item.result!=='CANCELLED');
 const selected=eligible.filter(item=>ids.includes(String(item.id)));
 return <><section aria-label="چاپ برگه بازدیدها" className="rounded-2xl border bg-secondary/30 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-bold">چاپ بازدیدها</h3><p className="mt-1 text-sm text-muted-foreground">بازدیدهای این نوبت را انتخاب کنید و برگه همراه با جای تیک و یادداشت بگیرید.</p></div><Btn size="comfortable" color="info" disabled={!eligible.length} onClick={()=>{setIds(eligible.filter(item=>!item.completed_at).map(item=>String(item.id)));setError('');setOpen(true);}}>چاپ برگه بازدیدها</Btn></div></section>
 <AccessibleModal open={open} onClose={()=>setOpen(false)} closeOnBackdrop={false} title="انتخاب بازدیدها برای چاپ" maxWidthClass="max-w-3xl">
 <div className="space-y-4"><p>بازدیدهای همراه این نوبت را انتخاب کنید؛ برگه شامل نشانی، زمان، جای تیک و یادداشت هر ملک است.</p>
 <div className="flex gap-2"><Btn color="light" onClick={()=>setIds(eligible.map(item=>String(item.id)))}>انتخاب همه</Btn><Btn color="light" onClick={()=>setIds([])}>پاک‌کردن انتخاب</Btn></div>
 <div className="max-h-96 space-y-2 overflow-auto">{eligible.map(item=><label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3"><input type="checkbox" checked={ids.includes(String(item.id))} onChange={event=>setIds(current=>event.target.checked?[...current,String(item.id)]:current.filter(id=>id!==String(item.id)))}/><span>{item.property_file_title} · {new Date(item.scheduled_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</span></label>)}</div>
 {error?<p role="alert">{error}</p>:null}<Btn size="comfortable" disabled={!selected.length} onClick={async()=>{try{await printViewingSheet(selected,title);}catch{setError('چاپ باز نشد؛ دوباره تلاش کنید.');}}}>چاپ بازدیدهای انتخاب‌شده ({selected.length.toLocaleString('fa-IR')})</Btn>
 </div></AccessibleModal></>;
}
