import type {ReactNode} from "react";
import {RichTextContent} from "../../../shared/components/content/RichTextContent";
import {contractSourceValues,contractValueSources} from "../lib/contractSourceValues";
import type {ContractRecord} from "../lib/commercialDomain";
import {ContractFields} from "./ContractDetailsForm";
import {sectionDocument,type ContractLayoutSection} from "../lib/contractLayout";
import {Btn} from "./CrmUIKit";
export function ContractFamilySection({section,details,onChange,locked,busy,onSave,contract,hiddenFieldKeys=[],showSave=true,articleEditor}:{articleEditor?:ReactNode;showSave?:boolean;hiddenFieldKeys?:string[];contract?:ContractRecord;section:ContractLayoutSection;details:Record<string,string>;onChange:(values:Record<string,string>)=>void;locked:boolean;busy:boolean;onSave:()=>void}){
 const values=contractSourceValues(section,contract,details);
 const editable=section.fields.filter(field=>!field.value_source&&!hiddenFieldKeys.includes(field.key));
 const linked=section.fields.filter(field=>field.value_source&&!hiddenFieldKeys.includes(field.key));
 return <section className="space-y-5 rounded-xl border p-4 bg-card">
 <h3 className="font-bold">{section.title}</h3>
 <ContractFields fields={editable.map(field=>field.required?{...field,label:field.label+" (الزامی)"}:field)} values={details} onChange={onChange} locked={locked||busy}/>
 {linked.length?<dl className="grid gap-3 rounded-xl border p-3 text-sm md:grid-cols-2 bg-card">{linked.map(field=><div key={field.key}><dt className="text-muted-foreground">{field.label}</dt><dd>{field.type==="date"&&/^\d{4}-\d{2}-\d{2}$/.test(values[field.key]||"")?new Date(values[field.key]+"T12:00:00").toLocaleDateString("fa-IR"):values[field.key]||"ثبت نشده"}</dd><p className="text-xs text-muted-foreground">{contractValueSources[field.value_source!]}</p></div>)}</dl>:null}
 {articleEditor||<div className="space-y-2 rounded-xl bg-secondary/50 p-4"><h4 className="text-sm font-semibold">پیش‌نمایش متن {section.title}</h4><RichTextContent document={sectionDocument(section,values)} text=""/><p className="text-xs text-muted-foreground">موارد «ثبت نشده» را پیش از نهایی‌کردن بررسی کنید. متن از اطلاعات همین فرم ساخته می‌شود.</p></div>}
 {showSave&&!articleEditor&&!locked&&editable.length?<Btn disabled={busy} onClick={onSave}>ذخیره {section.title}</Btn>:null}
 </section>;
}
