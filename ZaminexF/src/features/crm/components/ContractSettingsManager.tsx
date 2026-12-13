import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import { useErrorState } from "../../../shared/lib/useErrorState";
import {RichTextContent} from "../../../shared/components/content/RichTextContent";
import {ContractReview} from "./ContractReview";
import {printCrmContent} from "../lib/printCrmContent";
import type {ContractDetailSchema} from "./ContractDetailsForm";
import { persianStatus } from "../../../shared/components/ui/StatusBadge";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {useEffect,useState,useRef} from "react";
import {RichTextEditor} from "../../../shared/components/content/RichTextEditor";
import type {RichDocument} from "../../../shared/components/content/richText";
import {ContractStructureEditor} from "./ContractStructureEditor";
import {ContractFamilySection} from "./ContractFamilySection";
import {Btn,Field,inputCls} from "./CrmUIKit";
import {ActionError} from "./ActionError";
import {AccessibleModal} from "./AccessibleModal";
import {useLoad} from "../lib/useCrmLoad";
import {post} from "../lib/crmApi";
import type {ContractLayout} from "../lib/contractLayout";

type Version={result_only?:boolean;preview_schema?:ContractDetailSchema;id:number;number:number;status:string;revision:number;layout:ContractLayout;general_terms:{title?:string;body?:string;body_document?:RichDocument}};
type TypeRow={deal_type:number;deal_type_name:string;versions:Version[]};
const catalog="/crm/api/contract-templates/catalog/";
const clone=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
export function ContractSettingsManager({csrfToken}:{csrfToken:string}){
 const {data,error,loading,reload}=useLoad([catalog],csrfToken);
 const rows:TypeRow[]=Array.isArray(data[catalog])?data[catalog]:[];
 const [type,setType]=useState("");
 const [versionId,setVersionId]=useState("");
 const [draft,setDraft]=useState<Version|null>(null);
 const [dirty,setDirty]=useState(false);
 const [busy,setBusy]=useState(false);
 const [actionError,setActionError]=useErrorState("");
 const setMessage=useToastFeedback();
 const [tab,setTab]=useState("structure");
 const [preview,setPreview]=useState(false);
 const [previewText,setPreviewText]=useState(false);
 const previewRef=useRef<HTMLDivElement>(null);
 const selected=rows.find(row=>String(row.deal_type)===type);
 const version=selected?.versions?.find(row=>String(row.id)===versionId);
 useEffect(()=>{if(!type&&rows.length)setType(String(rows[0].deal_type));},[rows,type]);
 useEffect(()=>{if(selected?.versions?.length&&!selected.versions.some(row=>String(row.id)===versionId))setVersionId(String(selected.versions[0].id));},[selected,versionId]);
 useEffect(()=>{if(version){setDraft(clone(version));setDirty(false);setActionError("");}},[version]);
 useEffect(()=>{
  if(!dirty)return;
  const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
  window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
 },[dirty]);
 function changeLayout(layout:ContractLayout){setDraft(current=>current?{...current,layout}:current);setDirty(true);setMessage("");}
 async function save(){
  if(!draft||busy)return;
  setBusy(true);setActionError("");setMessage("");
  try{
   const saved=await post(csrfToken,"/crm/api/contract-templates/configuration/",{version_id:draft.id,revision:draft.revision,result_only:Boolean(draft.result_only),layout:draft.layout,general_terms:draft.general_terms});
   setDraft(saved);setDirty(false);await reload();setMessage("تنظیمات همین نسخه ذخیره شد؛ قراردادهای ثبت‌شده تغییر نکردند.");
  }catch(reason){setActionError(reason instanceof Error?reason.message:"ذخیره تنظیمات انجام نشد.");}
  finally{setBusy(false);}
 }
 return <div className="space-y-5">
 <p className="text-sm leading-7 text-muted-foreground">نوع معامله و نسخه را انتخاب کنید. بخش‌ها، فیلدها و متن هر نسخه جداگانه قابل ویرایش‌اند؛ تغییرات برای قراردادهای تازه‌ای است که از همان نسخه ساخته می‌شوند.</p>
 <ActionError message={error||actionError}/>
 <div className="grid gap-x-4 gap-y-5 md:grid-cols-2"><Field label="نوع معامله"><UnifiedSelect aria-label="نوع معامله تنظیمات قرارداد" disabled={busy||dirty} value={type} onChange={event=>{setType(event.target.value);setVersionId("");setDraft(null);setMessage("");setTab("structure");}} className={inputCls}><option value="">انتخاب کنید</option>{rows.map(row=><option key={row.deal_type} value={row.deal_type}>{row.deal_type_name}</option>)}</UnifiedSelect></Field>
 <Field label="نسخه معامله"><UnifiedSelect aria-label="نسخه تنظیمات قرارداد" disabled={busy||dirty} value={versionId} onChange={event=>{setVersionId(event.target.value);setMessage("");setTab("structure");}} className={inputCls}><option value="">انتخاب نسخه</option>{selected?.versions?.map(row=><option key={row.id} value={row.id}>نسخه {row.number.toLocaleString("fa-IR")} · {persianStatus(row.status)}</option>)}</UnifiedSelect></Field></div>
 {loading?<p role="status">در حال دریافت تنظیمات…</p>:null}
 {selected&&!selected.versions?.length?<p className="rounded-xl border p-4 text-sm text-muted-foreground bg-card">برای این نوع معامله نسخه‌ای ثبت نشده است؛ ابتدا نسخه معامله را تعریف کنید.</p>:null}
 {draft?<><label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-secondary/20 p-4"><input type="checkbox" aria-label="فقط ثبت نتیجه" className="mt-1 size-4 accent-primary" checked={Boolean(draft.result_only)} disabled={busy} onChange={event=>{setDraft({...draft,result_only:event.target.checked});setDirty(true);setMessage("");setPreview(false);}}/><span><span className="block font-semibold">فقط ثبت نتیجه</span><span className="mt-1 block text-sm leading-7 text-muted-foreground">با روشن‌کردن این گزینه، برای هر قرار فقط موفق یا ناموفق بودن و توضیحات ثبت می‌شود. برای دریافت اطلاعات کامل قرارداد و چاپ، گزینه را خاموش کنید.</span></span></label>
 {!draft.result_only?<><div role="tablist" aria-label="بخش‌های تنظیمات قرارداد" className="flex flex-wrap gap-2 border-b pb-3">{[["structure","تب‌ها و فیلدها"],...(draft.layout.document?[]:[["general","بندهای عمومی"]])].map(([key,label])=><button type="button" key={key} role="tab" aria-selected={tab===key} onClick={()=>setTab(key)} className={`rounded-xl border px-4 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring ${tab===key?"bg-primary text-primary-foreground":"bg-card hover:bg-secondary"}`}>{label}{dirty?" ·":""}</button>)}</div>
 {tab==="structure"?<ContractStructureEditor layout={draft.layout} onChange={changeLayout} disabled={busy}/>:<section className="space-y-4"><Field label="عنوان بندهای عمومی"><input aria-label="عنوان بندهای عمومی نسخه" value={draft.general_terms.title||""} maxLength={200} disabled={busy} onChange={event=>{setDraft({...draft,general_terms:{...draft.general_terms,title:event.target.value}});setDirty(true);}} className={inputCls}/></Field><RichTextEditor label="متن بندهای عمومی نسخه" document={draft.general_terms.body_document} text={draft.general_terms.body||""} disabled={busy} onChange={(document,text)=>{setDraft(current=>current?{...current,general_terms:{...current.general_terms,body:text,body_document:document}}:current);setDirty(true);}}/></section>}
 </>:<p className="text-sm text-muted-foreground">فرم و متن قرارداد حفظ می‌شوند و با خاموش‌کردن این گزینه دوباره در دسترس‌اند.</p>}
 {dirty?<p role="status" className="text-sm text-amber-700 dark:text-amber-300">تغییرات ذخیره نشده‌اند؛ برای تغییر نوع یا نسخه ابتدا ذخیره یا لغو کنید.</p>:null}
 <div className="flex flex-wrap gap-2 border-t pt-4"><Btn disabled={busy||!dirty} onClick={save}>ذخیره تنظیمات این نسخه</Btn><Btn color="light" disabled={busy||!dirty} onClick={()=>{if(version)setDraft(clone(version));setDirty(false);setActionError("");}}>لغو تغییرات</Btn>{!draft.result_only?<Btn color="light" disabled={busy} onClick={()=>setPreview(true)}>پیش‌نمایش فرم</Btn>:null}</div>
 <AccessibleModal open={preview} title="پیش‌نمایش بخش‌های قرارداد" subtitle={selected?.deal_type_name} onClose={()=>setPreview(false)} maxWidthClass="max-w-4xl"><div className="space-y-4"><p className="text-sm text-muted-foreground">نمایش آزمایشی است؛ اطلاعاتی در قرارداد ثبت نمی‌شود.</p>{draft.layout.document?<div className="flex flex-wrap gap-2"><Btn color="light" onClick={()=>setPreviewText(!previewText)}>{previewText?"نمایش فرم پویا":"نمایش متن کامل قرارداد"}</Btn>{previewText?<Btn color="light" onClick={async()=>{try{if(previewRef.current)await printCrmContent(previewRef.current,"پیش‌نمایش مبایعه نامه");}catch(reason){setActionError(reason instanceof Error?reason.message:"چاپ انجام نشد.");}}}>چاپ پیش‌نمایش</Btn>:null}</div>:null}
 {previewText&&draft.preview_schema&&draft.layout.document?<div ref={previewRef}><ContractReview contract={{id:0,deal:0,version:draft.number,contract_number:"پیش‌نمایش",status:"DRAFT",details_schema:{...draft.preview_schema,layout:draft.layout},general_terms_snapshot:draft.general_terms,parties:(draft.preview_schema.required_roles||[]).map((role,index)=>({id:index,contact:0,party_role:role,contact_name:"ثبت نشده",identity_snapshot:{},signature_status:"PENDING"}))}}/></div>:draft.layout.sections.map(section=>draft.layout.shared_articles&&section.placement==="financial"?<section key={section.key} className="space-y-3 rounded-xl border p-4 bg-card"><h3 className="font-bold">{section.title}</h3><p className="text-sm text-muted-foreground">فیلدهای مالی از نوع معامله می‌آیند؛ برنامه پرداخت‌ها هنگام تکمیل قرارداد ثبت می‌شود.</p><RichTextContent document={draft.layout.shared_articles.financial.body_document} text={draft.layout.shared_articles.financial.body}/></section>:<ContractFamilySection key={section.key} section={section} details={{}} onChange={()=>{}} locked busy={false} onSave={()=>{}}/>)}</div></AccessibleModal>
 </>:null}
 </div>;
}
