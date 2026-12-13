import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import type {ContractLayout} from "../lib/contractLayout";
import {RichTextEditor} from "../../../shared/components/content/RichTextEditor";
import type {RichDocument} from "../../../shared/components/content/richText";
import {useEffect,useState} from 'react';
import {AccessibleModal} from './AccessibleModal';
import {ActionError} from './ActionError';
import {Btn,Field,inputCls} from './CrmUIKit';
import {useLoad} from '../lib/useCrmLoad';
import {post,patch} from '../lib/crmApi';

type TemplateRow={section_templates?:Record<string,string>;layout?:ContractLayout;deal_type:number;deal_type_name:string;id:number|null;title:string;body:string;body_document?:RichDocument;is_active:boolean;default_title:string;default_body:string};
const catalog='/crm/api/contract-templates/catalog/';
export function ContractTemplatesManager({csrfToken,onClose,onSaved,embedded=false}:{csrfToken:string;onClose:()=>void;onSaved:()=>void;embedded?:boolean}){
 const {data,error,loading,reload}=useLoad([catalog],csrfToken);
 const rows:TemplateRow[]=Array.isArray(data[catalog])?data[catalog]:[];
 const [type,setType]=useState('');
 const [sectionTemplates,setSectionTemplates]=useState<Record<string,string>>({});
 const [bodyDocument,setBodyDocument]=useState<RichDocument|Record<string,never>>({});
 const [title,setTitle]=useState('');const [body,setBody]=useState('');const [active,setActive]=useState(true);
 const [busy,setBusy]=useState(false);const [actionError,setActionError]=useErrorState('');const setMessage=useToastFeedback();const [dirty,setDirty]=useState(false);
 const selected=rows.find(row=>String(row.deal_type)===type);
 useEffect(()=>{if(!type && rows.length)setType(String(rows[0].deal_type));},[rows,type]);
 useEffect(()=>{if(!selected)return;setSectionTemplates(selected.section_templates||{});setTitle(selected.title||'');setBody(selected.body||'');setBodyDocument(selected.body_document||{});setActive(selected.is_active);setDirty(false);},[selected]);
 async function save(){if(!selected||busy)return;setBusy(true);setActionError('');setMessage('');try{
  const payload={deal_type:selected.deal_type,title,body,body_document:bodyDocument,section_templates:sectionTemplates,is_active:active};
  if(selected.id)await patch(csrfToken,`/crm/api/contract-templates/${selected.id}/`,payload);else await post(csrfToken,'/crm/api/contract-templates/',payload);
  await reload();setDirty(false);setMessage('الگوی عمومی ذخیره شد؛ متن قراردادهای قبلی تغییر نکرد.');onSaved();
 }catch(e){setActionError(e instanceof Error?e.message:'ذخیره الگو انجام نشد.');}finally{setBusy(false);}}
 const content=<div className="space-y-4">
 <p className="text-sm leading-7 text-muted-foreground">این متن، بندهای عمومی نوع معامله است. مبلغ، تاریخ، اقساط، سهم‌ها و توافق‌های ویژه را در خود قرارداد وارد کنید. مدیریت الگو فقط برای مدیرکل است؛ تغییر الگو به قراردادهای قبلی سرایت نمی‌کند.</p>
 <ActionError message={error||actionError}/>
 {loading?<p role="status">در حال دریافت الگوها…</p>:null}
 <Field label="نوع معامله"><UnifiedSelect aria-label="نوع معامله الگوی عمومی" disabled={busy||dirty} value={type} onChange={e=>{setType(e.target.value);setMessage('');setActionError('');}} className={inputCls}><option value="">انتخاب کنید</option>{rows.map(row=><option key={row.deal_type} value={row.deal_type}>{row.deal_type_name}</option>)}</UnifiedSelect></Field>
 {selected?<><div className="flex flex-wrap items-center gap-3"><span className="text-sm text-muted-foreground">{selected.id?'الگوی ثبت‌شده':'هنوز الگویی ثبت نشده است'}</span>{selected.default_body?<Btn color="light" disabled={busy} onClick={()=>{setTitle(selected.default_title);setBody(selected.default_body);setBodyDocument({});setDirty(true);}}>قرار دادن متن پایه در ویرایشگر</Btn>:null}</div>
 <Field label="عنوان الگو"><input aria-label="عنوان الگوی عمومی" value={title} onChange={e=>{setTitle(e.target.value);setDirty(true);}} maxLength={200} className={inputCls}/></Field>
 <div className="space-y-2"><p className="text-sm font-medium">متن بندهای عمومی</p><RichTextEditor label="متن الگوی عمومی" document={bodyDocument} text={body} disabled={busy} onChange={(doc,text)=>{setBodyDocument(doc);setBody(text);setDirty(true);}}/></div>
 <section className="space-y-3 border-t pt-4"><h3 className="font-bold">متن بخش‌های مخصوص این نوع معامله</h3><p className="text-sm leading-7 text-muted-foreground">جای‌خالی‌ها هنگام تکمیل قرارداد از اطلاعات فرم پر می‌شوند. نام داخل دو آکولاد را تغییر ندهید؛ متن اطراف آن قابل ویرایش است.</p>
 {selected.layout?.sections.map(section=><details key={section.key} className="rounded-xl border p-4 bg-card"><summary className="cursor-pointer font-semibold">{section.title}</summary><div className="mt-4 space-y-3"><Field label={`متن آماده ${section.title}`}><textarea aria-label={`متن آماده ${section.title}`} value={sectionTemplates[section.key]??section.template} rows={7} disabled={busy} maxLength={20000} onChange={event=>{setSectionTemplates(current=>({...current,[section.key]:event.target.value}));setDirty(true);}} className={`${inputCls} resize-y font-normal leading-8`}/></Field><p className="text-xs text-muted-foreground">برای افزودن جای‌خالی، روی عنوان آن بزنید:</p><div className="flex flex-wrap gap-2">{section.fields.map(field=><Btn key={field.key} color="light" disabled={busy} onClick={()=>{setSectionTemplates(current=>({...current,[section.key]:(current[section.key]??section.template)+" {{"+field.key+"}}"}));setDirty(true);}}>{field.label}</Btn>)}</div><Btn color="light" disabled={busy} onClick={()=>{setSectionTemplates(current=>{const next={...current};delete next[section.key];return next;});setDirty(true);}}>بازگرداندن متن پایه این بخش</Btn></div></details>)}
 </section>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={e=>{setActive(e.target.checked);setDirty(true);}}/>استفاده خودکار برای قراردادهای جدید این نوع معامله</label>
 <p className="text-sm text-muted-foreground">متن پایه قابل ویرایش است؛ پیش از استفاده نهایی آن را با شرایط کسب‌وکار و بررسی حقوقی خود تطبیق دهید.</p></>:null}
 {dirty?<p role="status" className="text-sm text-amber-700 dark:text-amber-300">تغییرات ذخیره نشده‌اند؛ برای تغییر نوع معامله ابتدا ذخیره یا لغو کنید.</p>:null}
 <div className="flex flex-wrap gap-2 border-t pt-4"><Btn disabled={busy||!selected||!title.trim()||!body.trim()} onClick={save}>ذخیره الگوی عمومی</Btn><Btn color="light" disabled={busy} onClick={()=>{setDirty(false);if(embedded){setTitle(selected?.title||'');setBody(selected?.body||'');setBodyDocument(selected?.body_document||{});setSectionTemplates(selected?.section_templates||{});setActive(selected?.is_active??true);}else onClose();}}>{embedded?'لغو تغییرات':dirty?'لغو تغییرات و بستن':'بستن'}</Btn></div>
 </div>;
 return embedded?content:<AccessibleModal open title="الگوهای شرایط عمومی قرارداد" onClose={()=>{if(!busy && !dirty)onClose();}} closeOnBackdrop={false} maxWidthClass="max-w-4xl">{content}</AccessibleModal>;
}
