import {usePermissions} from '../../../shared/lib/permissions';
import { useErrorState } from "../../../shared/lib/useErrorState";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {Search,UserRound,ChevronLeft} from "lucide-react";
import {AccessibleModal} from "./AccessibleModal";
import {Btn,inputCls} from "./CrmUIKit";
import {apiFetch,apiErrorMessage,readJson} from "../../../shared/lib/apiClient";
import type {Row} from "../types";

export function ContractContactPicker({open,csrfToken,onClose,onSelect,subtitle}:{subtitle?:string;open:boolean;csrfToken:string;onClose:()=>void;onSelect:(person:Row)=>void}){
 const {can}=usePermissions();
 const canViewContacts=can('contact.view');
 const readable=useRef(false);
 const [search,setSearch]=useState("");
 const [rows,setRows]=useState<Row[]>([]);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useErrorState("");
 const [page,setPage]=useState(1);
 const [hasNext,setHasNext]=useState(false);
 const [retry,setRetry]=useState(0);
 useLayoutEffect(()=>{
  readable.current=open&&canViewContacts;
  setSearch("");setPage(1);setRows([]);setHasNext(false);setLoading(false);setError("");
  return ()=>{readable.current=false;};
 },[open,canViewContacts]);
 useEffect(()=>{
  if(!open||!canViewContacts)return;
  const controller=new AbortController();
  setLoading(true);setError("");
  const timer=window.setTimeout(async()=>{
   try{
    if(!readable.current||controller.signal.aborted)return;
    const query=new URLSearchParams({search:search.trim(),page:String(page),page_size:"5"});
    const response=await apiFetch(`/crm/api/contacts/?${query}`,{signal:controller.signal,notifyErrors:false},csrfToken);
    const body=await readJson(response,{notifyErrors:false});
    if(!response.ok)throw new Error(apiErrorMessage(body,"دریافت اشخاص ناموفق بود."));
    if(controller.signal.aborted||!readable.current)return;
    setRows(Array.isArray(body)?body:body.results||[]);setHasNext(Boolean(body.next));
   }catch(value){if(!controller.signal.aborted&&readable.current){setRows([]);setError(value instanceof Error?value.message:"دریافت اشخاص ناموفق بود.");}}
   finally{if(!controller.signal.aborted&&readable.current)setLoading(false);}
  },250);
  return ()=>{window.clearTimeout(timer);controller.abort();};
 },[open,canViewContacts,search,page,csrfToken,retry]);
 if(!canViewContacts)return null;
 return <AccessibleModal open={open} title="انتخاب از اشخاص" subtitle={subtitle||"شخص موردنظر را پیدا کنید؛ اطلاعات موجود او به فرم قرارداد منتقل می‌شود."} onClose={onClose}>
 <div className="space-y-4">
 <div className="relative"><Search size="1.1875rem" aria-hidden="true" className="pointer-events-none absolute right-3 top-3 text-muted-foreground"/><input autoComplete="off" aria-label="جست‌وجوی اشخاص" placeholder="نام، کد ملی یا شماره موبایل…" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} className={`${inputCls} pr-10`}/></div>
 <div aria-live="polite" aria-busy={loading} className="min-h-48 space-y-2">
 {loading?<p className="py-12 text-center text-sm text-muted-foreground">در حال دریافت اشخاص…</p>:error?<div role="alert" className="space-y-3 rounded-xl border p-4 bg-card"><p className="text-sm text-destructive">{error}</p><Btn color="light" onClick={()=>setRetry(value=>value+1)}>تلاش دوباره</Btn></div>:rows.length?rows.map(person=><button type="button" key={person.id} onClick={()=>{if(readable.current)onSelect(person);}} className="flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-card p-4 text-right transition-colors hover:border-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
 <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"><UserRound size="1.3125rem" aria-hidden="true"/></span>
 <span className="min-w-0 flex-1"><strong className="block break-words text-sm">{person.full_name}</strong><span className="mt-1 block text-xs leading-6 text-muted-foreground">کد ملی: {person.national_code||"ثبت نشده"} · تماس: {(person.phones||[]).map((phone:Row)=>phone.phone).join("، ")||"ثبت نشده"}</span></span><ChevronLeft size="1.125rem" aria-hidden="true" className="shrink-0 text-muted-foreground"/>
 </button>):<p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground bg-card">شخصی پیدا نشد؛ نام یا شماره دیگری را جست‌وجو کنید.</p>}
 </div>
 <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"><Btn color="light" onClick={onClose}>انصراف</Btn><div className="flex items-center gap-2"><Btn color="light" disabled={loading||page===1} onClick={()=>setPage(value=>value-1)}>قبلی</Btn><span className="text-xs text-muted-foreground">صفحه {page.toLocaleString("fa-IR")}</span><Btn color="light" disabled={loading||!!error||!hasNext} onClick={()=>setPage(value=>value+1)}>بعدی</Btn></div></div>
 </div>
 </AccessibleModal>;
}
