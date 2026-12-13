import type {ContractRecord} from '../lib/commercialDomain';
import {contractPartyName} from '../lib/commercialDomain';

const columns=[['full_name','نام و نام خانوادگی'],['father_name','نام پدر'],['identity_number','شماره شناسنامه'],['national_code','کد ملی'],['identity_issue_place','صادره از'],['phone','تلفن']] as const;
const representationKeys=new Set(['representation_type','representative_name','representative_national_code','representation_document']);
/** The same table is used below the parties form and in the first printed article. */
export function ContractPartiesTable({contract,withCaption=true}:{contract:ContractRecord;withCaption?:boolean}){
 const schema=contract.details_schema;
 const parties=[...(contract.parties||[])].sort((left,right)=>Number(!(schema?.fixed_roles||[]).includes(left.party_role))-Number(!(schema?.fixed_roles||[]).includes(right.party_role)));
 return <div className="overflow-x-auto print:overflow-visible"><table className="contract-parties-table w-full border-collapse text-right text-xs" style={{tableLayout:'fixed'}}>{withCaption?<caption className="contract-parties-title border border-border bg-secondary p-2 text-right font-bold text-foreground">{schema?.layout?.document?.party_title||'ماده ۱ ـ طرفین قرارداد'}</caption>:null}
 <colgroup>{[24,14,14,17,13,18].map((width,index)=><col key={index} style={{width:`${width}%`}}/>)}</colgroup>
 {parties.map((party,index)=>{const identity=party.identity_snapshot||{};const extra=(schema?.party_fields||[]).filter(field=>!columns.some(([key])=>key===field.key)&&!representationKeys.has(field.key)&&field.key!=='birth_date'&&field.key!=='address'&&identity[field.key]);return <tbody key={party.id}>
 <tr><th colSpan={columns.length} className="contract-parties-role border border-border bg-secondary/70 p-2 font-bold text-foreground">{(index+1).toLocaleString('fa-IR')} ـ {schema?.party_roles[party.party_role]||'طرف قرارداد'}: {contractPartyName(party)}</th></tr>
 <tr>{columns.map(([key,label])=><th key={key} scope="col" className="contract-parties-column border border-border bg-secondary/40 p-2 font-medium text-muted-foreground">{label}</th>)}</tr>
 <tr>{columns.map(([key])=><td key={key} className="break-words border border-border p-2 align-top">{(key==='full_name'?contractPartyName(party):key==='phone'?identity.phone||identity.phones?.join('، '):identity[key])||'ثبت نشده'}</td>)}</tr>
 <tr><td colSpan={columns.length} className="contract-party-address whitespace-pre-wrap break-words border border-border p-2 align-top"><span className="font-medium">نشانی: </span>{identity.address||'ثبت نشده'}</td></tr>
 {extra.length?<tr><td colSpan={columns.length} className="border border-border p-2">{extra.map(field=><span key={field.key} className="me-4 inline-block">{field.label}: {field.options?.[identity[field.key]]||identity[field.key]}</span>)}</td></tr>:null}
 {identity.representation_type&&identity.representation_type!=='SELF'?<tr><td colSpan={columns.length} className="border border-border p-2">سمت اقدام‌کننده: {schema?.party_fields.find(field=>field.key==='representation_type')?.options?.[identity.representation_type]||identity.representation_type} · نام: {identity.representative_name||'ثبت نشده'} · کد ملی: {identity.representative_national_code||'ثبت نشده'} · مستند اختیار: {identity.representation_document||'ثبت نشده'}</td></tr>:null}
 </tbody>;})}
 </table>{!contract.parties?.length?<p className="p-3 text-sm text-muted-foreground">طرفی در قرارداد ثبت نشده است.</p>:null}</div>;
}
