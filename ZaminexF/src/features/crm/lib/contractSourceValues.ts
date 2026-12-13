import {richDocument,richText,type RichDocument} from "../../../shared/components/content/richText";
import {sectionDocument} from "./contractLayout";
import {contractPartyName,type ContractRecord} from './commercialDomain';
import type {ContractLayoutSection} from './contractLayout';
export const contractValueSources:Record<string,string>={
 rent_monthly_rial:'اجاره ماهانه از شرایط مالی (ریال)',rent_deposit_rial:'ودیعه از شرایط مالی (ریال)',rent_deposit_toman:'ودیعه از شرایط مالی (تومان)',rent_total_rial:'جمع اجاره از مبلغ ماهانه و مدت (ریال)',rent_total_toman:'جمع اجاره از مبلغ ماهانه و مدت (تومان)',
 presale_down_payment_toman:'پیش‌پرداخت از شرایط معامله (تومان)',presale_installments:'شرح اقساط از شرایط معامله',
 presale_price_rial:'قیمت کل پیش‌فروش از فرم مالی (ریال)',presale_price_toman:'قیمت کل پیش‌فروش از فرم مالی (تومان)',presale_unit_toman:'قیمت متری پیش‌فروش (تومان)',
 partnership_owner_share:'سهم مالک از شرایط معامله',partnership_builder_share:'سهم سازنده از شرایط معامله',partnership_contribution:'آورده سازنده از شرایط معامله',partnership_grant_toman:'بلاعوض از فرم مالی (تومان)',
 subject_text:'متن موضوع از مشخصات ملک',counterparty_name:'نام طرف قرارداد',
 ...Object.fromEntries(['property_type','address','area','title_number','city'].map(key=>['property_'+key,'مشخصات ملک: '+({property_type:'نوع ملک',address:'نشانی',area:'مساحت',title_number:'شماره سند',city:'شهر ملک'} as Record<string,string>)[key]])),
 ...Object.fromEntries([1,2,3].map(index=>[`payment_${index}_amount_toman`,`مبلغ پرداخت ${index.toLocaleString('fa-IR')} به تومان`])),
 sale_price_toman:'ثمن کل از شرایط مالی (تومان)',sale_price_rial:'ثمن کل از شرایط مالی (ریال)',
 registry_sub_plate:'پلاک فرعی از مشخصات ثبتی',registry_main_plate:'پلاک اصلی از مشخصات ثبتی',registry_separated_from:'مفروز و مجزی از',registry_partition_piece:'قطعه ثبتی',registry_section:'بخش ثبتی',notary_number:'شماره دفترخانه از فرم تنظیم سند',
 ...Object.fromEntries([1,2,3].flatMap(index=>Object.entries({amount_rial:'مبلغ به ریال',account:'کارت یا شبا',bank:'بانک',date:'سررسید'}).map(([key,label])=>[`payment_${index}_${key}`,`${label} پرداخت ${index.toLocaleString('fa-IR')} از برنامه پرداخت‌ها`]))),
};
function asciiNumber(value:unknown){return String(value??'').replace(/[۰-۹]/g,char=>String(char.charCodeAt(0)-1776)).replace(/[٠-٩]/g,char=>String(char.charCodeAt(0)-1632)).replace(/[,٬]/g,'').replace(/٫/g,'.').trim();}
function integer(value:unknown){const text=asciiNumber(value);return /^\d+$/.test(text)?BigInt(text):null;}
function money(value:unknown,rial=false){const number=integer(value);return number===null?'':(number*(rial?10n:1n)).toLocaleString('fa-IR');}
function tehranDate(value:string|undefined){
 if(!value)return '';
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const get=(type:string)=>parts.find(part=>part.type===type)?.value;
 return `${get('year')}-${get('month')}-${get('day')}`;
}
export function contractSourceValues(section:ContractLayoutSection,contract:ContractRecord|undefined,details:Record<string,string>){
 const result={...details};
 for(const field of section.fields){
  const source=field.value_source;if(!source)continue;
  let value='';
  if(contract){
   if(source.startsWith('property_'))value=String(details[source.slice(9)]??contract.subject_property?.[source.slice(9)]??'');
   else if(source==='subject_text')value=contract.subject_text||'';
   else if(source==='counterparty_name'){const party=contract.parties?.find(p=>!(contract.details_schema?.fixed_roles||[]).includes(p.party_role));value=party?contractPartyName(party):'';}
   else if(source.startsWith('rent_')){
    if(source==='rent_monthly_rial')value=money(contract.terms_snapshot?.monthly_rent,true);
    else if(source==='rent_deposit_rial'||source==='rent_deposit_toman')value=money(contract.terms_snapshot?.deposit,source.endsWith('_rial'));
    else {const monthly=integer(contract.terms_snapshot?.monthly_rent),months=integer(details.rent_months);value=monthly!==null&&months!==null?money(String(monthly*months),source.endsWith('_rial')):'';}
   }
   else if(source==='presale_down_payment_toman')value=money(contract.terms_snapshot?.down_payment);
   else if(source==='presale_installments')value=String(contract.terms_snapshot?.installments??'');
   else if(source==='presale_unit_toman'){const unit=integer(details.sale_unit_price_rial);value=unit===null?'':(unit/10n).toLocaleString('fa-IR')+(unit%10n?'٫'+(unit%10n).toLocaleString('fa-IR'):'');}
   else if(source==='presale_price_rial'||source==='presale_price_toman')value=money(details.presale_total_price,source.endsWith('_rial'));
   else if(source==='partnership_owner_share')value=String(contract.terms_snapshot?.owner_share??'');
   else if(source==='partnership_builder_share'){const share=Number(asciiNumber(contract.terms_snapshot?.owner_share));value=contract.terms_snapshot?.owner_share!==undefined&&contract.terms_snapshot?.owner_share!==null&&contract.terms_snapshot?.owner_share!==''&&Number.isFinite(share)&&share>=0&&share<=100?String(Number((100-share).toFixed(8))):'';}
   else if(source==='partnership_contribution')value=String(contract.terms_snapshot?.contribution??'');
   else if(source==='partnership_grant_toman')value=money(details.grant_amount);
   else if(source==='sale_price_toman'||source==='sale_price_rial')value=money(contract.terms_snapshot?.sale_price,source==='sale_price_rial');
   else if(source.startsWith('registry_'))value=contract.registration_details?.[source==='registry_section'?'registry_section':source.slice('registry_'.length)]||'';
   else if(source==='notary_number')value=details.notary_number||'';
   else if(source==='effective_date')value=Object.hasOwn(details,'effective_date')?details.effective_date:tehranDate(contract.effective_at)||'';
   else {
    const match=source.match(/^payment_([123])_(amount_rial|amount_toman|account|bank|date)$/);
    if(match){const row=contract.payment_schedule?.[Number(match[1])-1];if(row)value=match[2].startsWith('amount_')?money(row.amount,match[2]==='amount_rial'):String(row[match[2]==='date'?'due_date':match[2] as 'account'|'bank']||'');}
   }
  }
  if(source==='property_title_unique'&&details.title_type!=='تک برگ')value='';
  if(['property_title_series','property_title_year'].includes(source)&&!['تک برگ','دفترچه‌ای'].includes(details.title_type))value='';
  result[field.key]=value;
 }
 return result;
}

