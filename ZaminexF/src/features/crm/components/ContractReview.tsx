import {ContractDocumentHeading} from "./ContractDocumentHeading";
import {ContractPartiesTable} from "./ContractPartiesTable";
import {contractSectionDocument,financialArticleDocument,subjectArticleDocument,articleDocumentKey} from "../lib/contractSourceValues";
import {type ReactNode} from "react";
import {sectionDocument} from "../lib/contractLayout";
import {RichTextContent} from "../../../shared/components/content/RichTextContent";
import type {ContractRecord} from '../lib/commercialDomain';
import {contractFinancialSummary,formatFaMoney,formatFaNumber,contractPartyName,contractSignatureRequirement} from '../lib/commercialDomain';
import {registrationLabels} from '../lib/contractSubject';


export function ContractReview({contract}:{contract:ContractRecord}){
 const schema=contract.details_schema;
 const details=contract.contract_details||{};
 const articles:Array<{key:string;title:string;body:ReactNode}>=[];
 const layout=schema?.layout;
 const fieldValue=(field:{key:string;type:string;options?:Record<string,string>;unit?:string},values:Record<string,string>)=>{
  const value=values[field.key];
  if(!value)return 'ثبت نشده';
  if(field.type==='select')return field.options?.[value]||value;
  if(field.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return new Date(value+'T12:00:00').toLocaleDateString('fa-IR');
  if(field.unit==='تومان')return formatFaMoney(value);
  return value;
 };
 articles.push({key:'parties',title:'طرفین قرارداد',body:<ContractPartiesTable contract={contract} withCaption={false}/>});
 articles.push({key:'subject',title:'موضوع و مشخصات مورد قرارداد',body:<>
  <p>{contract.subject_text||'متن موضوع هنوز ذخیره نشده است.'}</p>
  {layout?<><p>نوع سند: {details.title_type||'ثبت نشده'} · شماره / شناسه سند: {details.title_number||'ثبت نشده'}</p></>:null}
  {Object.entries(registrationLabels).filter(()=>details.title_type!=="دستدارمی").map(([key,label])=><p key={key}>{label}: {contract.registration_details?.[key]||'ثبت نشده'}</p>)}
  {layout?.sections.filter(section=>section.placement==='subject'&&!layout.shared_articles).map(section=><div key={section.key}><h3>{section.title}</h3><RichTextContent document={sectionDocument(section,details)} text=""/></div>)}
 </>});
 articles.push({key:'financial',title:layout?.financial_title||'شرایط مالی و نحوه پرداخت',body:<>
  {layout?.shared_articles&&layout.sections.some(section=>section.placement==='financial'&&section.fields.some(field=>field.key==='sale_unit_price_rial'))?<p>قیمت هر مترمربع (ریال): {details.sale_unit_price_rial?formatFaNumber(details.sale_unit_price_rial):'ثبت نشده'}</p>:null}
  {contractFinancialSummary(contract).map(row=><p key={row.label}>{row.label}: {row.value}</p>)}
  {schema?.sections.filter(section=>section.key==='financial').flatMap(section=>section.fields).map(field=><p key={field.key}>{field.label}: {fieldValue(field,details)}</p>)}
  <p>نحوه پرداخت: {contract.payment_terms||'ثبت نشده'}</p>
  <h3>برنامه پرداخت‌ها</h3>{contract.payment_schedule?.length?<table><thead><tr>{['عنوان','مبلغ (تومان)','سررسید','روش و مشخصات','طرفین و شرط'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{contract.payment_schedule.map((row,index)=><tr key={index}><td>{row.title}</td><td>{formatFaMoney(row.amount)}</td><td>{row.due_date?new Date(`${row.due_date}T12:00:00`).toLocaleDateString('fa-IR'):'ثبت نشده'}</td><td>{schema?.payment_methods[row.method]||'ثبت نشده'}<br/>{[row.reference,row.bank,row.account].filter(Boolean).join(' · ')}</td><td>{row.payer||'—'} ← {row.payee||'—'}<br/>{row.condition}</td></tr>)}</tbody></table>:<p>برنامه پرداخت جداگانه ثبت نشده است.</p>}
 </>});
 schema?.sections.filter(section=>section.fields.length&&!['financial','witnesses'].includes(section.key)&&!(layout&&['property','amenities','transaction','dates',...layout.sections.map(item=>item.key)].includes(section.key))).forEach(section=>articles.push({key:section.key,title:section.title,body:<>{section.fields.map(field=>contract.content_documents?.[field.key]?<div key={field.key}><h3>{field.label}</h3><RichTextContent document={contract.content_documents[field.key]} text={details[field.key]||''}/></div>:<p key={field.key}>{field.label}: {fieldValue(field,details)}</p>)}</>}));
 layout?.sections.filter(section=>section.placement!=='subject').forEach(section=>articles.push({key:section.key,title:section.title,body:<RichTextContent document={sectionDocument(section,details)} text=""/>}));
 articles.push({key:'general',title:contract.general_terms_snapshot?.title||'شرایط عمومی قرارداد',body:<RichTextContent document={contract.general_terms_snapshot?.body_document} text={contract.general_terms_snapshot?.body||'ثبت نشده'}/>});
 if(contract.specific_terms)articles.push({key:'specific',title:'شرایط اختصاصی ثبت‌شده پیشین',body:<RichTextContent document={contract.content_documents?.specific_terms} text={contract.specific_terms}/>});
 articles.push({key:'attachments',title:'پیوست‌های قرارداد',body:contract.attachments?.length?contract.attachments.map((item,index)=><p key={index}>{(index+1).toLocaleString('fa-IR')}ـ {String(item.filename||item.document_type||'پیوست')}</p>):<p>پیوستی ثبت نشده است.</p>});
 const signatures=(<section className="contract-signatures"><h2 className="text-base font-bold">امضای طرفین و گواهان</h2><div className="grid grid-cols-2 gap-4">{contract.parties?.filter(party=>contractSignatureRequirement(contract,party).required).map(party=><div className="contract-signature" data-party-name={contractPartyName(party)} data-party-role={schema?.party_roles[party.party_role]||'طرف قرارداد'} key={party.id}><p>{schema?.party_roles[party.party_role]||'طرف قرارداد'}: {contractPartyName(party)}</p>{(contract.representations||[]).filter(link=>link.representative_id===party.id&&['representative','both'].includes(link.signature_policy)).map(link=>{const principal=contract.parties?.find(item=>item.id===link.principal_id);return <p key={link.id}>به نمایندگی از {principal?contractPartyName(principal):'اصیل قرارداد'} · {link.authority}</p>;})}<p>محل امضا و اثر انگشت</p><p>وضعیت ثبت امضا در سامانه: {party.signature_status==='SIGNED'?'ثبت شده':'ثبت نشده'}</p></div>)}
  {Array.from({length:Math.min(6,Math.max(0,Number(layout?.document?.witness_count)||0))},(_,index)=>index+1).map(index=><div className="contract-signature" key={`witness-${index}`}><p>گواه {index.toLocaleString('fa-IR')}: {details[`witness_${index}_name`]||'................................'}</p><p>کد ملی: {details[`witness_${index}_national_code`]||'................................'}</p><p>شماره تماس: {details[`witness_${index}_phone`]||'................................'}</p><p>محل امضا</p></div>)}<div className="contract-signature"><p>مهر و امضای دفتر تنظیم‌کننده</p></div>{layout?.document?.expert_title?<div className="contract-signature"><p>{layout.document.expert_title}</p><p>آقا/خانم ................................</p></div>:null}</div></section>);
 if(layout?.document)return <div className="contract-document space-y-5 text-sm leading-7" dir="rtl">
  <ContractDocumentHeading contract={contract} title={layout.document.title}/>
  <section className="contract-article"><h2 className="contract-parties-title bg-secondary p-2 text-base font-bold text-foreground">{layout.document.party_title}</h2>{articles[0].body}{layout.shared_articles?<RichTextContent document={layout.shared_articles.parties.body_document} text={layout.shared_articles.parties.body}/>:null}</section>
  {layout.sections.map(section=><section key={section.key} className="contract-article"><h2 className="text-base font-bold">{section.title}</h2>{section.placement==='subject'&&layout.shared_articles?<RichTextContent document={contract.content_documents?.subject_article||subjectArticleDocument(contract,contract.subject_text||'متن موضوع هنوز ذخیره نشده است.')} text=""/>:section.placement==='financial'&&layout.shared_articles?<RichTextContent document={contract.content_documents?.financial_article||financialArticleDocument(contract)} text=""/>:<RichTextContent document={contract.content_documents?.[articleDocumentKey(section)]||contractSectionDocument(section,contract,details)} text=""/>}
   
   {section.placement==='financial'&&!layout.shared_articles&&contract.payment_schedule?.length?<table><caption>جزئیات پرداخت‌های ثبت‌شده</caption><thead><tr><th>پرداخت</th><th>شماره چک / پیگیری و بانک</th><th>شرط پرداخت</th></tr></thead><tbody>{contract.payment_schedule.map((row,index)=><tr key={index}><td>{(index+1).toLocaleString('fa-IR')} ـ {row.title}<br/>{formatFaMoney(row.amount)}<br/>{row.due_date?new Date(row.due_date+'T12:00:00').toLocaleDateString('fa-IR'):''}</td><td>{[row.reference,row.bank,row.account].filter(Boolean).join(' · ')}</td><td>{row.condition||'—'}</td></tr>)}</tbody></table>:null}
   {section.placement==='financial'&&!layout.shared_articles&&contract.payment_terms?<p>توضیحات پرداخت ثبت‌شده: {contract.payment_terms}</p>:null}
  </section>)}
  <p>{layout.document.witness_statement}</p>{signatures}
 </div>;
 return <div className="contract-document space-y-5 text-sm leading-7" dir="rtl">
  <ContractDocumentHeading contract={contract} title={contract.deal_type_name||'قرارداد'}/>
  {articles.map((article,index)=><section key={article.key} className="contract-article"><h2 className="text-base font-bold">ماده {(index+1).toLocaleString('fa-IR')} ـ {article.title}</h2><div className="contract-article-body whitespace-pre-wrap break-words">{article.body}</div></section>)}
  {signatures}
 </div>;
}
