import {serializeTermValues} from '../components/VersionedTermsFields';
import type {DealTermField} from './supplyDomain';
export type AppraisalRequirement={deal_type_id:number;deal_type_name:string;deal_type_version_id:number;terms_schema:{fields:DealTermField[]};ranges:Array<{id:number;name:string}>};
export type AppraisalSupplyDraft={sales_range_id?:number;terms:Record<string,unknown>;description?:string};
export function buildAppraisalSupplies(requirements:AppraisalRequirement[],drafts:Record<number,AppraisalSupplyDraft>){
 return requirements.map(requirement=>{
  const draft=drafts[requirement.deal_type_id] || {terms:{}};
  const range=requirement.ranges.length===1 ? requirement.ranges[0].id : draft.sales_range_id;
  if(!requirement.ranges.some(item=>item.id===range)) throw new Error(`رنج عرضهٔ ${requirement.deal_type_name} را انتخاب کنید.`);
  return {deal_type_id:requirement.deal_type_id,sales_range_id:range,terms:serializeTermValues(requirement.terms_schema.fields,draft.terms),description:draft.description || ''};
 });
}
export function buildAppraisalWorkspace(workspace:Record<string,unknown>,images:File[],videos:File[]){
 const body=new FormData();body.append('workspace',JSON.stringify(workspace));
 images.forEach(file=>body.append('images',file));videos.forEach(file=>body.append('videos',file));return body;
}