export function contractSectionDocument(section:ContractLayoutSection,contract:ContractRecord,details:Record<string,string>=contract.contract_details||{}):RichDocument{
 const raw=richDocument(section.template_document,section.template);
 const bindings=new Map(section.fields.map(field=>[field.key,field.value_source]));
 const populated=(index:number)=>Boolean(String(contract.payment_schedule?.[index]?.amount??'').trim());
 const filtered={...raw,content:(raw.content||[]).filter(block=>{
  const tokens=[...richText(block).matchAll(/{{\s*([a-z][a-z0-9_]*)\s*}}/g)].map(match=>match[1]);
  const references=tokens.map(key=>bindings.get(key)?.match(/^payment_([123])_/)).filter(Boolean);
  const hasPrice=tokens.some(key=>key==='sale_unit_price_rial'||bindings.get(key)?.startsWith('sale_price_'));
  return hasPrice||!references.length||references.some(match=>populated(Number(match![1])-1));
 })};
 return sectionDocument({...section,template_document:filtered},contractSourceValues(section,contract,details));
}

/** Build a draft from the snapshotted article, never from mutable current settings. */
export function financialArticleDocument(contract:ContractRecord):RichDocument{
 const layout=contract.details_schema?.layout;
 const section=layout?.sections.find(item=>item.placement==='financial');
 if(!section)return richDocument(undefined,'');
 const populated=(index:number)=>Boolean(String(contract.payment_schedule?.[index]?.amount??'').trim());
 const document=contractSectionDocument(section,contract);
 const note=layout?.shared_articles?.financial;
 const paragraphs=[...(document.content||[]),...(note?richDocument(note.body_document,note.body).content||[]:[])];
 // Preserve payment metadata not represented by the source's first three rows.
 (contract.payment_schedule||[]).forEach((row,index)=>{
  if(!populated(index))return;
  const extra=[row.title,row.reference,row.payer?`پرداخت‌کننده: ${row.payer}`:'',row.payee?`دریافت‌کننده: ${row.payee}`:'',row.condition];
  if(index>=3||!layout?.sections.some(item=>item.fields.some(field=>field.value_source===`payment_${index+1}_amount_rial`||field.value_source===`payment_${index+1}_amount_toman`)))extra.push(money(row.amount)+' تومان',row.due_date?new Date(row.due_date+'T12:00:00').toLocaleDateString('fa-IR'):'',row.bank||'',row.account||'');
  if(extra.some(Boolean))paragraphs.push({type:'paragraph',content:[{type:'text',text:`جزئیات پرداخت ${(index+1).toLocaleString('fa-IR')}: ${extra.filter(Boolean).join(' · ')}`}]});
 });
 if(contract.payment_terms?.trim())paragraphs.push({type:'paragraph',content:[{type:'text',text:'توضیحات پرداخت ثبت‌شده: '+contract.payment_terms.trim()}]});
 return {...document,content:paragraphs};
}

export function articleDocumentKey(section:ContractLayoutSection){return section.placement==='subject'?'subject_article':section.placement==='financial'?'financial_article':`article_${section.key}`;}
export function subjectArticleDocument(contract:ContractRecord,subject:string):RichDocument{
 const section=contract.details_schema?.layout?.sections.find(item=>item.placement==='subject');
 const note=contract.details_schema?.layout?.shared_articles?.subject;
 if(section){
  const values=contractSourceValues(section,{...contract,subject_text:subject},contract.contract_details||{});
  const base=sectionDocument(section,values);
  const postal=contract.contract_details?.postal_code;
  const postalText=postal&&!section.fields.some(field=>field.value_source==='subject_text'||field.value_source==='property_postal_code'||field.key==='postal_code')?richDocument(undefined,`کدپستی ملک: ${postal.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)])}`).content||[]:[];
  return {type:'doc',content:[...(base.content||[]),...postalText,...(note?richDocument(note.body_document,note.body).content||[]:[])]};
 }
 return {type:'doc',content:[...(richDocument(undefined,subject).content||[]),...(note?richDocument(note.body_document,note.body).content||[]:[])]};
}
