import {richDocument,richText} from "../../../shared/components/content/richText";
import {replaceRichTokens} from "../lib/contractLayout";
import {RichTextEditor} from "../../../shared/components/content/RichTextEditor";
import {contractValueSources} from "../lib/contractSourceValues";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {useState} from "react";
import {ArrowUp,ArrowDown,Plus,Trash2} from "lucide-react";
import {AccessibleModal} from "./AccessibleModal";
import {Btn,Field,inputCls} from "./CrmUIKit";
import type {ContractLayout,ContractLayoutSection} from "../lib/contractLayout";
import type {ContractDetailField} from "./ContractDetailsForm";

const sharedKeys=["parties","subject","financial"] as const;
const kinds=[["text","متن کوتاه"],["textarea","متن چندخطی"],["date","تاریخ"],["integer","عدد صحیح"],["decimal","عدد اعشاری"],["postal","کدپستی"],["select","انتخابی"]];
function key(prefix:string){return prefix+"_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);}
function moved<T>(rows:T[],index:number,delta:number){const copy=[...rows];const target=index+delta;if(target<0||target>=copy.length)return rows;[copy[index],copy[target]]=[copy[target],copy[index]];return copy;}
export function ContractStructureEditor({layout,onChange,disabled=false}:{layout:ContractLayout;onChange:(layout:ContractLayout)=>void;disabled?:boolean}){
 const [removing,setRemoving]=useState<{section:number;field?:number}|null>(null);
 const [editingOptions,setEditingOptions]=useState<{section:number;field:number;text:string}|null>(null);
 function changeSection(index:number,patch:Partial<ContractLayoutSection>){onChange({...layout,sections:layout.sections.map((section,i)=>i===index?{...section,...patch}:section)});}
 function changeField(sectionIndex:number,index:number,patch:Partial<ContractDetailField>){const section=layout.sections[sectionIndex];changeSection(sectionIndex,{fields:section.fields.map((field,i)=>i===index?{...field,...patch}:field)});}
 function remove(){
  if(!removing)return;
  const section=layout.sections[removing.section];
  if(removing.field===undefined)onChange({...layout,sections:layout.sections.filter((_,i)=>i!==removing.section)});
  else{
   const field=section.fields[removing.field];
   const document=section.template_document?replaceRichTokens(section.template_document,(token,key)=>key===field.key?'':token):undefined;
   changeSection(removing.section,{template_document:document,fields:section.fields.filter((_,i)=>i!==removing.field),template:section.template.replace(new RegExp("{{\\s*"+field.key+"\\s*}}","g"),"")});
  }
  setRemoving(null);
 }
 function updateShared(article:typeof sharedKeys[number],patch:Partial<NonNullable<ContractLayout['shared_articles']>['parties']>){
  if(!layout.shared_articles)return;
  const value={...layout.shared_articles[article],...patch};
  onChange({...layout,shared_articles:{...layout.shared_articles,[article]:value},
   ...(article==='parties'&&layout.document?{document:{...layout.document,party_title:value.title}}:{}),
   ...(article==='financial'?{financial_title:value.title}:{}),
   sections:layout.sections.map(section=>section.placement===article?{...section,title:value.title}:section)});
 }
 return <div className="space-y-5">
 <div className="rounded-xl bg-secondary/50 p-4 text-sm leading-7">{layout.shared_articles?"طرفین، موضوع و بخش مالی ساختار مشترک دارند؛ شماره و جایگاه هرکدام تابع نوع قرارداد است. اینجا عنوان و توضیح آن‌ها را تنظیم کنید. بقیه ماده‌ها پویا هستند.":layout.document?"هر ماده یک بخش پویاست؛ عنوان، ترتیب، محل نمایش، فیلدها و متن آن را همین‌جا تنظیم کنید. آثار قرارداد هم مانند بقیه مواد است و تب ویژه بندهای عمومی ندارد.":"سه تب اول «اطلاعات قرارداد»، «طرفین» و «موضوع قرارداد» مشترک‌اند. بخش‌های مخصوص این نسخه را پایین تنظیم کنید. بندهای عمومی، پیوست‌ها و بازبینی در انتهای فرم باقی می‌مانند."}</div>
 {layout.document?<section className="grid gap-x-4 gap-y-5 rounded-xl border p-4 bg-card"><Field label="عنوان روی قرارداد"><input aria-label="عنوان روی قرارداد" value={layout.document.title} disabled={disabled} onChange={event=>onChange({...layout,document:{...layout.document!,title:event.target.value}})} className={inputCls}/></Field>{!layout.shared_articles?<Field label="عنوان ماده طرفین"><input aria-label="عنوان ماده طرفین" value={layout.document.party_title} disabled={disabled} onChange={event=>onChange({...layout,document:{...layout.document!,party_title:event.target.value}})} className={inputCls}/></Field>:null}<Field label="متن گواهی چاپی"><textarea aria-label="متن گواهی چاپی" value={layout.document.witness_statement} disabled={disabled} onChange={event=>onChange({...layout,document:{...layout.document!,witness_statement:event.target.value}})} className={inputCls}/></Field><Field label="عنوان محل امضای کارشناس"><input aria-label="عنوان محل امضای کارشناس" value={layout.document.expert_title||""} disabled={disabled} onChange={event=>onChange({...layout,document:{...layout.document!,expert_title:event.target.value}})} className={inputCls}/></Field></section>:null}
 {layout.shared_articles?<div className="space-y-4">{sharedKeys.map((article,index)=><section key={article} className="space-y-4 rounded-xl border bg-card p-4"><h3 className="font-bold">{layout.shared_articles![article].title}</h3><Field label="عنوان ماده"><input aria-label={`عنوان ماده ${index+1}`} value={layout.shared_articles![article].title} maxLength={100} disabled={disabled} onChange={event=>updateShared(article,{title:event.target.value})} className={inputCls}/></Field><RichTextEditor label={`توضیح ماده ${index+1}`} text={layout.shared_articles![article].body} document={layout.shared_articles![article].body_document} disabled={disabled} onChange={(document,text)=>updateShared(article,{body:text,body_document:document})}/></section>)}</div>:null}
 {!layout.shared_articles?<section aria-labelledby="financial-tab-settings" className="space-y-4 rounded-xl border bg-card p-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="financial-tab-settings" className="font-bold">تب مالی قرارداد</h3><span className="rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground">بعد از موضوع قرارداد</span></div>
 <Field label="نام نمایشی تب مالی"><input aria-label="عنوان تب مالی" aria-describedby="financial-tab-help" value={layout.financial_title} disabled={disabled} maxLength={100} onChange={event=>onChange({...layout,financial_title:event.target.value})} className={inputCls}/></Field>
 <p id="financial-tab-help" className="text-sm leading-7 text-muted-foreground">این نام بالای فرم قرارداد نمایش داده می‌شود؛ مثلاً «ثمن معامله و نحوه پرداخت» برای فروش یا «ودیعه و اجاره‌بها» برای اجاره.</p>
 <div className="space-y-1 border-t pt-3 text-sm leading-7"><p>مبلغ و نحوه پرداخت هنگام تکمیل هر قرارداد وارد می‌شوند.</p><p className="text-muted-foreground">فیلدهای مالی این نسخه در تعریف نوع معامله تعیین شده‌اند و در این صفحه قابل تغییر نیستند.</p></div>
 </section>:null}
 <div className="space-y-1"><h3 className="font-bold">بخش‌های اختصاصی این نسخه</h3><p className="text-sm leading-7 text-muted-foreground">هر بخش زیر یک تب جدا در قرارداد می‌سازد؛ می‌توانید عنوان، فیلدها و متن آماده آن را تنظیم کنید یا نمایش آن را داخل موضوع قرارداد قرار دهید.</p></div>
 {layout.sections.map((section,si)=>layout.shared_articles&&section.placement?null:<details key={section.key} open className="rounded-xl border bg-card p-4">
 <summary className="cursor-pointer font-bold">بخش اختصاصی {(si+1).toLocaleString("fa-IR")} · {section.title||"بخش بدون عنوان"}</summary>
 <div className="mt-4 space-y-4">
 <div className="flex flex-wrap items-end gap-2"><div className="min-w-48 flex-1"><Field label="نام بخش"><input aria-label={`نام بخش ${si+1}`} value={section.title} maxLength={100} disabled={disabled} onChange={event=>changeSection(si,{title:event.target.value})} className={inputCls}/></Field></div>
 <Btn color="light" disabled={disabled||si===0||Boolean(layout.shared_articles&&layout.sections[si-1]?.placement)} onClick={()=>onChange({...layout,sections:moved(layout.sections,si,-1)})} aria-label={`بخش ${si+1} بالاتر`}><ArrowUp size="1rem"/></Btn><Btn color="light" disabled={disabled||si===layout.sections.length-1} onClick={()=>onChange({...layout,sections:moved(layout.sections,si,1)})} aria-label={`بخش ${si+1} پایین‌تر`}><ArrowDown size="1rem"/></Btn><Btn color="light" disabled={disabled||layout.sections.length<=1} onClick={()=>setRemoving({section:si})}>حذف بخش</Btn></div>
 {layout.document&&!layout.shared_articles?<Field label="محل نمایش بخش"><UnifiedSelect aria-label={`محل نمایش بخش ${si+1}`} value={section.placement||"separate"} disabled={disabled} onChange={event=>changeSection(si,{placement:event.target.value==="separate"?undefined:event.target.value as "subject"|"financial"})} className={inputCls}><option value="separate">تب مستقل</option><option value="subject">موضوع قرارداد</option><option value="financial">شرایط مالی</option></UnifiedSelect></Field>:null}
 {!layout.document?<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={section.placement==="subject"} disabled={disabled} onChange={event=>changeSection(si,{placement:event.target.checked?"subject":undefined})}/>نمایش داخل موضوع قرارداد، به‌جای تب مستقل</label>:null}
 <div className="space-y-3">{section.fields.map((field,fi)=><div key={field.key} className="space-y-3 rounded-xl border bg-secondary/20 p-3">
 <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2"><Field label="عنوان فیلد"><input aria-label={`عنوان فیلد ${si+1}-${fi+1}`} value={field.label} disabled={disabled} maxLength={200} onChange={event=>changeField(si,fi,{label:event.target.value})} className={inputCls}/></Field><Field label="نوع ورودی"><UnifiedSelect aria-label={`نوع فیلد ${si+1}-${fi+1}`} value={field.type} disabled={disabled} onChange={event=>changeField(si,fi,{type:event.target.value,...(event.target.value==="select"?{options:field.options||{"گزینه اول":"گزینه اول"}}:{})})} className={inputCls}>{kinds.map(([value,label])=><option key={value} value={value}>{label}</option>)}</UnifiedSelect></Field></div>
 {layout.document?<Field label="منبع مقدار فیلد"><UnifiedSelect aria-label={`منبع فیلد ${si+1}-${fi+1}`} value={field.value_source||"manual"} disabled={disabled} onChange={event=>{const updated={...field};if(event.target.value==="manual")delete updated.value_source;else updated.value_source=event.target.value;changeField(si,fi,updated);}} className={inputCls}><option value="manual">ورود در همین فرم</option>{Object.entries(contractValueSources).map(([key,label])=><option key={key} value={key}>{label}</option>)}</UnifiedSelect></Field>:null}
 <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(field.required)} disabled={disabled} onChange={event=>changeField(si,fi,{required:event.target.checked})}/>تکمیل این فیلد الزامی است</label>
 {["integer","decimal"].includes(field.type)?<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={field.unit==="تومان"} disabled={disabled} onChange={event=>changeField(si,fi,{unit:event.target.checked?"تومان":undefined})}/>مبلغ به تومان</label>:null}
 {field.type==="select"?<Btn color="light" disabled={disabled} onClick={()=>setEditingOptions({section:si,field:fi,text:Object.values(field.options||{}).join("\n")})}>ویرایش گزینه‌ها ({Object.keys(field.options||{}).length})</Btn>:null}
 <div className="mr-auto flex gap-1"><Btn color="light" disabled={disabled||fi===0} aria-label={`فیلد ${si+1}-${fi+1} بالاتر`} onClick={()=>changeSection(si,{fields:moved(section.fields,fi,-1)})}><ArrowUp size="1rem"/></Btn><Btn color="light" disabled={disabled||fi===section.fields.length-1} aria-label={`فیلد ${si+1}-${fi+1} پایین‌تر`} onClick={()=>changeSection(si,{fields:moved(section.fields,fi,1)})}><ArrowDown size="1rem"/></Btn><Btn color="light" disabled={disabled} aria-label={`حذف فیلد ${si+1}-${fi+1}`} onClick={()=>setRemoving({section:si,field:fi})}><Trash2 size="1rem"/></Btn></div></div>
 </div>)}</div>
 <Btn color="light" disabled={disabled||section.fields.length>=40} onClick={()=>changeSection(si,{fields:[...section.fields,{key:key("field"),label:"فیلد جدید",type:"text"}]})}><Plus size="1rem"/>افزودن فیلد</Btn>
 <RichTextEditor label={`متن بخش ${si+1}`} document={section.template_document} text={section.template} disabled={disabled} onChange={(document,text)=>changeSection(si,{template:text,template_document:document})}/>

 <p className="text-xs text-muted-foreground">با دکمه‌های زیر جای‌خالی فیلد را در انتهای متن اضافه کنید؛ متن اطراف آن قابل ویرایش است.</p>
 <div className="flex flex-wrap gap-2">{section.fields.map(field=><Btn key={field.key} color="light" disabled={disabled} onClick={()=>{const document=structuredClone(richDocument(section.template_document,section.template));document.content=[...(document.content||[]),{type:'paragraph',content:[{type:'text',text:'{{'+field.key+'}}'}]}];changeSection(si,{template:richText(document),template_document:document});}}>{field.label||"فیلد"}</Btn>)}</div>
 </div></details>)}
 <Btn color="light" disabled={disabled||layout.sections.length>=32} onClick={()=>onChange({...layout,sections:[...layout.sections,{key:key("section"),title:"بخش جدید",fields:[],template:""}]})}><Plus size="1rem"/>افزودن بخش قرارداد</Btn>
 <AccessibleModal open={!!removing} title="حذف از فرم قرارداد" onClose={()=>setRemoving(null)}><div className="space-y-4"><p className="text-sm leading-7">این {removing?.field===undefined?"بخش و فیلدهایش":"فیلد و جای‌خالی آن"} از تنظیمات حذف شود؟ تغییر پس از ذخیره اعمال می‌شود و قراردادهای ثبت‌شده تغییر نمی‌کنند.</p><div className="flex gap-2"><Btn disabled={disabled} onClick={remove}>تأیید حذف</Btn><Btn color="light" onClick={()=>setRemoving(null)}>انصراف</Btn></div></div></AccessibleModal>
 <AccessibleModal open={!!editingOptions} title="گزینه‌های فیلد انتخابی" onClose={()=>setEditingOptions(null)}><div className="space-y-4"><p className="text-sm">هر گزینه را در یک خط بنویسید.</p><textarea aria-label="گزینه‌ها" value={editingOptions?.text||""} rows={8} onChange={event=>setEditingOptions(current=>current?{...current,text:event.target.value}:null)} className={inputCls}/><Btn disabled={disabled||!editingOptions?.text.trim()} onClick={()=>{if(editingOptions){const values=[...new Set(editingOptions.text.split("\n").map(value=>value.trim()).filter(Boolean))];changeField(editingOptions.section,editingOptions.field,{options:Object.fromEntries(values.map(value=>[value,value]))});setEditingOptions(null);}}}>اعمال گزینه‌ها</Btn></div></AccessibleModal>
 </div>;
}
