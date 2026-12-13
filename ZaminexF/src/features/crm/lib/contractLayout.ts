import {richDocument,richText,type RichDocument} from "../../../shared/components/content/richText";
import type {ContractDetailField} from "../components/ContractDetailsForm";
export type ContractLayoutSection={key:string;title:string;fields:ContractDetailField[];template:string;template_document?:RichDocument;placement?:"subject"|"financial"};
export type ContractLayout={shared_articles?:Record<"parties"|"subject"|"financial",{title:string;body:string;body_document?:import("../../../shared/components/content/richText").RichDocument}>;document?:{title:string;party_title:string;witness_statement:string;source_sha256:string;expert_title?:string;witness_count?:string};financial_title:string;sections:ContractLayoutSection[]};
export function sectionText(section:ContractLayoutSection,values:Record<string,string>){
 const fields=new Map(section.fields.map(field=>[field.key,field]));
 return section.template.replace(/{{\s*([a-z][a-z0-9_]*)\s*}}/g,(_,key:string)=>{
  const field=fields.get(key),value=values[key];
  if(!value)return `[${field?.label||key}: ثبت نشده]`;
  if(field?.type==="date"&&/^\d{4}-\d{2}-\d{2}$/.test(value))return new Date(value+"T12:00:00").toLocaleDateString("fa-IR");
  if(field?.type==="select")return field.options?.[value]||String(value);
  if(field?.unit==="تومان")return Number(value).toLocaleString("fa-IR")+" تومان";
  return String(value);
 });
}

export function contractSectionLabel(title:string){return title.replace(/^ماده\s*[0-9۰-۹٠-٩]+\s*[-ـ–:]?\s*/,"");}

/** Replace tokens even when formatting divides a token between text nodes. */
export function replaceRichTokens(document:RichDocument,replace:(token:string,key:string)=>string):RichDocument{
 const result=structuredClone(document);
 const leaves:Array<{node:RichDocument;start:number;end:number}>=[];
 let offset=0;
 function collect(node:RichDocument){
  if(node.type==='text'){const start=offset;offset+=(node.text||'').length;leaves.push({node,start,end:offset});return;}
  if(node.type==='hardBreak'){offset++;return;}
  const separator=!['paragraph','heading','codeBlock'].includes(node.type);
  (node.content||[]).forEach((child,index)=>{if(index&&separator)offset++;collect(child);});
 }
 collect(result);
 const matches=[...richText(result).matchAll(/{{\s*([a-z][a-z0-9_]*)\s*}}/g)];
 for(const match of matches.reverse()){
  const start=match.index!,end=start+match[0].length;
  const affected=leaves.filter(leaf=>leaf.start<end&&leaf.end>start);
  affected.forEach((leaf,index)=>{const from=Math.max(0,start-leaf.start),to=Math.min(leaf.end-leaf.start,end-leaf.start);leaf.node.text=leaf.node.text!.slice(0,from)+(index===0?replace(match[0],match[1]):'')+leaf.node.text!.slice(to);});
 }
 function prune(node:RichDocument){if(node.content){node.content=node.content.filter(child=>child.type!=='text'||Boolean(child.text));node.content.forEach(prune);}}
 prune(result);return result;
}
export function sectionDocument(section:ContractLayoutSection,values:Record<string,string>){
 return replaceRichTokens(richDocument(section.template_document,section.template),(token)=>sectionText({...section,template:token},values));
}
